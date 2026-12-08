import { Stack } from "expo-router";
import { useReducedMotion } from "react-native-reanimated";

// First-run stack: a soft horizontal slide between steps, a plain fade when the
// system asks for reduced motion. Screens paint their own background.
export default function OnboardingLayout() {
  const reduce = useReducedMotion();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        gestureEnabled: true,
        animation: reduce ? "fade" : "slide_from_right",
        animationDuration: reduce ? 150 : 320,
      }}
    />
  );
}
