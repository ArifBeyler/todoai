// DayFrame Pro paywall. The hero previews the headline Pro feature (motion
// photos) by gently looping a zoom/pan over the user's own pixel scene. Plans,
// features and limits come from src/premium/plan.ts.
import { router } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { Alert, Image, StyleSheet, Text, View } from "react-native";
import { Check, Play, X } from "phosphor-react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { useRevenueCat } from "@/src/hooks/useRevenueCat";
import { useFTUEStore } from "@state/useFTUEStore";
import { useSessionStore } from "@state/useSessionStore";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";
import { DEFAULT_PLAN, LIMITS, PLANS, PREMIUM_FEATURES, type Plan, type PlanId } from "@/src/premium/plan";
import { Appear, PressScale, haptic } from "@/src/ui/motion";
import { FrameScreen, IconButton, frame } from "@/src/ui/frame";
import { APP_NAME } from "@/src/brand";

const LOOP_MS = 3000;

/** The pixel scene, slowly breathing in and drifting: a preview of a motion photo. */
function MotionHero({ uri }: { uri: string }) {
  const reduced = useReducedMotion();
  const t = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    t.value = withRepeat(
      withTiming(1, { duration: LOOP_MS, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
  }, [reduced, t]);
  const animated = useAnimatedStyle(() => ({
    transform: [
      { scale: 1.06 + t.value * 0.07 },
      { translateX: -6 + t.value * 12 },
      { translateY: 3 - t.value * 6 },
    ],
  }));

  return (
    <View style={s.hero}>
      <Animated.View style={[StyleSheet.absoluteFill, animated]}>
        <Image
          source={{ uri }}
          style={s.heroImage}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          accessible
          accessibilityLabel="Piksel karakterinin hareketli kare önizlemesi"
        />
      </Animated.View>
      <View style={s.heroChip}>
        <Play size={11} color={frame.accentInk} weight="fill" />
        <Text style={s.heroChipText}>HAREKETLİ</Text>
      </View>
      <View style={s.heroFoot}>
        <Text style={s.heroFootText}>3 sn · sonsuz döngü</Text>
      </View>
    </View>
  );
}

function PlanCard({
  plan,
  selected,
  trialDays,
  onSelect,
}: {
  plan: Plan;
  selected: boolean;
  trialDays: number;
  onSelect: () => void;
}) {
  const note = plan.hasTrial
    ? `${trialDays} gün ücretsiz, sonra ${plan.perMonthLabel ?? plan.periodLabel}`
    : (plan.perMonthLabel ?? `${plan.periodLabel} yenilenir`);
  return (
    <PressScale
      onPress={onSelect}
      scale={0.97}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${plan.title}, ${plan.priceLabel}. ${note}`}
      style={[s.plan, selected && s.planSelected]}
    >
      <View style={[s.radio, selected && s.radioOn]}>
        {selected ? <Check size={12} color={frame.accentInk} weight="bold" /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <View style={s.planTitleRow}>
          <Text style={s.planTitle}>{plan.title}</Text>
          {plan.badge ? (
            <View style={s.badge}>
              <Text style={s.badgeText}>{plan.badge}</Text>
            </View>
          ) : null}
        </View>
        <Text style={s.planNote}>{note}</Text>
      </View>
      <Text style={s.planPrice}>{plan.priceLabel}</Text>
    </PressScale>
  );
}

export default function PaywallScreen() {
  const { purchaseTrial, purchasePremium, restorePurchases } = useRevenueCat();
  const dismissPaywall = useFTUEStore((st) => st.dismissPaywall);
  const pixelAvatar = useSessionStore((st) => st.pixelAvatar);
  const trialDays = useSessionStore((st) => st.trialDurationDays);
  const [selectedId, setSelectedId] = useState<PlanId>(DEFAULT_PLAN);
  const [busy, setBusy] = useState<"buy" | "restore" | null>(null);

  const scene = useMemo(() => renderScene("walk", pixelAvatar ?? defaultAvatar), [pixelAvatar]);
  const selected = PLANS.find((p) => p.id === selectedId) ?? PLANS[0];
  const pro = LIMITS.pro;

  const handlePurchase = async () => {
    if (busy) return;
    setBusy("buy");
    try {
      const result = selected.hasTrial ? await purchaseTrial() : await purchasePremium();
      if (result.success) {
        haptic("success");
        router.back();
      }
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async () => {
    if (busy) return;
    setBusy("restore");
    try {
      const result = await restorePurchases();
      if (result.success) router.back();
      else Alert.alert("Geri yüklenecek satın alım yok", `Bu Apple hesabında etkin bir ${APP_NAME} Pro aboneliği bulunamadı.`);
    } finally {
      setBusy(null);
    }
  };

  const handleDismiss = () => {
    dismissPaywall();
    router.back();
  };

  const cta = selected.hasTrial ? `${trialDays} Gün Ücretsiz Dene` : `${selected.title} Pro'ya Geç`;

  return (
    <FrameScreen
      title={`${APP_NAME} Pro`}
      right={<IconButton icon={X} label="Kapat" onPress={handleDismiss} />}
      contentStyle={s.content}
    >
      <Appear index={0}>
        <MotionHero uri={scene} />
      </Appear>

      <Appear index={1}>
        <Text style={s.headline}>Karelerin artık hareket ediyor.</Text>
        <Text style={s.sub}>
          Günde {pro.motionPhotosPerDay} hareketli kare, {pro.photoConversionsPerDay} fotoğraf dönüşümü ve
          daha fazlası. Ham fotoğrafın asla paylaşılmaz; yalnızca piksel hali canlanır.
        </Text>
      </Appear>

      <View style={s.features}>
        {PREMIUM_FEATURES.map((f, i) => {
          const I = f.icon;
          return (
            <Appear key={f.id} index={i + 2} style={s.feature}>
              <View style={s.featureIcon}>
                <I size={18} color={frame.accent} weight="bold" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.featureTitle}>{f.title}</Text>
                <Text style={s.featureText}>{f.description}</Text>
              </View>
            </Appear>
          );
        })}
      </View>

      <Appear index={PREMIUM_FEATURES.length + 2}>
        <View accessibilityRole="radiogroup" style={s.plans}>
          {PLANS.map((plan) => (
            <PlanCard
              key={plan.id}
              plan={plan}
              trialDays={trialDays}
              selected={plan.id === selected.id}
              onSelect={() => setSelectedId(plan.id)}
            />
          ))}
        </View>
      </Appear>

      <Appear index={PREMIUM_FEATURES.length + 3}>
        <PressScale
          onPress={handlePurchase}
          disabled={busy !== null}
          feedback="light"
          scale={0.97}
          accessibilityLabel={cta}
          style={s.cta}
        >
          <Text style={s.ctaText}>{busy === "buy" ? "Bekleniyor…" : cta}</Text>
        </PressScale>

        <View style={s.secondaryRow}>
          <PressScale
            onPress={handleRestore}
            disabled={busy !== null}
            feedback="none"
            accessibilityLabel="Satın alımları geri yükle"
            style={s.link}
          >
            <Text style={s.linkText}>
              {busy === "restore" ? "Kontrol ediliyor…" : "Satın alımları geri yükle"}
            </Text>
          </PressScale>
          <PressScale
            onPress={handleDismiss}
            feedback="none"
            accessibilityLabel="Şimdilik ücretsiz devam et"
            style={s.link}
          >
            <Text style={s.linkText}>Ücretsiz devam et</Text>
          </PressScale>
        </View>

        <Text style={s.legal}>
          {selected.hasTrial
            ? `${trialDays} günlük deneme bitene kadar ücret alınmaz; denemeyi bitmeden 24 saat önce iptal etmezsen ${selected.priceLabel} ${selected.periodLabel} olarak tahsil edilir. `
            : `${selected.priceLabel} ${selected.periodLabel} olarak Apple hesabından tahsil edilir. `}
          Abonelik, dönem bitiminden en az 24 saat önce iptal edilmezse otomatik yenilenir. Ayarlar &gt; Apple
          Kimliği &gt; Abonelikler'den yönetebilirsin. Kullanım Koşulları ve Gizlilik Politikası geçerlidir.
        </Text>
      </Appear>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  content: { paddingHorizontal: 16 },
  hero: {
    marginTop: 8,
    aspectRatio: 1.4,
    borderRadius: frame.radiusPaper,
    overflow: "hidden",
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.glassLine,
  },
  heroImage: { width: "100%", height: "100%" },
  heroChip: {
    position: "absolute",
    top: 14,
    left: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.accent,
  },
  heroChipText: { fontSize: 11, fontWeight: "800", letterSpacing: 1, color: frame.accentInk },
  heroFoot: {
    position: "absolute",
    right: 14,
    bottom: 14,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.glass,
    borderWidth: 1,
    borderColor: frame.glassLine,
  },
  heroFootText: { fontSize: 12, fontWeight: "600", color: frame.onCanvas },
  headline: {
    marginTop: 22,
    fontSize: 28,
    lineHeight: 33,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: frame.onCanvas,
  },
  sub: { marginTop: 8, fontSize: 15, lineHeight: 21, color: frame.onCanvasMuted },
  features: { marginTop: 20, gap: 14 },
  feature: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.glassButton,
    borderWidth: 1,
    borderColor: frame.glassLine,
  },
  featureTitle: { fontSize: 15, fontWeight: "700", color: frame.onCanvas },
  featureText: { marginTop: 2, fontSize: 13, lineHeight: 18, color: frame.onCanvasMuted },
  plans: { marginTop: 24, gap: 10 },
  plan: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 68,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1.5,
    borderColor: frame.glassLine,
  },
  planSelected: { borderColor: frame.accent, backgroundColor: "rgba(198,243,107,0.08)" },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: frame.onCanvasMuted,
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { backgroundColor: frame.accent, borderColor: frame.accent },
  planTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  planTitle: { fontSize: 16, fontWeight: "700", color: frame.onCanvas },
  planNote: { marginTop: 2, fontSize: 13, color: frame.onCanvasMuted },
  planPrice: {
    fontSize: 16,
    fontWeight: "700",
    color: frame.onCanvas,
    fontVariant: ["tabular-nums"],
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: frame.radiusPill,
    backgroundColor: frame.accent,
  },
  badgeText: { fontSize: 11, fontWeight: "800", color: frame.accentInk },
  cta: {
    marginTop: 20,
    minHeight: 56,
    borderRadius: frame.radiusPill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.accent,
  },
  ctaText: { fontSize: 17, fontWeight: "800", color: frame.accentInk },
  secondaryRow: { marginTop: 8, flexDirection: "row", justifyContent: "space-between" },
  link: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  linkText: { fontSize: 14, fontWeight: "600", color: frame.onCanvasMuted },
  legal: {
    marginTop: 8,
    fontSize: 11,
    lineHeight: 16,
    textAlign: "center",
    color: frame.faint,
  },
});
