import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Pixel journal collage (Pro). Anyone can preview the collage built from their
// own completed frames; saving/sharing the full-resolution PNG needs the
// store-verified Pro entitlement (checked again inside exportCollage).
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Image, StyleSheet, Text, View } from "react-native";
import { CheckCircle, DownloadSimple, LockSimple, ShieldCheck, SquaresFour } from "phosphor-react-native";
import { useSessionStore } from "@state/useSessionStore";
import { useTodoStore } from "@state/useTodoStore";
import { defaultAvatar } from "@/src/pixel/scene";
import {
  buildCollage,
  COLLAGE_MIN,
  COLLAGE_SIZES,
  completedFrames,
  type Collage,
} from "@/src/premium/collage";
import { useEntitlementStore } from "@/src/premium/entitlement";
import { exportCollage } from "@/src/premium/exportCollage";
import { FrameScreen, frame } from "@/src/ui/frame";
import { Appear, PressScale, Skeleton, haptic } from "@/src/ui/motion";

const sizeEnabled = (size: number, count: number) =>
  count >= size || (size === COLLAGE_SIZES[0] && count >= COLLAGE_MIN);

export default function CollageScreen() {
  const uiLanguage = useUiLanguage();
  const todos = useTodoStore((st) => st.todos);
  const avatar = useSessionStore((st) => st.pixelAvatar) ?? defaultAvatar;
  const active = useEntitlementStore((st) => st.active);
  const status = useEntitlementStore((st) => st.status);
  const refresh = useEntitlementStore((st) => st.refresh);

  const frames = useMemo(() => completedFrames(todos), [todos]);
  const enough = frames.length >= COLLAGE_MIN;
  const bestSize = [...COLLAGE_SIZES].reverse().find((n) => sizeEnabled(n, frames.length)) ?? COLLAGE_SIZES[0];
  const [size, setSize] = useState<number>(bestSize);
  const [collage, setCollage] = useState<Collage | null>(null);
  const [busy, setBusy] = useState(false);
  const [savedOnce, setSavedOnce] = useState(false);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Encoding a 1080 px PNG takes a moment: let the screen transition finish first.
  useEffect(() => {
    if (!enough) return;
    setCollage(null);
    const id = setTimeout(() => setCollage(buildCollage(frames, size, avatar)), 60);
    return () => clearTimeout(id);
  }, [enough, frames, size, avatar, uiLanguage]);

  const save = async () => {
    if (!collage || busy) return;
    if (!active) {
      router.push({ pathname: "/paywall", params: { from: "collage" } });
      return;
    }
    setBusy(true);
    try {
      const result = await exportCollage(collage);
      if (result === "shared" || result === "downloaded") {
        haptic("success");
        setSavedOnce(true);
      } else if (result === "unavailable") {
        Alert.alert(uiText("Paylaşım kullanılamıyor"), uiText("Bu cihazda paylaşım sayfası açılamadı."));
      } else {
        router.push({ pathname: "/paywall", params: { from: "collage" } });
      }
    } catch {
      Alert.alert(uiText("Kolaj kaydedilemedi"), uiText("Bir sorun oldu. Biraz sonra yeniden dene."));
    } finally {
      setBusy(false);
    }
  };

  if (!enough) {
    return (
      <FrameScreen title={uiText("Günlük kolajı")} back contentStyle={s.content}>
        <Appear index={0}>
          <View style={s.empty}>
            <View style={s.emptyIcon}>
              <SquaresFour size={28} color={frame.accent} weight="bold" />
            </View>
            <Text style={s.emptyTitle}>{uiText("Kolaj için") + " "}{COLLAGE_MIN}{" " + uiText("kare gerekir")}</Text>
            <Text style={s.emptyBody}>
              {frames.length === 0
                ? uiText("Henüz tamamlanmış görevin yok. Her tamamladığın görev bir piksel kareye dönüşür.")
                : uiText("Şu an {{v1}} karen var. {{v2}} görev daha tamamladığında kolajın hazır.", [frames.length, COLLAGE_MIN - frames.length])}
            </Text>
            <PressScale
              onPress={() => router.navigate("/(tabs)/home")}
              accessibilityLabel={uiText("Bugün ekranına dön")}
              style={s.ctaSecondary}
            >
              <Text style={s.ctaSecondaryText}>{uiText("Bugüne dön")}</Text>
            </PressScale>
          </View>
        </Appear>
      </FrameScreen>
    );
  }

  const ratio = collage ? collage.width / collage.height : 1.2;

  return (
    <FrameScreen title={uiText("Günlük kolajı")} back contentStyle={s.content}>
      <Appear index={0}>
        <View style={s.sheet}>
          {collage ? (
            <Image
              source={{ uri: collage.uri }}
              style={[s.preview, { aspectRatio: ratio }]}
              resizeMode="contain"
              accessibilityIgnoresInvertColors
              accessible
              accessibilityLabel={uiText("Son {{v1}} karenden oluşan piksel kolaj, {{v2}} ile {{v3}} arası", [collage.count, collage.from, collage.to])}
            />
          ) : (
            <Skeleton height={260} radius={18} tone="paper" />
          )}
          {!active ? (
            <View style={s.proChip}>
              <LockSimple size={12} color={frame.accentInk} weight="bold" />
              <Text style={s.proChipText}>PRO</Text>
            </View>
          ) : null}
        </View>
      </Appear>

      <Appear index={1}>
        <Text style={s.meta}>
          {collage
            ? uiText("{{v1}} kare · {{v2}} · {{v3}}×{{v4}} px", [collage.count, collage.from === collage.to ? collage.from : `${collage.from} – ${collage.to}`, collage.width, collage.height])
            : uiText("Kolaj hazırlanıyor…")}
        </Text>

        <View accessibilityRole="radiogroup" style={s.sizes}>
          {COLLAGE_SIZES.map((n) => {
            const enabled = sizeEnabled(n, frames.length);
            const on = n === size;
            return (
              <PressScale
                key={n}
                onPress={() => setSize(n)}
                disabled={!enabled}
                accessibilityRole="radio"
                accessibilityState={{ checked: on, disabled: !enabled }}
                accessibilityLabel={uiText("Son {{v1}} kare", [n])}
                style={[s.size, on && s.sizeOn]}
              >
                <Text style={[s.sizeText, on && s.sizeTextOn]}>{uiText("Son") + " "}{n}</Text>
              </PressScale>
            );
          })}
        </View>
      </Appear>

      <Appear index={2}>
        <View style={s.note}>
          <ShieldCheck size={18} color={frame.onCanvasMuted} weight="bold" />
          <Text style={s.noteText}>{uiText("Kolajda yalnızca piksel karelerin ve tarih aralığı yer alır. Fotoğrafların, görev saatlerin ve konumun eklenmez.")}</Text>
        </View>

        <PressScale
          onPress={save}
          disabled={!collage || busy}
          feedback="light"
          scale={0.97}
          accessibilityLabel={active ? uiText("Kolajı kaydet veya paylaş") : uiText("Pro ile kaydet ve paylaş")}
          style={s.cta}
        >
          {active ? (
            <DownloadSimple size={20} color={frame.accentInk} weight="bold" />
          ) : (
            <LockSimple size={20} color={frame.accentInk} weight="bold" />
          )}
          <Text style={s.ctaText}>
            {busy ? uiText("Hazırlanıyor…") : active ? uiText("Kaydet veya paylaş") : uiText("Pro ile kaydet ve paylaş")}
          </Text>
        </PressScale>

        {savedOnce ? (
          <View style={s.done} accessibilityLiveRegion="polite">
            <CheckCircle size={16} color={frame.accent} weight="fill" />
            <Text style={s.doneText}>{uiText("Paylaşım sayfası açıldı. Fotoğraflar'a kaydetmeyi seçebilirsin.")}</Text>
          </View>
        ) : null}

        {!active ? (
          <Text style={s.lockNote}>
            {status === "unavailable"
              ? uiText("Önizleme ücretsiz. Bu sürümde App Store satın alımı henüz bağlı olmadığı için kaydetme ve paylaşma kapalı.")
              : uiText("Önizleme ücretsiz. Yüksek çözünürlüklü PNG'yi kaydetmek ve paylaşmak Pro ile açılır.")}
          </Text>
        ) : null}
      </Appear>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16 },
  sheet: {
    marginTop: 8,
    padding: 10,
    borderRadius: frame.radiusPaper,
    backgroundColor: frame.paper,
  },
  preview: { width: "100%", borderRadius: 18 },
  proChip: {
    position: "absolute",
    top: 20,
    right: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.accent,
  },
  proChipText: { fontSize: 11, fontWeight: "800", letterSpacing: 1, color: frame.accentInk },
  meta: {
    marginTop: 14,
    fontSize: 13,
    color: frame.onCanvasMuted,
    textAlign: "center",
    fontVariant: ["tabular-nums"],
  },
  sizes: { flexDirection: "row", gap: 8, marginTop: 16 },
  size: {
    flex: 1,
    minHeight: 44,
    borderRadius: frame.radiusPill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.glassLine,
  },
  sizeOn: { backgroundColor: frame.onCanvas, borderColor: frame.onCanvas },
  sizeText: { fontSize: 14, fontWeight: "700", color: frame.onCanvas },
  sizeTextOn: { color: frame.ink },
  note: {
    flexDirection: "row",
    gap: 10,
    alignItems: "flex-start",
    marginTop: 20,
    padding: 14,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.canvasRaised,
  },
  noteText: { flex: 1, fontSize: 13, lineHeight: 18, color: frame.onCanvasMuted },
  cta: {
    marginTop: 16,
    minHeight: 56,
    borderRadius: frame.radiusPill,
    flexDirection: "row",
    gap: 8,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.accent,
  },
  ctaText: { fontSize: 17, fontWeight: "800", color: frame.accentInk },
  done: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12, justifyContent: "center" },
  doneText: { fontSize: 13, color: frame.onCanvasMuted, flexShrink: 1 },
  lockNote: {
    marginTop: 12,
    fontSize: 12,
    lineHeight: 17,
    textAlign: "center",
    color: frame.faint,
  },
  empty: {
    marginTop: 24,
    padding: 24,
    borderRadius: frame.radiusPaper,
    backgroundColor: frame.canvasRaised,
    alignItems: "center",
  },
  emptyIcon: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.glassButton,
  },
  emptyTitle: { marginTop: 16, fontSize: 20, fontWeight: "700", color: frame.onCanvas, textAlign: "center" },
  emptyBody: {
    marginTop: 8,
    fontSize: 15,
    lineHeight: 21,
    color: frame.onCanvasMuted,
    textAlign: "center",
  },
  ctaSecondary: {
    marginTop: 20,
    minHeight: 48,
    paddingHorizontal: 24,
    borderRadius: frame.radiusPill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.onCanvas,
  },
  ctaSecondaryText: { fontSize: 15, fontWeight: "700", color: frame.ink },
});
