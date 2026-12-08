import AsyncStorage from "@react-native-async-storage/async-storage";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useAccount } from "@/src/social/account";
import { backendEnabled } from "@/src/services/supabase";

// Personal UI only. Keep this out of profile sync, public avatars and generation inputs.
export function useLocalPhoto() {
  const account = useAccount((s) => s.userId);
  const owner = account ?? (backendEnabled ? null : "local");
  const client = useQueryClient();
  const key = ["private-profile-photo", owner] as const;
  const storageKey = "crushdot:local-photo:" + owner;
  const query = useQuery({
    queryKey: key,
    enabled: !!owner,
    staleTime: Infinity,
    queryFn: () => AsyncStorage.getItem(storageKey),
  });
  async function save(uri: string | null) {
    if (!owner || useAccount.getState().userId !== account) return;
    await client.cancelQueries({ queryKey: key });
    if (uri) await AsyncStorage.setItem(storageKey, uri);
    else await AsyncStorage.removeItem(storageKey);
    client.setQueryData(key, uri);
  }
  async function pick() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 1,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    const context = ImageManipulator.manipulate(asset.uri);
    const side = Math.min(asset.width, asset.height);
    if (side > 0)
      context.crop({
        originX: Math.floor((asset.width - side) / 2),
        originY: Math.floor((asset.height - side) / 2),
        width: side,
        height: side,
      });
    context.resize({ width: 448, height: 448 });
    const image = await context.renderAsync();
    const jpeg = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.82,
      base64: true,
    });
    if (!jpeg.base64) throw new Error("photo_encoding_failed");
    await save("data:image/jpeg;base64," + jpeg.base64);
  }
  return { uri: owner ? query.data : null, pick, remove: () => save(null) };
}
