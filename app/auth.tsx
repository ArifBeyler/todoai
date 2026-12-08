import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { resumeSetup } from "@/src/onboarding/flow";
// Account entry (/auth). Anonymous visitors choose between creating an account
// (links this phone's anonymous session, same user id) and signing into an
// existing one. A real, already-linked session only gets a continue button:
// this screen never signs anyone out. Without a backend the offline pilot
// keeps working on this phone only.
// Look: the home `frame.canvas` (solid, no wallpaper), lime dot wordmark, big
// white heading, one light paper card pinned at the bottom with the dark CTA.
// Motion comes from `Enter`, which follows the system reduce-motion setting.
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View, ScrollView, KeyboardAvoidingView, Platform } from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useIsFocused } from "@react-navigation/native";
import { Enter } from "@/src/onboarding/Enter";
import { useProfileOwner } from "@/src/social/appleAccount";
import { ArrowRight } from "phosphor-react-native";
import { FloatingPrints, Wordmark } from "@/src/onboarding/BrandArt";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { AccountConnect } from "@/src/social/AccountConnect";
import { PillButton, frame } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";
import { useFTUEStore } from "@state/useFTUEStore";
import { useSessionStore } from "@state/useSessionStore";

type Tab = "signup" | "signin";

/** `/auth?mode=signin|signup` (sent by the first-run intro). Anything else,
 * including a missing or repeated param, falls back to signup. */
function tabFromParam(mode: string | string[] | undefined): Tab {
  return mode === "signin" ? "signin" : "signup";
}

/** Close the account gate and continue setup or open Keşfet. */
function enter(isGuest: boolean) {
  const account = useAccount.getState();
  if (backendEnabled && (account.isAnonymous || !account.methods.length || account.userId !== useProfileOwner.getState().owner)) return;
  useFTUEStore.getState().completeAccountGate(isGuest);
  const session = useSessionStore.getState();
  session.setAuthenticated(true);
  haptic("success");
  if (!session.onboardingCompleted && !session.setupSteps[account.userId ?? "local"]) session.setSetupStep(account.userId ?? "local", "age");
  router.replace(resumeSetup());
}

const objects = [
  { image: require("../assets/images/auth/print.png"), position: { left: -12, top: "8%" }, width: 88, angle: -16 },
  { image: require("../assets/images/auth/charm.png"), position: { right: -5, top: "4%" }, width: 76, angle: 14 },
  { image: require("../assets/images/auth/star.png"), position: { right: 32, top: "30%" }, width: 38, angle: 11 },
  { image: require("../assets/images/auth/letter.png"), position: { left: -39, top: "28%" }, width: 103, angle: -22 },
] as const;

export default function AuthScreen() {
  useUiLanguage();
  const ready = useAccount(s => s.ready);
  const owner = useProfileOwner(s => s.owner);
  const userId = useAccount(s => s.userId);
  const real = useIsRealAccount();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const requested = tabFromParam(mode);
  const [tab, setTab] = useState<Tab>(requested);
  // A new explicit mode (e.g. replace to /auth?mode=signin while mounted) wins
  // over the current tab; manual toggling is kept otherwise.
  useEffect(() => { setTab(requested); }, [requested]);
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const offline = !backendEnabled;
  const completed = useSessionStore(s => s.onboardingCompleted);
  const returning = ready && real && !!userId && owner === userId && completed;
  const signin = !real && tab === "signin";
  const title = returning ? uiText("Tekrar hoş geldin") : signin ? uiText("Hesabına giriş yap") : uiText("Hoş geldin");
  const subtitle = offline ? uiText("Karelerin bu telefonda kalır.")
    : returning ? uiText("Kaldığın yerden devam et.")
      : signin ? uiText("Karelerin ve arkadaşların seni bekliyor.")
        : uiText("Bir hesap aç, karelerin seninle kalsın.");
  return (
    <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <StatusBar style="light" />
      <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.page, { paddingTop: insets.top + 12, paddingBottom: Math.max(insets.bottom, 14) }]}>
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
          {objects.map(({ image, position, width, angle }, i) => (
            <Enter key={i} active={focused} delay={i * 250} float={3 + i % 2}
              from={{ y: 14, scale: 0.9, rotate: angle - 5 }} to={{ rotate: angle }}
              style={[s.object, position, { width, height: width }]}>
              <Image source={image} resizeMode="contain" style={s.image} />
            </Enter>
          ))}
        </View>
        <View style={s.heading}>
          <Wordmark width={211} />
          <FloatingPrints key={tab} theme={tab === "signin" ? "message" : "people"} />
          <Enter key={`${tab}-${returning}`} active={focused} kind="timing" delay={120} from={{ y: 10 }} style={s.titles}>
            <Text accessibilityRole="header" style={s.title}>{offline ? uiText("Hoş geldin") : title}</Text>
            <Text style={s.subtitle}>{subtitle}</Text>
          </Enter>
        </View>
        <Enter active={focused} delay={220} from={{ y: 24, scale: 0.98 }} style={s.card}>
          {!ready ? <View style={s.loading}><ActivityIndicator color={frame.ink} /></View> : real || offline ? (
            <>
              <Text style={s.note}>{offline ? uiText("Karelerin bu telefonda saklanır.") : uiText("Crushdot hesabın bu telefonda açık.")}</Text>
              <PillButton label={offline ? uiText("Bu telefonda başla") : uiText("Devam et")} icon={ArrowRight}
                disabled={!offline && (!owner || owner !== userId)} onPress={() => enter(offline)} />
            </>
          ) : (
            <>
              <AccountConnect key={tab} entryMode={tab} returnTo="/auth" />
              {tab === "signin" && <Pressable accessibilityRole="button" style={s.switch} onPress={() => router.push("/account-help")}>
                <Text style={[s.note, s.switchText]}>{uiText("Hesabıma erişemiyorum")}</Text>
              </Pressable>}
              <View style={s.divider} />
              <Pressable accessibilityRole="button" accessibilityLabel={tab === "signup" ? uiText("Giriş yap") : uiText("Kayıt ol")} style={s.switch}
                onPress={() => { haptic("select"); setTab(tab === "signup" ? "signin" : "signup"); }}>
                <Text style={s.note}>{tab === "signup" ? uiText("Zaten hesabın var mı?") + " " : uiText("İlk kez mi buradasın?") + " "}
                  <Text style={s.switchText}>{tab === "signup" ? uiText("Giriş yap") : uiText("Kayıt ol")}</Text>
                </Text>
              </Pressable>
            </>
          )}
        </Enter>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  page: { flexGrow: 1, overflow: "hidden", paddingHorizontal: 14 },
  object: { position: "absolute" },
  image: { width: "100%", height: "100%" },
  heading: { flexGrow: 1, minHeight: 300, paddingVertical: 26, justifyContent: "center", alignItems: "center", gap: 10 },
  titles: { alignItems: "center" },
  title: { textAlign: "center", maxWidth: 330, color: frame.onCanvas, fontSize: 38, lineHeight: 44, letterSpacing: -1.6, fontWeight: "800" },
  subtitle: { textAlign: "center", maxWidth: 300, marginTop: 8, color: frame.onCanvasMuted, fontSize: 16, lineHeight: 22 },
  card: {
    width: "100%", maxWidth: 440, alignSelf: "center", gap: 6, padding: 18, borderRadius: 32,
    backgroundColor: frame.paperRaised, borderWidth: 1, borderColor: frame.line,
    shadowColor: "#000000", shadowOpacity: 0.3, shadowRadius: 22, shadowOffset: { width: 0, height: 10 }, elevation: 3,
  },
  loading: { minHeight: 96, alignItems: "center", justifyContent: "center" },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 12, marginTop: 4, backgroundColor: "rgba(21,23,26,0.12)" },
  switch: { minHeight: 44, justifyContent: "center" },
  note: { textAlign: "center", fontSize: 14, color: frame.inkSoft, marginVertical: 4 },
  switchText: { fontWeight: "700", color: frame.ink },
});
