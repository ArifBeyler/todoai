import { router, useLocalSearchParams } from "expo-router";
import { isPeer } from "@/src/messages/direct";
import { PillButton } from "@/src/ui/frame";
import { uiText } from "@/src/i18n/uiCopy";

export function ReturnToGameChat() {
  const { peer } = useLocalSearchParams<{ peer?: string }>();
  if (!isPeer(peer)) return null;
  return (
    <PillButton
      tone="light"
      label={uiText("Sohbete dön")}
      onPress={() =>
        router.dismissTo({ pathname: "/messages/[id]", params: { id: peer } })
      }
    />
  );
}
