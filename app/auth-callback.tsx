import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// dayframe://auth-callback: email links (and, on platforms where the browser
// hands the redirect to the app, Google) land here with a one-time PKCE code.
// The code is exchanged for a session on this phone; on success we go back to
// the invite that was waiting, or to the screen that sent the link. Errors
// leave the session and the pending invite untouched.
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { backendEnabled } from "@/src/services/supabase";
import * as Linking from "expo-linking";
import { clearIntent, completeAuthCode, parseAuthUrl, readIntent, recoverConfirmedEmailLink } from "@/src/social/authLink";
import { usePendingInvite } from "@/src/social/SocialSync";
import { FrameScreen, Paper, PillButton, frame } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";

type State =
  | { kind: "working" }
  | { kind: "done"; text: string }
  | { kind: "failed"; text: string; to: string };

function pendingInvite(): Promise<string | null> {
  const store = usePendingInvite;
  if (store.persist.hasHydrated()) return Promise.resolve(store.getState().code);
  return new Promise((resolve) => {
    const unsub = store.persist.onFinishHydration((st) => {
      unsub();
      resolve(st.code);
    });
  });
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export default function AuthCallback() {
  useUiLanguage();
  const params = useLocalSearchParams<{
    code?: string;
    error?: string;
    error_code?: string;
  }>();
  // expo-router only exposes the query; GoTrue may put errors in the fragment.
  const url = Linking.useURL();
  const fromUrl = url && url.includes("auth-callback") ? parseAuthUrl(url) : {};
  const code = first(params.code) || fromUrl.code || "";
  const errorCode =
    first(params.error_code) || first(params.error) || fromUrl.error_code || fromUrl.error || "";
  const [state, setState] = useState<State>({ kind: "working" });
  const [gaveUp, setGaveUp] = useState(false);
  const started = useRef(false);

  // The URL can arrive a moment after the first render; wait briefly before
  // calling the link incomplete.
  useEffect(() => {
    const t = setTimeout(() => setGaveUp(true), 1500);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (started.current || (!code && !errorCode && !gaveUp)) return;
    started.current = true;
    (async () => {
      const intent = await readIntent();
      const back = intent?.returnTo ?? "/account";
      const recovered = backendEnabled && await recoverConfirmedEmailLink(intent).catch(() => false);
      if (!backendEnabled || (!recovered && !code && !errorCode)) {
        setState({ kind: "failed", text: uiText("Bağlantı eksik görünüyor. Yeni bir bağlantı iste."), to: back });
        return;
      }
      if (!code && !recovered) {
        const expired = /expired|invalid|denied/i.test(errorCode);
        setState({
          kind: "failed",
          text: expired
            ? uiText("Bu bağlantının süresi dolmuş ya da daha önce kullanılmış. Yeni bir bağlantı iste.")
            : uiText("Giriş tamamlanamadı. Yeniden dene."),
          to: back,
        });
        return;
      }
      const res = recovered ? { kind: "linked" as const } : await completeAuthCode(code);
      if (res.kind === "error") {
        setState({
          kind: "failed",
          text: res.expired
            ? uiText("Bu bağlantı geçersiz ya da süresi dolmuş. Bağlantıyı isteği yaptığın telefonda ve en son gelen e-postadan aç.")
            : uiText("Giriş tamamlanamadı. İnternet bağlantını kontrol edip yeni bir bağlantı iste."),
          to: back,
        });
        return;
      }
      await clearIntent();
      haptic("success");
      setState({
        kind: "done",
        text:
          res.kind === "linked" && intent?.kind !== "email-signin"
            ? uiText("E-postan doğrulandı, hesabın bağlandı.")
            : uiText("Hesabına giriş yaptın."),
      });
      // The invite that was open before sign-in comes first.
      const invite = await pendingInvite();
      setTimeout(() => router.replace((invite ? `/invite/${invite}` : back) as Href), 700);
    })();
  }, [code, errorCode, gaveUp]);

  return (
    <FrameScreen title={uiText("Hesap")}>
      <Paper style={s.paper}>
        {state.kind === "working" ? (
          <View style={s.center}>
            <ActivityIndicator color={frame.ink} />
            <Text style={s.body}>{uiText("Bağlantı doğrulanıyor…")}</Text>
          </View>
        ) : state.kind === "done" ? (
          <Text accessibilityLiveRegion="polite" style={s.title}>
            {state.text}
          </Text>
        ) : (
          <View style={s.gap}>
            <Text accessibilityLiveRegion="polite" style={s.title}>{uiText("Bağlantı açılamadı")}</Text>
            <Text style={s.body}>{state.text}</Text>
            <Text style={s.note}>{uiText("Hesabın ve bekleyen davetin olduğu gibi duruyor.")}</Text>
            <PillButton label={uiText("Geri dön")} onPress={() => router.replace(state.to as Href)} />
          </View>
        )}
      </Paper>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  paper: { padding: 18, marginBottom: 10 },
  center: { alignItems: "center", gap: 12, paddingVertical: 12 },
  gap: { gap: 10 },
  title: { fontSize: 17, fontWeight: "700", color: frame.ink },
  body: { fontSize: 14, lineHeight: 20, color: frame.inkSoft },
  note: { fontSize: 13, color: frame.muted },
});
