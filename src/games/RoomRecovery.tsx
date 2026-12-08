import { Text } from "react-native";
import { uiText } from "@/src/i18n/uiCopy";
import { frame, PillButton } from "@/src/ui/frame";

export function RoomRecovery({
  missing,
  failed,
  retry,
  reset,
}: {
  missing: boolean;
  failed: boolean;
  retry: () => void;
  reset: () => void;
}) {
  const message = missing
    ? "Oda bulunamadı veya dolu."
    : failed
      ? "Bağlantı bekleniyor. Odan saklanıyor."
      : "Oda açılıyor…";
  return (
    <>
      <Text style={{ color: frame.onCanvas, fontSize: 16, fontWeight: "600" }}>
        {uiText(message)}
      </Text>
      {missing ? (
        <PillButton label={uiText("Oda seçimine dön")} onPress={reset} />
      ) : (
        failed && <PillButton label={uiText("Tekrar bağlan")} onPress={retry} />
      )}
    </>
  );
}
