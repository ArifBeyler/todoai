import { useEffect } from "react";
import * as SecureStore from "expo-secure-store";
import { useFrame } from "./useFrame";

const options = {
  accessGroup: "73ANVUDATZ.com.arifbeyler.dayframe.frame",
  keychainService: "DayFrameWidget",
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};
let pending = Promise.resolve();
export function WidgetSync() {
  const frame = useFrame();
  useEffect(() => {
    pending = pending
      .then(async () => {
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
  }, [frame]);
  return null;
}
