import { Stack } from "expo-router";
import { frame } from "@/src/ui/frame";

export default function InviteLayout() {
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: frame.canvas } }} />;
}
