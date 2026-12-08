// Which APNs gateway this build's tokens belong to. The app and its widget are
// signed with the same profile, so both use this answer. `__DEV__` is not
// enough: a Release build installed from Xcode still uses the sandbox.
import * as Application from "expo-application";
import { Platform } from "react-native";

export async function apnsEnvironment(): Promise<"sandbox" | "production" | null> {
  if (Platform.OS !== "ios") return null;
  let env = await Application.getIosPushNotificationServiceEnvironmentAsync();
  // Store builds may omit embedded.mobileprovision; APNs issues production tokens there.
  if (!env && await Application.getIosApplicationReleaseTypeAsync() === Application.ApplicationReleaseType.APP_STORE)
    env = "production";
  return env === "development" ? "sandbox" : env === "production" ? "production" : null;
}
