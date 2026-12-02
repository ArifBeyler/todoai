import { useEffect } from "react";
import { Image } from "react-native";
import * as SecureStore from "expo-secure-store";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { dropImage, friendById } from "@/src/together/pilot";
import { showSamples } from "@/src/discovery/frames";
import { useTogetherStore } from "@/src/together/useTogetherStore";
import { useFrame } from "./useFrame";

const options = {
  accessGroup: "73ANVUDATZ.com.arifbeyler.dayframe.frame",
  keychainService: "DayFrameWidget",
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};
/** A partner's frame stays on the widget for a day, then your own frame returns. */
const DROP_TTL_MS = 24 * 60 * 60 * 1000;

async function assetPng(mod: number) {
  const { uri } = Image.resolveAssetSource(mod);
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: 360 });
  const image = await ctx.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.PNG, base64: true });
  return base64;
}

let pending = Promise.resolve();
export function WidgetSync() {
  const frame = useFrame();
  const onWidget = useTogetherStore((s) => s.dropsOnWidget);
  const latest = useTogetherStore((s) => s.drops[0]);
  // Pilot drops come from the fictional partner: never on the widget with a backend.
  const drop =
    showSamples && onWidget && latest && Date.now() - Date.parse(latest.createdAt) < DROP_TTL_MS ? latest : undefined;

  useEffect(() => {
    pending = pending
      .then(async () => {
        if (drop) {
          const png = await assetPng(dropImage(drop.asset) as number);
          const name = friendById(drop.fromId)?.name ?? "Partnerin";
          if (png) {
            await SecureStore.setItemAsync(
              "latestFrame",
              JSON.stringify({ title: `${name}’den`, png }),
              options,
            );
            return;
          }
        }
        if (!frame) return SecureStore.deleteItemAsync("latestFrame", options);
        await SecureStore.setItemAsync(
          "latestFrame",
          JSON.stringify({
            title: frame.title,
            png: frame.image.split(",")[1],
          }),
          options,
        );
      })
      .catch((error) => console.warn("DayFrame widget güncellenemedi", error));
  }, [frame, drop]);
  return null;
}
