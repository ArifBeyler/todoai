import { router, type Href } from "expo-router";
import { ChatsTeardrop, GameController } from "phosphor-react-native";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAB_BAR_HEIGHT } from "@/src/components/CustomTabBar";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { DiagonalChoice } from "@/src/ui/DiagonalChoice";
export function ExploreLobby({ onQuestions }: { onQuestions: () => void }) {
  useUiLanguage();
  const { bottom } = useSafeAreaInsets();
  return (
    <View
      style={{
        flex: 1,
        alignSelf: "center",
        width: "100%",
        maxWidth: 640,
        paddingHorizontal: 14,
        marginBottom: TAB_BAR_HEIGHT + bottom + 14,
      }}
    >
      <DiagonalChoice
        first={{
          label: uiText("Soru Cevap"),
          icon: ChatsTeardrop,
          onPress: onQuestions,
        }}
        second={{
          label: uiText("Oyunlar"),
          icon: GameController,
          onPress: () => router.push("/games" as Href),
        }}
      />
    </View>
  );
}
