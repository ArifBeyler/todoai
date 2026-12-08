import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { ChatCircleDots } from "phosphor-react-native";
import * as N from "expo-notifications";
import { useCallback, useEffect, useState } from "react";
import { Linking, Platform, StyleSheet, Switch, Text, View } from "react-native";
import { useActiveApp } from "@/src/messages/unread";
import { usePushNotifications } from "@/src/hooks/usePushNotifications";
import { useAccount } from "@/src/social/account";
import { Row, PillButton, frame } from "@/src/ui/frame";
import { useMessagePreference } from "./messagePreference";

export function MessagePushSetting() {
  useUiLanguage();
  const owner = useAccount((s) => s.userId);
  return <Setting key={owner ?? "local"} />;
}

function Setting() {
  useUiLanguage();
  const pref = useMessagePreference();
  const active = useActiveApp();
  const { requestPermissions } = usePushNotifications();
  const [permission, setPermission] = useState<"allowed" | "ask" | "settings" | null>(null);
  const [requesting, setRequesting] = useState(false);
  const [error, setError] = useState(false);
  const refresh = useCallback(async () => {
    if (Platform.OS !== "ios") return;
    const p = await N.getPermissionsAsync();
    setPermission(p.granted || p.ios?.status === N.IosAuthorizationStatus.PROVISIONAL ? "allowed" : p.canAskAgain ? "ask" : "settings");
  }, []);
  useEffect(() => { if (active) void refresh().catch(() => undefined); }, [active, refresh]);
  const ask = async () => {
    setRequesting(true); setError(false);
    try { await requestPermissions(); await refresh(); }
    catch { setError(true); }
    finally { setRequesting(false); }
  };
  return <View>
    <Row icon={ChatCircleDots} label={uiText("Mesajlar")} trailing={<Switch accessibilityLabel={uiText("Mesaj bildirimleri")}
      disabled={!pref.known || pref.saving} value={pref.enabled} onValueChange={pref.set} />} />
    {pref.enabled && permission === "ask" ? <PillButton label={uiText("Bildirim izni ver")} tone="light" loading={requesting} onPress={() => void ask()} /> : null}
    {pref.enabled && permission === "settings" ? <PillButton label={uiText("iPhone ayarlarını aç")} tone="light" onPress={() => void Linking.openSettings().catch(() => setError(true))} /> : null}
    {error || pref.failed || pref.saveFailed ? <Text accessibilityLiveRegion="polite" style={s.error}>{uiText("Bildirim tercihini kontrol edip yeniden dene.")}</Text> : null}
    {pref.failed ? <PillButton label={uiText("Tercihi yeniden yükle")} tone="light" onPress={() => void pref.retry()} /> : null}
  </View>;
}
const s = StyleSheet.create({ error: { padding: 8, color: frame.danger, fontSize: 13 } });
