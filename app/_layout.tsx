import { WidgetSync } from "@/src/pixel/WidgetSync";
import { useEffect, useState } from "react";
import { useSessionStore } from "@state/useSessionStore";
import { useFTUEStore } from "@state/useFTUEStore";
import { useTodoStore } from "@state/useTodoStore";
import { Stack } from "expo-router";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { I18nProvider } from "@/src/providers/I18nProvider";
import "../global.css";

const queryClient = new QueryClient();

export default function RootLayout() {
  const [restored, setRestored] = useState(false);
  useEffect(() => {
    let mounted = true;
    Promise.allSettled([
      useSessionStore.persist.rehydrate(),
      useFTUEStore.persist.rehydrate(),
      useTodoStore.persist.rehydrate(),
    ]).then(() => { if (mounted) setRestored(true); });
    return () => { mounted = false; };
  }, []);

  if (!restored) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <QueryClientProvider client={queryClient}>
          <I18nProvider>
            <WidgetSync />
            <Stack screenOptions={{ headerShown: false }}>
              <Stack.Screen name="index" />
              <Stack.Screen name="auth" />
              <Stack.Screen name="ai-assistant" options={{ presentation: "card" }} />
              <Stack.Screen name="paywall" options={{ presentation: "modal" }} />
              <Stack.Screen name="(onboarding)" />
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="todo" />
              <Stack.Screen name="visual" options={{ presentation: "modal" }} />
              <Stack.Screen name="stats" />
            </Stack>
          </I18nProvider>
        </QueryClientProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
