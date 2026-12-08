import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { router } from "expo-router";
import { CalendarBlank, CalendarCheck, CalendarX } from "phosphor-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSessionStore } from "@state/useSessionStore";
import { frame, Paper, PillButton } from "@/src/ui/frame";
import {
  CanvasHeading,
  OnboardingScreen,
  ProgressDots,
} from "@/src/components/OnboardingFrame";

const options = [
  { value: "daily", get title() { return uiText("Her gün"); }, get sub() { return uiText("Günlük görsel üretimi"); }, Icon: CalendarCheck },
  { value: "every3days", get title() { return uiText("3 günde bir"); }, get sub() { return uiText("Haftada 2-3 görsel"); }, Icon: CalendarBlank },
  { value: "weekly", get title() { return uiText("Haftalık"); }, get sub() { return uiText("Haftada 1 görsel"); }, Icon: CalendarX },
] as const;

export default function FrequencyScreen() {
  useUiLanguage();
  const { generationFrequency, setGenerationFrequency } = useSessionStore();

  return (
    <OnboardingScreen
      top={<ProgressDots count={4} index={1} />}
      footer={
        <PillButton
          tone="light"
          label={uiText("Devam Et")}
          onPress={() => router.push("/(onboarding)/notifications")}
        />
      }
    >
      <CanvasHeading
        title={uiText("Ne sıklıkla\ngörsel üretelim?")}
        body={uiText("Bu ayarı profil bölümünden dilediğiniz zaman değiştirebilirsiniz.")}
      />
      <Paper>
        <View style={s.list} accessibilityRole="radiogroup">
          {options.map((option) => {
            const selected = generationFrequency === option.value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="radio"
                accessibilityLabel={`${option.title}, ${option.sub}`}
                accessibilityState={{ selected, checked: selected }}
                onPress={() => setGenerationFrequency(option.value)}
              >
                {({ pressed }) => (
                  <View
                    style={[
                      s.row,
                      selected && s.rowSelected,
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <View style={[s.iconWrap, selected && s.iconWrapSelected]}>
                      <option.Icon
                        size={20}
                        color={selected ? frame.ink : frame.inkSoft}
                        weight={selected ? "fill" : "regular"}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={[s.rowTitle, selected && s.onDark]}>
                        {option.title}
                      </Text>
                      <Text style={[s.rowSub, selected && s.onDarkMuted]}>
                        {option.sub}
                      </Text>
                    </View>
                    <View style={[s.radio, selected && s.radioOn]}>
                      {selected ? <View style={s.radioDot} /> : null}
                    </View>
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
  list: { gap: 6 },
  row: {
    minHeight: 68,
    borderRadius: frame.radiusInner,
    borderWidth: 1,
    borderColor: frame.line,
    backgroundColor: frame.paperRaised,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  rowSelected: { backgroundColor: "#191A1C", borderColor: "#191A1C" },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: frame.insetSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  iconWrapSelected: { backgroundColor: frame.paper },
  rowTitle: { fontSize: 16, fontWeight: "600", color: frame.ink },
  rowSub: { marginTop: 2, fontSize: 13, color: frame.muted },
  onDark: { color: "white" },
  onDarkMuted: { color: frame.onCanvasMuted },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: "#BDBBB9",
    alignItems: "center",
    justifyContent: "center",
  },
  radioOn: { borderColor: "white" },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: "white" },
});
