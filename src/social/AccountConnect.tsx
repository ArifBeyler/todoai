// "Hesabını bağla" card for screens that need a real account (invites,
// friendships, Ayarlar > Hesap). Three ways, each keeping this phone's
// anonymous account (same user id) when it is new:
//   - Apple (unchanged from slice 2),
//   - Google (opt-in, see authLink.googleEnabled),
//   - email: a one-time link, opened on this phone.
// "Var olan hesabıma giriş yap" is a separate, explicit choice; so is
// switching when Apple/Google/email already belongs to another account.
// Cancelling or any error leaves the session and the pending invite as they were.
import * as AppleAuthentication from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { EnvelopeSimple, GoogleLogo } from "phosphor-react-native";
import { APP_NAME } from "@/src/brand";
import { PillButton, frame } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";
import { useAccount } from "./account";
import { appleAvailable, connectApple, switchToApple } from "./appleAccount";
import {
  connectGoogle,
  googleEnabled,
  isEmail,
  normalizeEmail,
  sendEmailLink,
  sendSignInLink,
  switchToGoogle,
  type EmailResult,
  type GoogleResult,
} from "./authLink";

const SWITCH_BODY =
  "Mevcut hesabına geçersen arkadaşların ve profilin o hesaptan gelir. Görevlerin ve karelerin bu telefonda kalır.";

function ask(title: string, body: string, yes: string): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(
      title,
      body,
      [
        { text: "Vazgeç", style: "cancel", onPress: () => resolve(false) },
        { text: yes, onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

const EMAIL_TEXT: Record<Exclude<EmailResult["kind"], "sent" | "exists">, string> = {
  invalid: "Geçerli bir e-posta adresi yaz (ör. ad@gmail.com).",
  no_account: "Bu e-postayla açılmış bir hesap bulunamadı. Adresi kontrol et ya da bu hesabı bağla.",
  rate_limited: "Çok sık bağlantı istendi. Bir dakika bekleyip yeniden dene.",
  not_authorized:
    "Bu adrese şu an e-posta gönderemiyoruz. Pilot sürümde yalnız izin verilen adreslere bağlantı gidiyor; izinli bir adres dene ya da Apple ile bağlan.",
  error: "Bağlantı gönderilemedi. İnternet bağlantını kontrol edip yeniden dene.",
};

const RESEND_SECONDS = 60;

// ── Email ─────────────────────────────────────────────────────────────────

/**
 * mode "link": add an email to this (anonymous) account, same user id.
 * mode "signin": sign into an account that already has this email.
 */
export function EmailConnect({
  mode: initialMode,
  returnTo,
  allowLink = true,
}: {
  mode: "link" | "signin";
  returnTo: string;
  /** False on a real account: only "sign into another account" is offered. */
  allowLink?: boolean;
}) {
  const pendingEmail = useAccount((a) => a.pendingEmail);
  const [mode, setMode] = useState(initialMode);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [sentMode, setSentMode] = useState<"link" | "signin">("link");
  const [message, setMessage] = useState<string | null>(null);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const sent = (address: string, how: "link" | "signin") => {
    setSentTo(address);
    setSentMode(how);
    setWait(RESEND_SECONDS);
    haptic("success");
  };

  /** Existing-account sign-in link. Asks first unless already confirmed. */
  const signIn = async (address: string, confirmed: boolean) => {
    if (
      !confirmed &&
      !(await ask(
        "Var olan hesabına geçilsin mi?",
        `${address} adresine giriş bağlantısı göndereceğiz. Bağlantıyı açınca bu telefonda o hesap kullanılır. ${SWITCH_BODY}`,
        "Bağlantı gönder",
      ))
    ) {
      return;
    }
    const res = await sendSignInLink(address, returnTo);
    if (res.kind === "sent") sent(address, "signin");
    else if (res.kind !== "exists") setMessage(EMAIL_TEXT[res.kind]);
  };

  const send = async (resend = false) => {
    if (busy) return;
    const address = normalizeEmail(resend && sentTo ? sentTo : email);
    if (!isEmail(address)) {
      setMessage(EMAIL_TEXT.invalid);
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      if ((resend ? sentMode : mode) === "signin") {
        // A resend repeats a sign-in the user already confirmed.
        await signIn(address, resend);
        return;
      }
      const res = await sendEmailLink(address, returnTo);
      if (res.kind === "sent") {
        sent(address, "link");
      } else if (res.kind === "exists") {
        if (
          await ask(
            "Bu e-postanın zaten bir hesabı var",
            `${address} başka bir ${APP_NAME} hesabına bağlı. O hesaba giriş bağlantısı gönderelim mi? ${SWITCH_BODY}`,
            "Mevcut hesabıma geç",
          )
        ) {
          await signIn(address, true);
        }
      } else {
        setMessage(EMAIL_TEXT[res.kind]);
      }
    } finally {
      setBusy(false);
    }
  };

  if (sentTo) {
    return (
      <View style={s.emailBox}>
        <Text style={s.sentTitle}>E-postanı kontrol et</Text>
        <Text style={s.body}>
          {sentTo} adresine tek kullanımlık bir bağlantı gönderdik.{" "}
          <Text style={s.strong}>E-postayı bu telefonda aç</Text> ve bağlantıya dokun; başka bir cihazda
          açılırsa çalışmaz. Gelmediyse gereksiz klasörüne de bak.
        </Text>
        <Text style={s.note}>
          {sentMode === "link"
            ? "Bağlantıyı açana kadar bu hesap misafir olarak kalır. Yalnız en son gönderilen bağlantı çalışır."
            : "Bağlantıyı açana kadar bu telefondaki hesap değişmez. Yalnız en son gönderilen bağlantı çalışır."}
        </Text>
        <View style={s.row}>
          <PillButton
            label={wait > 0 ? `Yeniden gönder (${wait})` : "Yeniden gönder"}
            tone="light"
            disabled={wait > 0}
            loading={busy}
            onPress={() => send(true)}
            style={s.grow}
          />
          <PillButton
            label="Farklı e-posta"
            tone="light"
            onPress={() => {
              setSentTo(null);
              setMessage(null);
            }}
            style={s.grow}
          />
        </View>
        {message ? (
          <Text accessibilityLiveRegion="polite" style={s.error}>
            {message}
          </Text>
        ) : null}
      </View>
    );
  }

  return (
    <View style={s.emailBox}>
      <Text style={s.label}>
        {mode === "link" ? "E-posta ile bağla" : "Var olan hesabına e-posta ile giriş"}
      </Text>
      {mode === "link" && pendingEmail ? (
        <Text style={s.note}>{pendingEmail} için gönderilen bağlantı henüz açılmadı.</Text>
      ) : null}
      <TextInput
        value={email}
        onChangeText={(t) => {
          setEmail(t);
          if (message) setMessage(null);
        }}
        placeholder="ad@gmail.com"
        placeholderTextColor={frame.faint}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={254}
        returnKeyType="send"
        onSubmitEditing={() => send()}
        accessibilityLabel="E-posta adresi"
        style={s.input}
      />
      <PillButton
        label="Bağlantı gönder"
        icon={EnvelopeSimple}
        disabled={!email.trim()}
        loading={busy}
        onPress={() => send()}
      />
      {message ? (
        <Text accessibilityLiveRegion="polite" style={s.error}>
          {message}
        </Text>
      ) : null}
      {allowLink ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setMode(mode === "link" ? "signin" : "link");
            setMessage(null);
          }}
          hitSlop={8}
        >
          <Text style={s.switchMode}>
            {mode === "link"
              ? "Daha önce açtığın bir hesap mı var? Var olan hesabına giriş yap"
              : "Bu telefondaki hesabı e-postayla bağla"}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ── Google ────────────────────────────────────────────────────────────────

/**
 * Google button. Always links first (same account). Only if that Google
 * identity already has an account does it offer, after confirmation, to
 * switch to it, so it can never open a blank new account by accident.
 */
export function GoogleConnect() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  if (!googleEnabled) return null;

  const report = (r: GoogleResult) => {
    if (r.kind === "linked" || r.kind === "switched") haptic("success");
    else if (r.kind === "error") setMessage("Google ile bağlanılamadı. Yeniden dene.");
    else if (r.kind === "unavailable") setMessage("Google ile giriş bu sürümde kapalı.");
  };

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = await connectGoogle();
      if (r.kind === "exists") {
        if (
          await ask(
            `Bu Google hesabının zaten bir ${APP_NAME} hesabı var`,
            SWITCH_BODY,
            "Mevcut hesabıma geç",
          )
        ) {
          report(await switchToGoogle());
        }
        return;
      }
      report(r);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View>
      <PillButton
        label="Google ile devam et"
        icon={GoogleLogo}
        tone="light"
        loading={busy}
        onPress={run}
      />
      {message ? (
        <Text accessibilityLiveRegion="polite" style={s.error}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

// ── Card ──────────────────────────────────────────────────────────────────

export function AccountConnect({ reason, returnTo }: { reason: string; returnTo: string }) {
  const [appleOk, setAppleOk] = useState<boolean | null>(null);
  const [appleBusy, setAppleBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [showEmail, setShowEmail] = useState(false);
  const pendingEmail = useAccount((a) => a.pendingEmail);

  useEffect(() => {
    appleAvailable().then(setAppleOk);
  }, []);

  const runApple = async () => {
    if (appleBusy) return;
    setAppleBusy(true);
    setMessage(null);
    try {
      const result = await connectApple();
      if (result.kind === "linked") {
        haptic("success");
      } else if (result.kind === "exists") {
        if (await ask("Bu Apple kimliğinin zaten bir hesabı var", SWITCH_BODY, "Mevcut hesabıma geç")) {
          const switched = await switchToApple(result.token);
          if (switched === "switched") haptic("success");
          else if (switched === "error") setMessage("Hesabına geçilemedi. Yeniden dene.");
        }
      } else if (result.kind === "unavailable") {
        setMessage("Apple ile giriş bu cihazda kullanılamıyor.");
      } else if (result.kind === "error") {
        setMessage("Apple ile bağlanılamadı. Yeniden dene.");
      }
    } finally {
      setAppleBusy(false);
    }
  };

  return (
    <View style={s.card}>
      <Text style={s.title}>Hesabını bağla</Text>
      <Text style={s.body}>{reason}</Text>

      {appleOk === null || appleBusy ? (
        <ActivityIndicator style={s.apple} color={frame.ink} />
      ) : appleOk ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={14}
          style={s.apple}
          onPress={runApple}
        />
      ) : null}
      {message ? (
        <Text accessibilityLiveRegion="polite" style={s.error}>
          {message}
        </Text>
      ) : null}

      <GoogleConnect />

      {showEmail || pendingEmail ? (
        <EmailConnect mode="link" returnTo={returnTo} />
      ) : (
        <PillButton
          label="E-posta ile devam et"
          icon={EnvelopeSimple}
          tone="light"
          onPress={() => setShowEmail(true)}
        />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    gap: 10,
    padding: 16,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
  },
  title: { fontSize: 17, fontWeight: "700", color: frame.ink },
  body: { fontSize: 14, lineHeight: 20, color: frame.inkSoft },
  strong: { fontWeight: "700", color: frame.ink },
  note: { fontSize: 13, lineHeight: 18, color: frame.muted },
  label: { fontSize: 14, fontWeight: "700", color: frame.ink },
  apple: { height: 48, marginTop: 4 },
  error: { fontSize: 13, color: frame.danger, fontWeight: "600", marginTop: 4 },
  emailBox: { gap: 8, marginTop: 4 },
  sentTitle: { fontSize: 15, fontWeight: "700", color: frame.ink },
  input: {
    height: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    backgroundColor: frame.paper,
    borderWidth: 1,
    borderColor: frame.line,
    fontSize: 16,
    color: frame.ink,
  },
  row: { flexDirection: "row", gap: 8 },
  grow: { flex: 1 },
  switchMode: {
    fontSize: 13,
    fontWeight: "600",
    color: frame.ink,
    textDecorationLine: "underline",
    marginTop: 4,
  },
});
