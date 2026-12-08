import { Redirect } from "expo-router";
import { resumeSetup } from "@/src/onboarding/flow";

export default function LegacySetupScreen() {
  return <Redirect href={resumeSetup()} />;
}
