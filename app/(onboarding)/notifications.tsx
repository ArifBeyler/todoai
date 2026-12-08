import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Optional task-reminder permission. Asked only when the user taps "Hatırlatmaları aç";
// denial, cancel or skip all continue the same way. `?from=settings` returns back.
import { useCallback, useEffect, useRef, useState } from "react";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Platform, StyleSheet, Text, View } from "react-native";
import { Bell, BellSlash } from "phosphor-react-native";
import { useSessionStore } from "@state/useSessionStore";
import { usePushNotifications } from "@/src/hooks/usePushNotifications";
import { ageOnDate } from "@/src/profile/birthDate";
import { frame, PillButton } from "@/src/ui/frame";
import {
  CanvasHeading,
  CanvasLink,
  OnboardingScreen,
  ProgressDots,
} from "@/src/components/OnboardingFrame";
import { NotificationPreview } from "@/src/onboarding/PermissionPreviews";
import { sky, SkyCard } from "@/src/onboarding/SkyStage";
import {
  continueSetup,
  type EntryFrom,
  isEntry,
  isMinor,
  resumeSetup,
  returnTo,
  setupDots,
  useDraftKey,
  useSameAccount,
  useSetupGate,
} from "@/src/onboarding/flow";

export default function NotificationsScreen() {
  useUiLanguage();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const entry = isEntry(from) ? from : null;
  const key = useDraftKey();
  // First run only: same account/identity guards as the other setup steps.
  const gate = useSetupGate("notifications", !entry);
  if (gate === "wait") return null;
  if (gate) return <Redirect href={gate} />;
  return <NotificationsStep key={key} entry={entry} />;
}

function NotificationsStep({ entry }: { entry: EntryFrom | null }) {
  useUiLanguage();
  const { requestPermissions } = usePushNotifications();
  const sameAccount = useSameAccount();
  const [isRequesting, setIsRequesting] = useState(false);
  // Minors are offered task reminders only. Message alerts are registered only
  // on iOS (dmPush is a no-op elsewhere). Unknown age keeps the adult copy, like setupFlow.
  const birthDate = useSessionStore((st) => st.birthDate);
  const age = ageOnDate(birthDate);
  const messages = Platform.OS === "ios" && !(age != null && age < 18);

  // `visit` changes whenever this screen stops being the active visit: skip,
  // back, blur, unmount (an account switch remounts via `key`). A permission
  // request only navigates if its visit is still current, so a stale result
  // can never push or go back. `left` allows one navigation per visit.
  const visit = useRef(0);
  const left = useRef(false);
  const mounted = useRef(true);
  const requesting = useRef(false);
  useFocusEffect(
    useCallback(() => {
      left.current = false;
      return () => {
        visit.current += 1;
      };
    }, []),
  );
  useEffect(() => {
    // StrictMode runs setup → cleanup → setup in dev; restore on every setup.
    mounted.current = true;
    return () => {
      mounted.current = false;
      visit.current += 1;
    };
  }, []);

  // Allow, deny, cancel and skip all continue to activities — once per visit.
  const leave = () => {
    if (left.current || !mounted.current) return;
    left.current = true;
    visit.current += 1;
    if (entry) returnTo(entry);
    else if (!sameAccount()) router.push(resumeSetup());
    // A minor's setup ends here (Home / invite): replace so Back can't reopen setup.
    else if (isMinor()) router.replace(continueSetup("notifications"));
    else router.push(continueSetup("notifications"));
  };

  const handleAllow = async () => {
    if (requesting.current || left.current) return;
    const mine = visit.current;
    requesting.current = true;
    setIsRequesting(true);
    try {
      await requestPermissions();
    } catch {
      // A failed or cancelled request never blocks the flow.
    }
    requesting.current = false;
    if (mounted.current) setIsRequesting(false);
    // Skipped, went back, unmounted, or the account changed meanwhile: the
    // earlier navigation / setup gate owns the route, so this result stops.
    if (mine !== visit.current || !sameAccount()) return;
    leave();
  };

  return (
    <OnboardingScreen
      scene="sky"
      top={entry ? undefined : <ProgressDots {...setupDots("notifications")} />}
      footer={
        <>
          <PillButton
            tone="light"
            label={isRequesting ? uiText("İzin isteniyor…") : uiText("Hatırlatmaları aç")}
            onPress={handleAllow}
            disabled={isRequesting}
          />
          <CanvasLink
            icon={BellSlash}
            label={entry ? uiText("Vazgeç") : uiText("Şimdilik Atla")}
            accessibilityLabel={entry ? uiText("Vazgeç") : uiText("Şimdilik atla")}
            onPress={leave}
          />
        </>
      }
    >
      <NotificationPreview messages={messages} />
      <CanvasHeading
        title={uiText("Görevini\nhatırlatalım mı?")}
        body={
          messages
            ? uiText("Görevinin zamanı geldiğinde veya bir arkadaşın mesaj yazdığında haber alabilirsin. Mesaj bildirimlerini Ayarlar’dan kapatabilirsin.")
            : uiText("Görevinin zamanı geldiğinde haber alabilirsin.")
        }
      />
      <SkyCard index={2} style={s.card}>
        <View style={s.row}>
          <View style={s.icon}>
            <Bell size={18} color={frame.accentInk} weight="fill" />
          </View>
          <Text style={s.label}>{messages ? uiText("Görev hatırlatmaları ve mesajlar") : uiText("Görev hatırlatmaları")}</Text>
        </View>
      </SkyCard>
    </OnboardingScreen>
  );
}

const s = StyleSheet.create({
  card: { paddingVertical: 12 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 40 },
  icon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: frame.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  label: { flex: 1, fontSize: 15, fontWeight: "700", color: sky.ink },
});
