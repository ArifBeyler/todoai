import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { afterSetup, setupOwner } from "@/src/onboarding/flow";
import { Stack } from "expo-router";
// Crushdot Pro paywall. Honest by construction:
// - Pro unlocks only when the store adapter reports the "pro" entitlement
//   (src/premium/entitlement.ts). Tapping a button never grants it.
// - Prices are the store's localized strings; nothing is priced in code.
//   Each plan card shows the store's own total for its period, never a derived
//   rate. The only saving shown is the store's own savingLabel.
// - With no store SDK in the build (today), it says so, shows no prices, and
//   offers the free collage preview instead of a Buy button.
//
// Layout (reference 393x852): a full-bleed hero (~38% of the height) that
// fades into the canvas and carries the headline, two equal feature cards that
// preview Pro with the hero's own image, two plan cards side by side, then the
// CTA, legal line and restore. Everything sits in one vertical scroll so small
// screens and large text can grow naturally; at default sizes the CTA is
// visible without scrolling.
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Alert,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { Crown, Info, X } from "phosphor-react-native";
import { useFTUEStore } from "@state/useFTUEStore";
import { useSessionStore } from "@state/useSessionStore";
import { useTodoStore } from "@state/useTodoStore";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";
import { buildCollage, COLLAGE_MIN, completedFrames } from "@/src/premium/collage";
import { storeConfigured, useEntitlementStore } from "@/src/premium/entitlement";
import { getStoreAdapter, type StoreProduct } from "@/src/premium/store";
import { PressScale, haptic } from "@/src/ui/motion";
import { IconButton, frame } from "@/src/ui/frame";
import { APP_NAME } from "@/src/brand";

const APPLE_SUBSCRIPTIONS = "https://apps.apple.com/account/subscriptions";
const PRO_NAME = `${APP_NAME} Pro`;

const HERO_RATIO = 0.38;
const RISE_MS = 420;
const HERO_FALLBACK = require("../assets/images/onboarding/walk-pixel.jpg");
/** Two more local pixel photos fanned behind the hero image in the collage card. */
const COLLAGE_BACK_LEFT = require("../assets/images/onboarding/morning-pixel.jpg");
const COLLAGE_BACK_RIGHT = require("../assets/images/onboarding/dog-pixel.png");

/** Moving-frame demo: a short push-in on the hero image that then settles. */
const MOTION_DELAY_MS = 450;
const MOTION_MS = 1600;
/** Feature cards stack instead of sitting side by side at very large text sizes. */
const STACK_FONT_SCALE = 1.35;

type HeroSource = { source: ImageSourcePropType; label: string };

/**
 * One image for the whole screen. Onboarding shows the exact first scene the
 * user just saw; otherwise their own collage once they have enough frames,
 * else the sample walk scene. The hero and both feature cards use it.
 */
function useHeroSource(fromOnboarding: boolean): HeroSource {
  const uiLanguage = useUiLanguage();
  const todos = useTodoStore((st) => st.todos);
  const avatar = useSessionStore((st) => st.pixelAvatar) ?? defaultAvatar;
  const frames = useMemo(() => completedFrames(todos), [todos]);
  const firstScene = useMemo(() => (fromOnboarding ? renderScene("day", avatar) : null), [fromOnboarding, avatar]);
  const ownCollage = !fromOnboarding && frames.length >= COLLAGE_MIN;
  const [collageUri, setCollageUri] = useState<string | null>(null);

  useEffect(() => {
    if (!ownCollage) {
      setCollageUri(null);
      return;
    }
    const id = setTimeout(() => setCollageUri(buildCollage(frames, 4, avatar).uri), 40);
    return () => clearTimeout(id);
  }, [ownCollage, frames, avatar, uiLanguage]);

  const source: ImageSourcePropType = firstScene
    ? { uri: firstScene }
    : collageUri
      ? { uri: collageUri }
      : HERO_FALLBACK;
  const label = firstScene
    ? uiText("Piksel karakterinin ilk karesi")
    : collageUri
      ? uiText("Kendi karelerinden piksel kolaj önizlemesi")
      : uiText("Sokakta bir köpeği seven piksel karakter");
  return useMemo(() => ({ source, label }), [firstScene, collageUri]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** Full-bleed hero image with scrims into the canvas. */
function Hero({ source, label }: HeroSource) {
  useUiLanguage();
  return (
    <>
      <Image
        source={source}
        style={s.heroImage}
        resizeMode="cover"
        fadeDuration={0}
        accessibilityIgnoresInvertColors
        accessible
        accessibilityLabel={label}
      />
      {/* Side vignette, then a top scrim for the status bar / close button and
          a long fall-off into the canvas so the image has no hard edge. */}
      <LinearGradient
        colors={["rgba(13,15,19,0.45)", "rgba(13,15,19,0)", "rgba(13,15,19,0)", "rgba(13,15,19,0.45)"]}
        locations={[0, 0.22, 0.78, 1]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <LinearGradient
        colors={["rgba(13,15,19,0.55)", "rgba(13,15,19,0)", "rgba(13,15,19,0.55)", frame.canvas]}
        locations={[0, 0.22, 0.66, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
    </>
  );
}

type PlanVisual = Pick<StoreProduct, "id" | "title" | "planId"> &
  Partial<Pick<StoreProduct, "priceString" | "periodLabel" | "savingLabel">>;
const previewPlans: PlanVisual[] = [
  { id: "weekly", planId: "weekly", get title() { return uiText("Haftalık"); } },
  { id: "yearly", planId: "yearly", get title() { return uiText("Yıllık"); } },
];

function planTitle(p: PlanVisual) {
  if (p.planId === "yearly") return uiText("Yıllık");
  if (p.planId === "weekly") return uiText("Haftalık");
  return p.title;
}

function planNote(p: PlanVisual) {
  if (!p.priceString) return uiText("Plan önizlemesi");
  if (p.planId === "yearly") return uiText("Yıllık toplam");
  return p.periodLabel ? uiText("{{v1}} yenilenir", [p.periodLabel]) : null;
}

/** The store's real saving on the annual plan; never derived in code. */
function planSaving(p: PlanVisual) {
  return p.planId === "yearly" && p.savingLabel ? p.savingLabel : null;
}

/** 5x4 pixel check mark, drawn cell by cell to match the pixel art. */
const CHECK_CELLS: readonly (readonly [number, number])[] = [
  [4, 0],
  [3, 1],
  [0, 2],
  [2, 2],
  [1, 3],
];
const CHECK_CELL = 3;

function PixelCheck() {
  useUiLanguage();
  return (
    <View style={s.check} pointerEvents="none">
      <View style={s.checkGrid}>
        {CHECK_CELLS.map(([x, y]) => (
          <View
            key={`${x}-${y}`}
            style={[s.checkCell, { left: x * CHECK_CELL, top: y * CHECK_CELL }]}
          />
        ))}
      </View>
    </View>
  );
}

/** Three pixel prints fanned out; the front one is the hero image itself. */
function CollageStack({ source }: { source: ImageSourcePropType }) {
  useUiLanguage();
  return (
    <View style={s.featureArt}>
      <Image source={COLLAGE_BACK_LEFT} style={[s.print, s.printLeft]} resizeMode="cover" fadeDuration={0} />
      <Image source={COLLAGE_BACK_RIGHT} style={[s.print, s.printRight]} resizeMode="cover" fadeDuration={0} />
      <Image source={source} style={[s.print, s.printFront]} resizeMode="cover" fadeDuration={0} />
    </View>
  );
}

/**
 * The hero image as a moving frame: a short push-in and drift with a progress
 * line, then it rests on the full frame. Reduced motion shows the rest state.
 */
function MovingFrame({ source }: { source: ImageSourcePropType }) {
  useUiLanguage();
  const reduced = useReducedMotion();
  const t = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) {
      t.value = 1;
      return;
    }
    t.value = 0;
    t.value = withDelay(MOTION_DELAY_MS, withTiming(1, { duration: MOTION_MS, easing: Easing.out(Easing.cubic) }));
  }, [reduced, source, t]);

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1.22 - 0.22 * t.value }, { translateX: (1 - t.value) * -12 }, { translateY: (1 - t.value) * 6 }],
  }));
  const progressStyle = useAnimatedStyle(() => ({ width: `${t.value * 100}%` }));

  return (
    <View style={s.featureArt}>
      <View style={s.motionFrame}>
        <Animated.Image source={source} style={[s.motionImage, imageStyle]} resizeMode="cover" fadeDuration={0} />
        <View style={s.motionTrack}>
          <Animated.View style={[s.motionProgress, progressStyle]} />
        </View>
      </View>
    </View>
  );
}

function FeatureCards({ source, stacked }: { source: ImageSourcePropType; stacked: boolean }) {
  useUiLanguage();
  const cards = [
    { key: "collage", title: uiText("Günlük kolajı"), caption: uiText("Karelerini bir araya getir."), art: <CollageStack source={source} /> },
    { key: "motion", title: uiText("Hareketli kare"), caption: uiText("Anını canlandır."), art: <MovingFrame source={source} /> },
  ];
  return (
    <View style={[s.features, stacked && s.featuresStacked]} accessibilityLabel={uiText("{{v1}} özellikleri", [PRO_NAME])}>
      {cards.map((c) => (
        <View
          key={c.key}
          style={[s.feature, !stacked && s.flex]}
          accessible
          accessibilityLabel={`${c.title}. ${c.caption}`}
        >
          {c.art}
          <Text style={s.featureTitle}>{c.title}</Text>
          <Text style={s.featureCaption}>{c.caption}</Text>
        </View>
      ))}
    </View>
  );
}

function PlanCards({
  plans,
  selectedId,
  choose,
  disabled,
}: {
  plans: PlanVisual[];
  selectedId: string;
  choose: (id: string) => void;
  disabled?: boolean;
}) {
  useUiLanguage();
  const ordered = [...plans].sort((a, b) => Number(a.planId === "yearly") - Number(b.planId === "yearly"));
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={uiText("Plan seçimi")} style={s.plans}>
      {ordered.map((p) => {
        const on = p.id === selectedId;
        const saving = planSaving(p);
        const note = planNote(p);
        return (
          <View key={p.id} style={s.planSlot}>
            <PressScale
              accessibilityRole="radio"
              accessibilityState={{ checked: on, disabled }}
              accessibilityLabel={[`${PRO_NAME} ${planTitle(p)}`, p.priceString, note, saving].filter(Boolean).join(", ")}
              disabled={disabled}
              scale={0.97}
              style={[s.plan, on && s.planOn]}
              onPress={() => {
                if (!on) choose(p.id);
              }}
            >
              {/* Same three rows on both cards so name and price share baselines. */}
              <Text style={[s.planTitle, on && s.planTitleOn]} numberOfLines={1}>
                {planTitle(p)}
              </Text>
              <Text style={[s.planPrice, !p.priceString && s.planPriceMuted]} numberOfLines={1} adjustsFontSizeToFit>
                {p.priceString ?? "—"}
              </Text>
              <Text style={s.planNote} numberOfLines={2}>
                {note ?? " "}
              </Text>
              {on ? <PixelCheck /> : null}
            </PressScale>
            {saving ? (
              <View style={s.badgeWrap} pointerEvents="none">
                <View style={[s.badge, on ? s.badgeOn : s.badgeOff]}>
                  <Text style={[s.badgeText, on && s.badgeTextOn]} numberOfLines={1}>
                    {saving}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

function InfoCard({ title, body }: { title: string; body: string }) {
  useUiLanguage();
  return (
    <View style={s.info} accessible accessibilityLabel={`${title}. ${body}`}>
      <Info size={18} color={frame.onCanvasMuted} weight="bold" />
      <View style={s.flex}>
        <Text style={s.infoTitle}>{title}</Text>
        <Text style={s.infoBody}>{body}</Text>
      </View>
    </View>
  );
}

export default function PaywallScreen() {
  useUiLanguage();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const dismissPaywall = useFTUEStore((st) => st.dismissPaywall);
  const status = useEntitlementStore((st) => st.status);
  const active = useEntitlementStore((st) => st.active);
  const products = useEntitlementStore((st) => st.products);
  const refresh = useEntitlementStore((st) => st.refresh);
  const purchase = useEntitlementStore((st) => st.purchase);
  const restore = useEntitlementStore((st) => st.restore);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<"buy" | "restore" | null>(null);
  const canRestore = storeConfigured();
  const insets = useSafeAreaInsets();
  const { height: screenH, fontScale } = useWindowDimensions();
  const reduced = useReducedMotion();
  const fromOnboarding = from === "onboarding";
  const heroH = Math.round(screenH * HERO_RATIO);
  const hero = useHeroSource(fromOnboarding);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // One source of truth for what is shown, labelled and bought. If a refresh
  // drops the chosen product, every surface falls back to the same plan.
  const selected = products.find((p) => p.id === selectedId) ?? products.find((p) => p.planId === "yearly") ?? products[0];
  const previewSelected = previewPlans.find((p) => p.id === selectedId) ?? previewPlans[1];
  const choose = (id: string) => {
    haptic("select");
    setSelectedId(id);
  };

  // Onboarding replaces the finish screen in place, so the offer rises in
  // under the first frame. Modal entries already slide up natively; animating
  // again would double the motion, so they start settled.
  const animateRise = fromOnboarding && !reduced;
  const rise = useSharedValue(animateRise ? 0 : 1);
  useEffect(() => {
    if (animateRise) rise.value = withTiming(1, { duration: RISE_MS, easing: Easing.out(Easing.cubic) });
  }, [animateRise, rise]);
  const riseStyle = useAnimatedStyle(() => ({
    opacity: rise.value,
    transform: [{ translateY: (1 - rise.value) * 40 }],
  }));

  const finishSetup = () => {
    useSessionStore.getState().completeOnboarding(setupOwner());
    router.replace(afterSetup("events"));
  };
  const openCollage = () => {
    if (fromOnboarding) return finishSetup();
    if (from === "collage") router.back();
    else router.replace("/collage");
  };

  const handleDismiss = () => {
    if (!active) dismissPaywall();
    if (fromOnboarding) finishSetup();
    else router.back();
  };

  const handlePurchase = async () => {
    if (busy || !selected) return;
    setBusy("buy");
    try {
      const result = await purchase(selected.id);
      if (result.status === "purchased") {
        if (useEntitlementStore.getState().active) {
          haptic("success");
          openCollage();
        } else {
          Alert.alert(
            uiText("Satın alım doğrulanamadı"),
            uiText("Ödeme tamamlandı ama Pro yetkisi henüz görünmüyor. Birazdan “Satın alımları geri yükle”yi dene."),
          );
        }
      } else if (result.status === "pending") {
        Alert.alert(uiText("Onay bekleniyor"), uiText("Satın alım onaylandığında Pro kendiliğinden açılır."));
      } else if (result.status === "failed") {
        Alert.alert(uiText("Satın alım tamamlanmadı"), uiText("App Store işlemi bitiremedi. Ücret alınmadı; yeniden deneyebilirsin."));
      }
    } catch {
      Alert.alert(uiText("Satın alım tamamlanmadı"), uiText("App Store'a ulaşılamadı. Bağlantını kontrol edip yeniden dene."));
    } finally {
      setBusy(null);
    }
  };

  const handleRestore = async () => {
    if (busy || !canRestore) return;
    setBusy("restore");
    try {
      if (await restore()) {
        if (fromOnboarding) { finishSetup(); return; }
        haptic("success");
        Alert.alert(uiText("Pro geri yüklendi"), uiText("Aboneliğin bu cihazda etkin."));
      } else {
        Alert.alert(
          uiText("Geri yüklenecek satın alım yok"),
          uiText("Bu Apple hesabında etkin bir {{v1}} aboneliği bulunamadı.", [PRO_NAME]),
        );
      }
    } catch {
      Alert.alert(uiText("Geri yükleme başarısız"), uiText("App Store'a ulaşılamadı. Biraz sonra yeniden dene."));
    } finally {
      setBusy(null);
    }
  };

  const manage = () => {
    const adapter = getStoreAdapter();
    if (adapter?.manageSubscriptions) void adapter.manageSubscriptions();
    else void Linking.openURL(APPLE_SUBSCRIPTIONS);
  };

  const preview = <PlanCards plans={previewPlans} selectedId={previewSelected.id} choose={choose} />;

  /** Offer block and actions for the current store state. */
  const storeState = (): { body: ReactNode; actions: ReactNode } => {
    if (active) {
      return {
        body: (
          <View style={s.activeCard}>
            <Crown size={22} color={frame.accentInk} weight="fill" />
            <View style={s.flex}>
              <Text style={s.activeTitle}>{PRO_NAME}{" " + uiText("etkin")}</Text>
              <Text style={s.activeBody}>{uiText("Aboneliğin App Store tarafından doğrulandı.")}</Text>
            </View>
          </View>
        ),
        actions: (
          <>
            <PressScale onPress={openCollage} feedback="light" scale={0.97} accessibilityLabel={uiText("Kolajını oluştur")} style={s.cta}>
              <Text style={s.ctaText}>{uiText("Kolajını oluştur")}</Text>
            </PressScale>
            <PressScale onPress={manage} feedback="none" accessibilityLabel={uiText("Aboneliği yönet")} style={s.linkCenter}>
              <Text style={s.linkText}>{uiText("Aboneliği yönet")}</Text>
            </PressScale>
          </>
        ),
      };
    }

    if (status === "unavailable") {
      return {
        body: (
          <>
            {preview}
            <InfoCard
              title={uiText("Satın alma bu sürümde kapalı")}
              body={uiText("Bu {{v1}} sürümünde App Store bağlantısı henüz kurulmadı. Bu yüzden fiyat göstermiyoruz, ödeme alamıyoruz ve Pro'yu açamıyoruz. Kolajını yine de ücretsiz önizleyebilirsin.", [APP_NAME])}
            />
          </>
        ),
        actions: (
          <PressScale onPress={openCollage} feedback="light" scale={0.97} accessibilityLabel={uiText("Kolaj önizlemesini aç")} style={s.cta}>
            <Text style={s.ctaText}>{uiText("Kolaj önizlemesini aç")}</Text>
          </PressScale>
        ),
      };
    }

    if (status === "idle" || status === "checking") {
      return {
        body: (
          <View style={s.loading} accessibilityLiveRegion="polite">
            <Text style={s.loadingText}>{uiText("App Store fiyatları yükleniyor…")}</Text>
          </View>
        ),
        actions: null,
      };
    }

    if (status === "error" || products.length === 0) {
      return {
        body: (
          <>
            {preview}
            <InfoCard
              title={uiText("Planlar yüklenemedi")}
              body={uiText("App Store'dan güncel fiyatları alamadık. Bağlantını kontrol edip yeniden dene.")}
            />
          </>
        ),
        actions: (
          <PressScale onPress={() => void refresh()} feedback="light" scale={0.97} accessibilityLabel={uiText("Yeniden dene")} style={s.ctaGhost}>
            <Text style={s.ctaGhostText}>{uiText("Yeniden dene")}</Text>
          </PressScale>
        ),
      };
    }

    const ctaLabel = selected?.introLabel ? uiText("{{v1}} başlat", [selected.introLabel]) : uiText("Pro'ya geç");
    return {
      body: selected ? (
        <PlanCards plans={products} selectedId={selected.id} choose={choose} disabled={busy !== null} />
      ) : null,
      actions: (
        <>
          <PressScale
            onPress={handlePurchase}
            disabled={busy !== null || !selected}
            feedback="light"
            scale={0.97}
            accessibilityLabel={
              selected
                ? `${ctaLabel}, ${PRO_NAME} ${planTitle(selected)}, ${selected.priceString} ${selected.periodLabel}`
                : ctaLabel
            }
            style={s.cta}
          >
            <Text style={s.ctaText}>{busy === "buy" ? uiText("App Store bekleniyor…") : ctaLabel}</Text>
          </PressScale>
          {selected ? (
            <Text style={s.legal}>
              {selected.introLabel
                ? uiText("{{v1}} bitince {{v2}} {{v3}} olarak Apple hesabından tahsil edilir.", [selected.introLabel, selected.priceString, selected.periodLabel]) + " "
                : uiText("{{v1}} {{v2}} olarak Apple hesabından tahsil edilir.", [selected.priceString, selected.periodLabel]) + " "}{uiText("Dönem bitiminden en az 24 saat önce iptal edilmezse otomatik yenilenir. Kullanım Koşulları ve Gizlilik Politikası geçerlidir.")}</Text>
          ) : null}
        </>
      ),
    };
  };
  const { body, actions } = storeState();

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      {fromOnboarding && <Stack.Screen options={{ gestureEnabled: false, presentation: "card" }} />}

      <ScrollView
        style={s.flex}
        contentContainerStyle={[s.scrollContent, { minHeight: screenH, paddingBottom: insets.bottom + 8 }]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        <View style={[s.hero, { height: heroH }]}>
          <Hero source={hero.source} label={hero.label} />
          <View style={s.heroText}>
            {fromOnboarding ? <Text style={s.eyebrow}>{uiText("İlk karen hazır")}</Text> : null}
            <Text accessibilityRole="header" style={s.headline}>{PRO_NAME}</Text>
            <Text style={s.sub}>{uiText("Piksel karelerinden kolajlar ve hareketli anılar oluştur.")}</Text>
          </View>
        </View>

        <Animated.View style={[s.flex, riseStyle]}>
          <FeatureCards source={hero.source} stacked={fontScale >= STACK_FONT_SCALE} />

          <View style={s.breath} />

          <View style={s.offer}>
            {body}
            {actions}
            <View style={s.secondaryRow}>
              <PressScale
                onPress={handleRestore}
                disabled={busy !== null || !canRestore}
                feedback="none"
                accessibilityLabel={uiText("Satın alımları geri yükle")}
                style={s.link}
              >
                <Text style={s.linkText}>
                  {busy === "restore" ? uiText("Kontrol ediliyor…") : uiText("Satın alımları geri yükle")}
                </Text>
              </PressScale>
              {!active ? (
                <PressScale onPress={handleDismiss} feedback="none" accessibilityLabel={uiText("Ücretsiz devam et")} style={s.link}>
                  <Text style={s.linkText}>{uiText("Ücretsiz devam et")}</Text>
                </PressScale>
              ) : null}
            </View>
            {!canRestore ? (
              <Text style={s.legal}>{uiText("Geri yükleme, App Store bağlantısı eklendiğinde çalışır.")}</Text>
            ) : null}
          </View>
        </Animated.View>
      </ScrollView>

      <View style={[s.close, { top: insets.top + 8 }]}>
        <IconButton icon={X} label={uiText("Kapat")} onPress={handleDismiss} />
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  flex: { flex: 1 },
  scrollContent: { flexGrow: 1 },
  close: { position: "absolute", right: 16, zIndex: 3 },

  hero: { width: "100%", overflow: "hidden", justifyContent: "flex-end", backgroundColor: frame.canvas },
  heroImage: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  heroText: { alignItems: "center", paddingHorizontal: 28, paddingBottom: 6 },
  eyebrow: {
    marginBottom: 6,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.2,
    color: frame.accent,
  },
  headline: {
    fontSize: 36,
    lineHeight: 41,
    fontWeight: "700",
    letterSpacing: -0.9,
    color: frame.onCanvas,
    textAlign: "center",
  },
  sub: {
    marginTop: 6,
    maxWidth: 300,
    fontSize: 15,
    lineHeight: 21,
    color: "rgba(250,250,250,0.78)",
    textAlign: "center",
  },

  features: { flexDirection: "row", gap: 10, paddingHorizontal: 16, paddingTop: 16 },
  featuresStacked: { flexDirection: "column" },
  feature: {
    padding: 10,
    paddingBottom: 12,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.canvasRaised,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: frame.lineOnCanvas,
  },
  featureArt: {
    height: 92,
    marginBottom: 10,
    borderRadius: 14,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(198,243,107,0.08)",
  },
  featureTitle: { paddingHorizontal: 2, fontSize: 15, fontWeight: "700", color: frame.onCanvas },
  featureCaption: { marginTop: 2, paddingHorizontal: 2, fontSize: 12, lineHeight: 16, color: frame.onCanvasMuted },

  print: {
    position: "absolute",
    width: 56,
    height: 68,
    borderRadius: 5,
    borderWidth: 2.5,
    borderColor: frame.paperRaised,
    backgroundColor: frame.canvasButton,
  },
  printLeft: { transform: [{ translateX: -32 }, { translateY: 4 }, { rotate: "-10deg" }] },
  printRight: { transform: [{ translateX: 32 }, { translateY: 4 }, { rotate: "9deg" }] },
  printFront: {
    width: 60,
    height: 72,
    transform: [{ translateY: -1 }, { rotate: "-2deg" }],
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },

  motionFrame: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
    borderRadius: 14,
    borderWidth: 2,
    borderColor: "rgba(198,243,107,0.55)",
  },
  motionImage: { width: "100%", height: "100%" },
  motionTrack: {
    position: "absolute",
    left: 8,
    right: 8,
    bottom: 7,
    height: 3,
    borderRadius: 2,
    overflow: "hidden",
    backgroundColor: "rgba(13,15,19,0.45)",
  },
  motionProgress: { height: "100%", backgroundColor: frame.accent },

  breath: { flexGrow: 1, minHeight: 24 },
  offer: { paddingHorizontal: 16 },

  // Top padding leaves room for the savings badge straddling the annual card.
  plans: { flexDirection: "row", gap: 10, paddingTop: 10 },
  planSlot: { flex: 1 },
  plan: {
    flexGrow: 1,
    alignItems: "center",
    paddingHorizontal: 14,
    paddingTop: 18,
    paddingBottom: 14,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.canvasRaised,
    borderWidth: 2,
    borderColor: frame.lineOnCanvas,
  },
  planOn: { borderColor: frame.accent, backgroundColor: "#1F2318" },
  planTitle: { fontSize: 15, lineHeight: 20, fontWeight: "600", color: frame.onCanvasMuted },
  planTitleOn: { color: frame.onCanvas },
  planPrice: {
    marginTop: 4,
    fontSize: 26,
    lineHeight: 32,
    fontWeight: "700",
    letterSpacing: -0.6,
    color: frame.onCanvas,
    fontVariant: ["tabular-nums"],
  },
  planPriceMuted: { color: frame.onCanvasMuted },
  planNote: { marginTop: 2, fontSize: 13, lineHeight: 17, color: frame.onCanvasMuted, textAlign: "center" },

  check: {
    position: "absolute",
    top: 9,
    right: 9,
    width: 21,
    height: 21,
    borderRadius: 3,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.accent,
  },
  checkGrid: { width: 5 * CHECK_CELL, height: 4 * CHECK_CELL },
  checkCell: { position: "absolute", width: CHECK_CELL, height: CHECK_CELL, backgroundColor: frame.accentInk },

  badgeWrap: { position: "absolute", top: -10, left: 0, right: 0, alignItems: "center" },
  badge: {
    maxWidth: "86%",
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: frame.radiusPill,
    borderWidth: 1.5,
  },
  badgeOn: { backgroundColor: frame.accent, borderColor: frame.accent },
  badgeOff: { backgroundColor: frame.canvas, borderColor: frame.accent },
  badgeText: { fontSize: 11, lineHeight: 14, fontWeight: "800", letterSpacing: 0.3, color: frame.accent },
  badgeTextOn: { color: frame.accentInk },

  info: {
    marginTop: 12,
    flexDirection: "row",
    gap: 10,
    padding: 16,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.glassLine,
  },
  infoTitle: { fontSize: 15, fontWeight: "700", color: frame.onCanvas },
  infoBody: { marginTop: 4, fontSize: 13, lineHeight: 19, color: frame.onCanvasMuted },
  loading: {
    minHeight: 112,
    borderRadius: frame.radiusInner,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.canvasRaised,
  },
  loadingText: { fontSize: 14, color: frame.onCanvasMuted },
  activeCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.accent,
  },
  activeTitle: { fontSize: 16, fontWeight: "800", color: frame.accentInk },
  activeBody: { marginTop: 2, fontSize: 13, color: frame.accentInk },

  cta: {
    marginTop: 16,
    minHeight: 56,
    borderRadius: frame.radiusPill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.accent,
  },
  ctaText: { fontSize: 17, fontWeight: "700", color: frame.accentInk },
  ctaGhost: {
    marginTop: 16,
    minHeight: 52,
    borderRadius: frame.radiusPill,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: frame.glassLine,
  },
  ctaGhostText: { fontSize: 16, fontWeight: "700", color: frame.onCanvas },
  secondaryRow: { marginTop: 2, flexDirection: "row", justifyContent: "space-between" },
  link: { minHeight: 44, justifyContent: "center", paddingHorizontal: 4 },
  linkCenter: { minHeight: 44, justifyContent: "center", alignSelf: "center", marginTop: 2 },
  linkText: { fontSize: 14, fontWeight: "600", color: frame.onCanvasMuted },
  legal: {
    marginTop: 8,
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
    color: frame.onCanvasMuted,
  },
});
