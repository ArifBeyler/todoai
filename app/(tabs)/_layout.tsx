import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { Redirect, Tabs } from "expo-router";
import { CustomTabBar } from "@/src/components/CustomTabBar";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { backendEnabled } from "@/src/services/supabase";
import { useSessionStore } from "@state/useSessionStore";
import { frame } from "@/src/ui/frame";
import { Easing } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

// Slightly longer than the 150ms linear default, with an ease-out so the
// incoming tab settles softly instead of blinking in.
const TAB_FADE = {
  animation: "timing",
  config: { duration: 200, easing: Easing.out(Easing.cubic) },
} as const;
const REDUCED_FADE = {
  animation: "timing",
  config: { duration: 120, easing: Easing.linear },
} as const;

export default function TabsLayout() {
  useUiLanguage();
  const reduceMotion = useReducedMotion();
  const ready = useAccount(s => s.ready);
  const real = useIsRealAccount();
  const onboarded = useSessionStore(s => s.onboardingCompleted);
  if (backendEnabled && !ready) return null;
  if (backendEnabled && !real) return <Redirect href="/auth" />;
  if (!onboarded) return <Redirect href="/" />;
  return (
    <Tabs
      initialRouteName="home"
      tabBar={(props) => <CustomTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        // Cross-fade between tabs; the canvas colour behind avoids white flashes.
        // Native-driven opacity only, so tabs (and the Keşfet map) stay mounted.
        // Reduce Motion keeps a brief fade, the system's own calm substitute.
        animation: "fade",
        transitionSpec: reduceMotion ? REDUCED_FADE : TAB_FADE,
        sceneStyle: { backgroundColor: frame.canvas },
      }}
    >
      <Tabs.Screen name="home" options={{ title: uiText("Bugün") }} />
      <Tabs.Screen name="tasks" options={{ title: uiText("Görevler") }} />
      <Tabs.Screen name="messages" options={{ title: uiText("Mesajlar") }} />
      <Tabs.Screen name="explore" options={{ title: uiText("Keşfet") }} />
      <Tabs.Screen name="profile" options={{ title: uiText("Profil") }} />
      <Tabs.Screen name="map" options={{ href: null }} />
    </Tabs>
  );
}
