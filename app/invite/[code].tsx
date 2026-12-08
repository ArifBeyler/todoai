import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useProfileAge } from "@/src/profile/useProfileAge";
// Invite confirmation, opened by dayframe://invite/KOD (cold start or while
// running) or by typing a code. The code is kept (usePendingInvite) until it
// is used or dismissed, so sign-in (Apple, Google, email link), onboarding or a restart don't lose
// it. Nothing is redeemed until the user taps "Daveti kabul et".
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useSessionStore } from "@state/useSessionStore";
import { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { Check, UserPlus } from "phosphor-react-native";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { AccountConnect } from "@/src/social/AccountConnect";
import { ProfileCompletion } from "@/src/profile/ProfileCompletion";
import {
  groupCode,
  INVITE_ERROR_TEXT,
  normalizeCode,
  redeemInvite,
  useRefreshFriends,
  type InviteError,
  type RealFriend,
} from "@/src/social/friends";
import { usePendingInvite } from "@/src/social/SocialSync";
import { FrameScreen, Paper, PillButton, frame } from "@/src/ui/frame";
import { Appear, haptic } from "@/src/ui/motion";

// These won't change on retry, so the stored code is dropped.
const FINAL: InviteError[] = ["invalid", "expired", "used", "own_code"];

const toFriends = () => router.replace("/invite");

export default function InviteScreen() {
  useUiLanguage();
  const params = useLocalSearchParams<{ code?: string }>();
  const code = normalizeCode(String(params.code ?? ""));
  const real = useIsRealAccount();
  const { age } = useProfileAge();
  const adult = age != null && age >= 18;
  const ready = useAccount((a) => a.ready);
  const setPending = usePendingInvite((st) => st.set);
  const onboarded = useSessionStore((st) => st.onboardingCompleted);
  const refreshFriends = useRefreshFriends();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<InviteError | null>(null);
  const [friend, setFriend] = useState<{ who: RealFriend; already: boolean } | null>(null);

  useEffect(() => {
    if (backendEnabled && code) setPending(code);
  }, [code, setPending]);

  const accept = async () => {
    setBusy(true);
    setError(null);
    const res = await redeemInvite(code);
    setBusy(false);
    if (res.ok) {
      haptic("success");
      setPending(null);
      setFriend({ who: res.friend, already: res.already });
      refreshFriends();
      return;
    }
    setError(res.error);
    if (FINAL.includes(res.error)) setPending(null);
  };

  const dismiss = () => {
    setPending(null);
    toFriends();
  };

  // Link opened before onboarding: keep the code and finish onboarding first;
  // complete.tsx comes back here. (Idempotent store write.)
  if (backendEnabled && !onboarded) {
    if (code) usePendingInvite.getState().set(code);
    return <Redirect href="/" />;
  }

  if (!backendEnabled) {
    return (
      <FrameScreen title={uiText("Davet")} back>
        <Paper style={s.paper}>
          <Text style={s.body}>{uiText("Bu sürümde sunucu bağlı değil, davetler kullanılamıyor.")}</Text>
        </Paper>
      </FrameScreen>
    );
  }

  if (friend) {
    return (
      <FrameScreen title={uiText("Davet")} back={toFriends}>
        <Appear index={0}>
          <Paper style={[s.paper, s.center]}>
            <Image source={{ uri: friend.who.image }} style={s.portrait} accessibilityIgnoresInvertColors />
            <View style={s.done}>
              <Check size={16} color={frame.success} weight="bold" />
              <Text style={s.doneText}>
                {friend.already ? uiText("Zaten arkadaşsınız") : uiText("Artık arkadaşsınız")}
              </Text>
            </View>
            <Text style={s.title}>{friend.who.name}</Text>
            <PillButton label={uiText("Arkadaşlarım")} onPress={toFriends} style={s.wide} />
          </Paper>
        </Appear>
        <Appear index={1}>
          <ProfileCompletion style={s.paper} />
        </Appear>
      </FrameScreen>
    );
  }

  return (
    <FrameScreen title={uiText("Davet")} back>
      <Appear index={0}>
        <Paper style={s.paper}>
          <View style={s.head}>
            <UserPlus size={22} color={frame.ink} weight="bold" />
            <Text style={s.title}>{uiText("Arkadaşlık daveti")}</Text>
          </View>
          <Text style={s.body}>{uiText("Kabul edersen davet eden kişiyle arkadaş olursunuz ve birbirinizin piksel profilini görürsünüz.")}</Text>
          <Text style={s.code} accessibilityLabel={uiText("Kod {{v1}}", [code.split("").join(" ")])}>
            {code ? groupCode(code) : uiText("Kod yok")}
          </Text>

          {ready && !real ? (
            <View style={s.apple}>
              <AccountConnect
                returnTo={`/invite/${code}`}
                reason={uiText("Daveti kabul etmek için hesabını Apple, Google ya da e-postayla bağla. Davet bu ekranda seni bekler.")}
              />
            </View>
          ) : null}

          {real && !adult ? <Text style={s.body}>{INVITE_ERROR_TEXT.age_restricted}</Text> : null}
          {error ? (
            <Text accessibilityLiveRegion="polite" style={s.error}>
              {INVITE_ERROR_TEXT[error]}
            </Text>
          ) : null}

          <PillButton
            label={uiText("Daveti kabul et")}
            icon={Check}
            disabled={!real || !adult || code.length < 10 || (!!error && FINAL.includes(error))}
            loading={busy}
            onPress={accept}
            style={s.wide}
          />
          <PillButton label={uiText("Vazgeç")} tone="light" onPress={dismiss} style={s.secondary} />
        </Paper>
      </Appear>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  paper: { padding: 16, paddingBottom: 18, marginBottom: 10, gap: 10 },
  center: { alignItems: "center" },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontSize: 22, fontWeight: "700", letterSpacing: -0.5, color: frame.ink },
  body: { fontSize: 14, lineHeight: 20, color: frame.inkSoft },
  code: {
    marginVertical: 6,
    fontSize: 28,
    fontWeight: "800",
    letterSpacing: 2,
    textAlign: "center",
    color: frame.ink,
  },
  apple: { marginVertical: 4 },
  error: { fontSize: 14, color: frame.danger, fontWeight: "600" },
  wide: { alignSelf: "stretch", marginTop: 4 },
  secondary: { alignSelf: "stretch" },
  portrait: { width: 120, height: 120, borderRadius: 30, backgroundColor: "#C2D2C5" },
  done: { flexDirection: "row", alignItems: "center", gap: 6 },
  doneText: { fontSize: 14, fontWeight: "700", color: frame.success },
});
