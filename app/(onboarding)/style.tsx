import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Check } from "phosphor-react-native";
import { useSessionStore } from "@state/useSessionStore";
import { VISUAL_STYLES } from "@/src/constants/styles";
import { frame, Paper, PillButton } from "@/src/ui/frame";
import {
  CanvasHeading,
  OnboardingScreen,
  ProgressDots,
} from "@/src/components/OnboardingFrame";

// Muted swatches that sit well on paper.
const styleColors: Record<string, string> = {
  illustration: "#C9D6CB",
  watercolor: "#D3DAE4",
  anime: "#EFC6BA",
  minimal: "#E4E3E1",
  comic: "#EED8A9",
  pixel: "#BFC8D8",
};

export default function StyleScreen() {
  const { stylePreference, setStylePreference } = useSessionStore();

  return (
    <OnboardingScreen
      top={<ProgressDots count={4} index={0} />}
      footer={
        <PillButton
          tone="light"
          label="Devam Et"
          onPress={() => router.push("/(onboarding)/frequency")}
        />
      }
    >
      <CanvasHeading
        title="Tarzınızı seçin"
        body="Üretilecek tüm görseller seçtiğiniz estetikte olacak."
      />
      <Paper>
        <View style={s.grid} accessibilityRole="radiogroup">
          {VISUAL_STYLES.map((item) => {
            const isSelected = stylePreference === item.value;
            return (
              <Pressable
                key={item.value}
                style={s.cell}
                accessibilityRole="radio"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: isSelected, checked: isSelected }}
                onPress={() => setStylePreference(item.value)}
              >
                {({ pressed }) => (
                  <View
                    style={[
                      s.tile,
                      isSelected && s.tileSelected,
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <View
                      style={[
                        s.swatch,
                        {
                          backgroundColor:
                            styleColors[item.value] ?? frame.inset,
                        },
                      ]}
                    >
                      {isSelected ? (
                        <View style={s.check}>
                          <Check size={12} color="white" weight="bold" />
                        </View>
                      ) : null}
                    </View>
                    <Text style={s.label}>{item.label}</Text>
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      </Paper>
    </OnboardingScreen>
  );
}

const s = StyleSheet.create({
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  cell: { width: "48.5%" },
  tile: {
    backgroundColor: frame.paperRaised,
    borderRadius: frame.radiusInner,
    borderWidth: 2,
    borderColor: "transparent",
    padding: 6,
    paddingBottom: 12,
    gap: 10,
  },
  tileSelected: { borderColor: frame.ink },
  swatch: { height: 86, borderRadius: 16 },
  check: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#191A1C",
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 15,
    fontWeight: "600",
    color: frame.ink,
    paddingHorizontal: 6,
  },
});
