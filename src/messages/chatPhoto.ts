import { useSessionStore } from "@state/useSessionStore";
import { useAccount } from "@/src/social/account";
// Photos in chat (docs/BIRLIKTE-PLANI.md, decision 1):
// - Partner chat: your real photo may be sent as-is. It is the one place a real
//   photo is kept: a downscaled JPEG in the app's own documents folder.
// - Any other chat: only the pixel version (toPixelArt) is sent; the original
//   uri is used for conversion and dropped, like everywhere else in the app.
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Platform } from "react-native";
import { PermissionError, toPixelArt } from "@/src/pixel/convert";
import type { ChatPhoto } from "./conversations";

export type Picked = { uri: string; aspect: number };

export async function pickChatPhoto(source: "camera" | "gallery"): Promise<Picked | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ["images"], quality: 0.9 };
  let result: ImagePicker.ImagePickerResult;
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new PermissionError();
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  if (result.canceled) return null;
  const a = result.assets[0];
  return { uri: a.uri, aspect: a.width && a.height ? a.width / a.height : 1 };
}

const REAL_MAX_WIDTH = 1080;

/** Your real photo, for the partner chat only. */
export async function keepPartnerPhoto(picked: Picked): Promise<ChatPhoto> {
  const ctx = ImageManipulator.manipulate(picked.uri);
  ctx.resize({ width: Platform.OS === "web" ? 720 : REAL_MAX_WIDTH });
  const image = await ctx.renderAsync();
  if (Platform.OS === "web") {
    const { base64 } = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.7, base64: true });
    return { uri: `data:image/jpeg;base64,${base64}`, kind: "real", aspect: picked.aspect };
  }
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82 });
  const { Directory, File, Paths } = await import("expo-file-system");
  const dir = new Directory(Paths.document, PHOTO_DIR);
  if (!dir.exists) dir.create({ intermediates: true });
  const name = `${Date.now().toString(36)}.jpg`;
  new File(saved.uri).copy(new File(dir, name));
  // Stored relative: the app container path changes between installs on iOS.
  return { uri: `${DOC_PREFIX}${PHOTO_DIR}/${name}`, kind: "real", aspect: picked.aspect };
}

const PHOTO_DIR = "partner-photos";
const DOC_PREFIX = "doc:";

/** Image source for a chat photo (resolves photos kept in the documents folder). */
export function chatPhotoUri(photo: ChatPhoto): string {
  if (!photo.uri.startsWith(DOC_PREFIX)) return photo.uri;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { Paths } = require("expo-file-system") as typeof import("expo-file-system");
  const base = Paths.document.uri.endsWith("/") ? Paths.document.uri : `${Paths.document.uri}/`;
  return base + photo.uri.slice(DOC_PREFIX.length);
}

/** The pixel version anyone may receive. */
export async function pixelChatPhoto(picked: Picked): Promise<ChatPhoto> {
  const { image } = await toPixelArt(picked.uri, "day", { photoStyle: useSessionStore.getState().photoStyles[useAccount.getState().userId ?? "local"] });
  return { uri: image, kind: "pixel", aspect: 1 };
}
