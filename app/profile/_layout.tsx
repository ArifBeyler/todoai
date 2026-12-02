import { Stack } from "expo-router";
import { frame } from "@/src/ui/frame";

export default function ProfileLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
        contentStyle: { backgroundColor: frame.canvas },
      }}
    />
  );
}
