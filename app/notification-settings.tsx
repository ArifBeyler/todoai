import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { Appear } from "@/src/ui/motion";
import * as Notifications from "expo-notifications";
import { useCallback, useState } from "react";
import { AppState, Linking, Platform, Text } from "react-native";
import { useFocusEffect } from "expo-router";
import { FrameScreen, Paper, PillButton, frame } from "@/src/ui/frame";
import { usePushNotifications } from "@/src/hooks/usePushNotifications";
import { MessagePushSetting } from "@/src/notifications/MessagePushSetting";

export default function NotificationSettings() {
  useUiLanguage();
  const [permission, setPermission] = useState<Notifications.NotificationPermissionsStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { requestPermissions } = usePushNotifications();
  const native = Platform.OS === "ios" || Platform.OS === "android";
  const refresh = useCallback(async () => {
    if (!native) return;
    try { setPermission(await Notifications.getPermissionsAsync()); setFailed(false); }
    catch { setFailed(true); }
  }, [native]);
  useFocusEffect(useCallback(() => {
    void refresh();
    const sub = AppState.addEventListener("change", state => { if (state === "active") void refresh(); });
    return () => sub.remove();
  }, [refresh]));
  const allowed = permission?.granted || permission?.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  const action = async () => {
    setBusy(true);
    try {
      if (!permission || failed) await refresh();
      else if (allowed || !permission.canAskAgain) await Linking.openSettings();
      else { await requestPermissions(); await refresh(); }
    } catch { setFailed(true); }
    finally { setBusy(false); }
  };
  return (
    <FrameScreen title={uiText("Bildirim tercihleri")} back>
      <Appear index={0}>
        <Paper title={uiText("Cihaz izni")}>
          <Text accessibilityLiveRegion="polite" style={{ color: frame.inkSoft, fontSize: 15, marginBottom: 12 }}>
            {!native ? uiText("Cihaz izinlerini mobil uygulamada yönetebilirsin.") : failed ? uiText("Cihaz ayarlarına erişilemedi.") : !permission ? uiText("İzin durumu okunuyor…") : allowed ? uiText("Bu cihazda bildirimlere izin verdin.") : uiText("Bu cihazda bildirim izni kapalı.")}
          </Text>
          {native && <PillButton loading={busy} onPress={() => void action()} label={failed || !permission ? uiText("Yeniden kontrol et") : allowed || !permission.canAskAgain ? uiText("Cihaz ayarlarını aç") : uiText("Bildirimlere izin ver")} />}
        </Paper>
      </Appear>
      <Appear index={1}>
        <Paper title={uiText("Mesaj bildirimleri")}><MessagePushSetting /></Paper>
      </Appear>
    </FrameScreen>
  );
}
