import "@/src/premium/nativeStore";
import { RemoteAlerts } from "@/src/notifications/RemoteAlerts";
import { useSettingsStore } from "@/src/state/useSettingsStore";
import { WidgetSync } from "@/src/pixel/WidgetSync";
import { TogetherPilot } from "@/src/together/TogetherPilot";
import { useEffect, useState } from "react";
import { useSessionStore } from "@state/useSessionStore";
import { useFTUEStore } from "@state/useFTUEStore";
import { useTodoStore } from "@state/useTodoStore";
import { Stack } from "expo-router";
import { frame } from "@/src/ui/frame";
import { DotSplash } from "@/src/pixel/DotSplash";
import { ProfileSync } from "@/src/services/profileSync";
import { SocialSync } from "@/src/social/SocialSync";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useReducedMotion } from "react-native-reanimated";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { I18nProvider } from "@/src/providers/I18nProvider";
import "../global.css";

const queryClient = new QueryClient();

export default function RootLayout() {
  const reduceMotion = useReducedMotion();
  const [restored, setRestored] = useState(false);
  // The dot splash plays once per cold launch, over the app as it loads.
  const [splash, setSplash] = useState(true);
  useEffect(() => {
    let mounted = true;
    Promise.allSettled([
      useSessionStore.persist.rehydrate(),
      useFTUEStore.persist.rehydrate(),
      useTodoStore.persist.rehydrate(),
      useSettingsStore.persist.rehydrate(),
    ]).then(() => { if (mounted) setRestored(true); });
    return () => { mounted = false; };
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: frame.canvas }}>
      {restored ? (
        <SafeAreaProvider>
          <QueryClientProvider client={queryClient}>
            <I18nProvider>
              <WidgetSync />
              <ProfileSync />
              <SocialSync />
              <TogetherPilot />
              <RemoteAlerts />
              <Stack
                screenOptions={{
                  headerShown: false,
                  // Native iOS push with parallax; swipe back from anywhere on the screen.
                  // Reduce Motion swaps the slide for a short native cross-fade.
                  animation: reduceMotion ? "fade" : "default",
                  ...(reduceMotion && { animationDuration: 200 }),
                  gestureEnabled: true,
                  fullScreenGestureEnabled: true,
                  // Canvas behind every screen so transitions never flash white.
                  contentStyle: { backgroundColor: frame.canvas },
                }}
              >
                <Stack.Screen name="index" options={{ animation: "fade" }} />
                <Stack.Screen name="auth" options={{ animation: "fade" }} />
                <Stack.Screen
                  name="ai-assistant"
                  options={{
                    animation: reduceMotion ? "fade" : "slide_from_bottom",
                    fullScreenGestureEnabled: false,
                  }}
                />
                <Stack.Screen name="paywall" options={{ presentation: "fullScreenModal" }} />
                <Stack.Screen name="(onboarding)" options={{ animation: "fade" }} />
                <Stack.Screen name="(tabs)" options={{ animation: "fade" }} />
                <Stack.Screen name="todo" />
                <Stack.Screen name="visual" options={{ presentation: "modal" }} />
                <Stack.Screen name="stats" />
                <Stack.Screen name="profile" />
                <Stack.Screen name="settings" />
                <Stack.Screen name="notifications" />
                <Stack.Screen name="messages" options={{ animation: "none" }} />
                <Stack.Screen name="invite" />
                <Stack.Screen name="account" />
                <Stack.Screen
                  name="auth-callback"
                  options={{ animation: "fade", gestureEnabled: false }}
                />
                <Stack.Screen name="story" options={{ presentation: "modal" }} />
              </Stack>
            </I18nProvider>
          </QueryClientProvider>
        </SafeAreaProvider>
      ) : null}
      {/* Same spot in both states, so it never restarts when stores restore. */}
      {splash ? <DotSplash onDone={() => setSplash(false)} /> : null}
    </GestureHandlerRootView>
  );
}
