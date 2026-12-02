import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Check, ShieldCheck, X } from "phosphor-react-native";
import { useRevenueCat } from "@/src/hooks/useRevenueCat";
import { useFTUEStore } from "@state/useFTUEStore";
import {
  Caption,
  FrameScreen,
  IconButton,
  Inset,
  Paper,
  PillButton,
  frame,
  frameText,
} from "@/src/ui/frame";

const TRIAL_FEATURES = [
  "Kişisel AI görsel üretimi",
  "Günlük motivasyon kartları",
  "Tüm pastel stillere erişim",
  "HD dışa aktarma",
  "Öncelikli üretim sırası",
  "Sınırsız geçmiş arşivi",
];

const plans = [
  {
    id: "weekly",
    title: "Haftalık",
    price: "149,99 TL",
    subtitle: "hafta başına",
  },
  {
    id: "monthly",
    title: "Aylık",
    price: "299,99 TL",
    subtitle: "ay başına",
    popular: true,
  },
  {
    id: "yearly",
    title: "Yıllık",
    price: "1.999,99 TL",
    subtitle: "yıl başına",
    save: "%44 tasarruf",
  },
];

export default function PaywallScreen() {
  const { purchaseTrial, restorePurchases } = useRevenueCat();
  const dismissPaywall = useFTUEStore((s) => s.dismissPaywall);

  const handleStartTrial = async () => {
    await purchaseTrial();
    router.back();
  };

  const handleDismiss = () => {
    dismissPaywall();
    router.back();
  };

  return (
    <FrameScreen
      title="DayFrame Pro"
      right={<IconButton icon={X} label="Kapat" onPress={handleDismiss} />}
    >
      <Text style={[frameText.onCanvas, styles.intro]}>7 gün ücretsiz dene, farkı hisset.</Text>

      <Paper>
        <View style={styles.trialBanner}>
          <ShieldCheck size={26} color={frame.success} weight="fill" />
          <View style={{ flex: 1 }}>
            <Text style={styles.trialTitle}>7 gün tamamen ücretsiz</Text>
            <Text style={styles.trialSub}>
              Deneme süresi bitene kadar ücret alınmaz. İstediğin an iptal et.
            </Text>
          </View>
        </View>

        <Inset style={styles.features}>
          {TRIAL_FEATURES.map((item) => (
            <View key={item} style={styles.featureRow}>
              <View style={styles.featureIcon}>
                <Check size={13} color="white" weight="bold" />
              </View>
              <Text style={styles.featureText}>{item}</Text>
            </View>
          ))}
        </Inset>
      </Paper>

      <Paper title="Plan seç">
        <View style={styles.planList}>
          {plans.map((plan) => {
            const dark = !!plan.popular;
            return (
              <Pressable
                key={plan.id}
                onPress={handleStartTrial}
                accessibilityRole="button"
                accessibilityLabel={`${plan.title} planını seç`}
              >
                {({ pressed }) => (
                  <View
                    style={[
                      styles.planCard,
                      dark && styles.planCardPopular,
                      pressed && { opacity: 0.86 },
                    ]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.planTitle, dark && styles.onDarkMuted]}>
                        {plan.title}
                      </Text>
                      <Text style={[styles.planPrice, dark && styles.onDark]}>{plan.price}</Text>
                      <Text style={[styles.planSubtitle, dark && styles.onDarkMuted]}>
                        {plan.subtitle}
                      </Text>
                    </View>
                    {plan.popular ? (
                      <View style={[styles.badge, styles.badgeLight]}>
                        <Text style={[styles.badgeText, { color: frame.ink }]}>En Popüler</Text>
                      </View>
                    ) : null}
                    {plan.save ? (
                      <View style={[styles.badge, styles.badgeSuccess]}>
                        <Text style={[styles.badgeText, { color: frame.success }]}>
                          {plan.save}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actions}>
          <PillButton label="7 Gün Ücretsiz Dene" onPress={handleStartTrial} />
          <PillButton label="Şimdilik Ücretsiz Devam Et" tone="light" onPress={handleDismiss} />
          <Pressable
            onPress={restorePurchases}
            accessibilityRole="button"
            accessibilityLabel="Satın Alımları Geri Yükle"
          >
            {({ pressed }) => (
              <View style={[styles.restore, pressed && { opacity: 0.6 }]}>
                <Text style={styles.restoreText}>Satın Alımları Geri Yükle</Text>
              </View>
            )}
          </Pressable>
        </View>

        <Caption style={styles.legal}>
          Abonelik otomatik yenilenir. 7 günlük deneme süresi boyunca ücret alınmaz. Dilediğiniz
          zaman iptal edebilirsiniz.
        </Caption>
      </Paper>
    </FrameScreen>
  );
}

const styles = StyleSheet.create({
  intro: { marginHorizontal: 16, marginTop: -6, marginBottom: 14 },
  trialBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.successSoft,
    padding: 14,
  },
  trialTitle: { fontSize: 16, fontWeight: "600", color: frame.ink },
  trialSub: { marginTop: 2, fontSize: 14, lineHeight: 19, color: frame.inkSoft },
  features: { marginTop: 10, paddingVertical: 14, gap: 12 },
  featureRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  featureIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#191A1C",
    alignItems: "center",
    justifyContent: "center",
  },
  featureText: { flex: 1, fontSize: 15, color: frame.ink, fontWeight: "500" },
  planList: { gap: 8 },
  planCard: {
    minHeight: 84,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  planCardPopular: { backgroundColor: "#191A1C", borderColor: "#191A1C" },
  planTitle: { fontSize: 14, fontWeight: "600", color: frame.muted },
  planPrice: {
    marginTop: 2,
    fontSize: 24,
    fontWeight: "600",
    letterSpacing: -0.6,
    color: frame.ink,
    fontVariant: ["tabular-nums"],
  },
  planSubtitle: { marginTop: 1, fontSize: 13, color: frame.muted },
  onDark: { color: "white" },
  onDarkMuted: { color: frame.onCanvasMuted },
  badge: {
    alignSelf: "flex-start",
    borderRadius: frame.radiusPill,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  badgeLight: { backgroundColor: frame.paper },
  badgeSuccess: { backgroundColor: frame.successSoft },
  badgeText: { fontSize: 12, fontWeight: "700" },
  actions: { marginTop: 16, gap: 8 },
  restore: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  restoreText: { fontSize: 14, fontWeight: "600", color: frame.inkSoft },
  legal: {
    marginTop: 6,
    marginLeft: 0,
    textAlign: "center",
    fontWeight: "400",
    fontSize: 12,
    lineHeight: 17,
  },
});
