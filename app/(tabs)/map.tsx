import { Redirect, useLocalSearchParams } from "expo-router";

/** Preserve incoming map links after moving the map into Keşfet. */
export default function MapScreen() {
  const { focus } = useLocalSearchParams<{ focus?: string }>();
  return <Redirect href={{ pathname: "/(tabs)/explore", params: { view: "map", ...(focus && { focus }) } }} />;
}
