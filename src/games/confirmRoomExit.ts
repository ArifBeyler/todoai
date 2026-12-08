import { Alert, Platform } from "react-native";
import { uiText } from "@/src/i18n/uiCopy";

export function confirmRoomExit(leave: () => void) {
  const title = uiText("Odadan ayrılmak istiyor musun?");
  const body = uiText(
    "Ayrılırsan oda herkes için kapanır. Bağlantın kesilirse odada kalırsın.",
  );
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.confirm(title + "\n" + body))
      leave();
    return;
  }
  Alert.alert(
    title,
    body,
    [
      { text: uiText("Odada kal"), style: "cancel" },
      {
        text: uiText("Odadan ayrıl"),
        style: "destructive",
        onPress: leave,
      },
    ],
    { cancelable: true },
  );
}
