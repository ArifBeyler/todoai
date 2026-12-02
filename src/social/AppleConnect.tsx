// "Apple ile bağlan" card for screens that need a real account (invites,
// friendships). Links Apple to the current anonymous account; if the Apple ID
// already has a Dayko account, asks before switching to it. Cancelling or an
// error leaves the current session and the screen as they were.
import * as AppleAuthentication from "expo-apple-authentication";
import { useEffect, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import { frame } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";
import { appleAvailable, connectApple, switchToApple } from "./appleAccount";

function confirmSwitch(): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(
      "Bu Apple kimliğinin zaten bir hesabı var",
      "Mevcut hesabına geçersen arkadaşların ve profilin o hesaptan gelir. Görevlerin ve karelerin bu telefonda kalır.",
      [
        { text: "Vazgeç", style: "cancel", onPress: () => resolve(false) },
        { text: "Mevcut hesabıma geç", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

export function AppleConnect({ reason }: { reason: string }) {
  const [available, setAvailable] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    appleAvailable().then(setAvailable);
  }, []);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const result = await connectApple();
      if (result.kind === "linked") {
        haptic("success");
      } else if (result.kind === "exists") {
        if (await confirmSwitch()) {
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
      setBusy(false);
    }
  };

  return (
    <View style={s.card}>
      <Text style={s.title}>Apple ile bağlan</Text>
      <Text style={s.body}>{reason}</Text>
      {available === false ? (
        <Text style={s.note}>Apple ile giriş yalnız iPhone uygulamasında açık.</Text>
      ) : available === null || busy ? (
        <ActivityIndicator style={s.button} color={frame.ink} />
      ) : (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={14}
          style={s.button}
          onPress={run}
        />
      )}
      {message ? (
        <Text accessibilityLiveRegion="polite" style={s.error}>
          {message}
        </Text>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    gap: 8,
    padding: 16,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
  },
  title: { fontSize: 17, fontWeight: "700", color: frame.ink },
  body: { fontSize: 14, lineHeight: 20, color: frame.inkSoft },
  note: { fontSize: 13, color: frame.muted },
  button: { height: 48, marginTop: 6 },
  error: { fontSize: 13, color: "#B3261E", fontWeight: "600" },
});
