import { Image, StyleSheet, View } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import Svg, { Circle } from "react-native-svg";
import { APP_NAME } from "@/src/brand";
import { frame } from "@/src/ui/frame";
import { WORD, ROWS } from "@/src/pixel/wordmark";
import { Enter } from "./Enter";

export function Wordmark({ width }: { width: number }) {
  return (
    <Svg width={width} height={width * ROWS / WORD.cols} viewBox={`0 0 ${WORD.cols} ${ROWS}`} accessible accessibilityLabel={APP_NAME}>
      {WORD.cells.map(({ r, c, on }) => <Circle key={r * WORD.cols + c} cx={c + 0.5} cy={r + 0.5} r={0.35} fill={on ? frame.accent : "#353A34"} />)}
    </Svg>
  );
}

const collections = {
  journal: [require("../../assets/images/onboarding/dog-pixel.png"), require("../../assets/images/onboarding/bookshop-pixel.jpg"), require("../../assets/images/onboarding/walk-pixel.jpg")],
  people: [require("../../assets/images/onboarding/mirror-photo.jpg"), require("../../assets/images/onboarding/outfit-pixel.png"), require("../../assets/images/onboarding/couple-pixel.png")],
  nearby: [require("../../assets/images/onboarding/pier-photo.jpg"), require("../../assets/images/onboarding/walk-pixel.jpg"), require("../../assets/images/onboarding/bookshop-photo.jpg")],
  message: [require("../../assets/images/onboarding/dog-photo.jpg"), require("../../assets/images/onboarding/kiss-pixel.jpg"), require("../../assets/images/onboarding/couple-photo.jpg")],
};
export function FloatingPrints({ theme = "journal", large = false }: { theme?: keyof typeof collections; large?: boolean }) {
  const focused = useIsFocused();
  const side = large ? 122 : 76;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={[s.row, { height: side * 1.28 }]}>
      {collections[theme].map((source, i) => {
        const angle = [-13, 4, 15][i];
        return <Enter key={source} active={focused} delay={130 + i * 140} float={3 + i} from={{ y: 14, rotate: angle - 6 }} to={{ rotate: angle }} style={[s.print, { width: side, height: side * 1.09, marginLeft: i ? -side * 0.25 : 0, marginTop: i === 1 ? -10 : 6, zIndex: i === 1 ? 2 : 1 }]}>
          <Image source={source} resizeMode="cover" style={s.photo} />
        </Enter>;
      })}
    </View>
  );
}
const s = StyleSheet.create({
  row: { alignItems: "center", justifyContent: "center", flexDirection: "row" },
  print: { padding: 3, paddingBottom: 7, borderRadius: 6, backgroundColor: "#D2D5BD", shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowRadius: 5, shadowOpacity: 0.45 },
  photo: { width: "100%", height: "100%", borderRadius: 3 },
});
