import * as Notifications from "expo-notifications";
import { Bell } from "phosphor-react-native";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Platform, Text, View } from "react-native";
import { frame } from "@/src/ui/frame";

export function CrushAlertNote() {
  const { t } = useTranslation("crush");
  const [allowed, setAllowed] = useState(false);
  useEffect(() => {
    if (Platform.OS !== "ios") return;
    let mounted = true;
    async function refresh() {
      const permission = await Notifications.getPermissionsAsync().catch(() => null);
      if (mounted) setAllowed(!!permission && (permission.granted || permission.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL));
    }
    void refresh();
    const listener = AppState.addEventListener("change", state => { if (state === "active") void refresh(); });
    return () => { mounted = false; listener.remove(); };
  }, []);

  if (!allowed) return null;
  return <View style={{ flexDirection: "row", gap: 10, alignItems: "center" }}>
    <Bell size={22} color={frame.onCanvasMuted} />
    <Text style={{ flex: 1, fontSize: 14, lineHeight: 20, color: frame.onCanvasMuted }}>{t("notify")}</Text>
  </View>;
}
