import { router } from "expo-router";
import { useState } from "react";
import { TextInput } from "react-native";
import { useSessionStore } from "@state/useSessionStore";
import { useFTUEStore } from "@state/useFTUEStore";
import { Caption, frame, Paper, PillButton } from "@/src/ui/frame";
import {
  CanvasHeading,
  fieldStyle,
  OnboardingScreen,
  ProgressDots,
} from "@/src/components/OnboardingFrame";

export default function NameScreen() {
  const { profileName, setProfileName, setAuthenticated } = useSessionStore();
  const [name, setName] = useState(profileName);
  const completeAccountGate = useFTUEStore((state) => state.completeAccountGate);

  const handleContinue = () => {
    if (!name.trim()) return;
    setProfileName(name.trim());
    if (!useFTUEStore.getState().accountGateCompleted) {
      completeAccountGate(true);
    }
    setAuthenticated(true);
    router.push("/(onboarding)/character");
  };

  return (
    <OnboardingScreen
      keyboard
      top={<ProgressDots count={3} index={0} />}
      footer={
        <PillButton
          tone="light"
          label="Devam Et"
          onPress={handleContinue}
          disabled={!name.trim()}
        />
      }
    >
      <CanvasHeading
        title="Sana ne diyelim?"
        body="Misafir olarak başlıyorsun. Bir takma ad seçebilirsin."
      />
      <Paper>
        <Caption>Takma ad</Caption>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Takma adın"
          returnKeyType="done"
          onSubmitEditing={handleContinue}
          placeholderTextColor={frame.faint}
          autoFocus
          style={fieldStyle}
          accessibilityLabel="Takma adın"
        />
      </Paper>
    </OnboardingScreen>
  );
}
