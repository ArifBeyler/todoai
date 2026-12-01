import { Redirect } from "expo-router";

// Guest setup and the name field share one screen for first-time visitors.
export default function AuthScreen() {
  return <Redirect href="/(onboarding)/name" />;
}
