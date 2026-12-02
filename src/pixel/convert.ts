// Photo → pixel-art conversion. The ONLY way to get a `PixelArt` value.
//
// Product rule: a user's own photo is never shown to others, stored, or posted.
// Anything that can be shared (stories, Keşfet) takes `PixelArt`, a branded
// string that only this module can mint, so a raw `file://` uri from the
// picker cannot reach a post by accident (TypeScript rejects it).
//
// With Supabase configured, photos go to the `stylize-photo` edge function
// (fal + master prompt in supabase/functions/_shared/pixelStyle.ts: the art
// style changes, the photo's angle, framing, pose and objects stay locked),
// then through the pixel-grid pass. The photo is sent as a downscaled data URI
// and never stored by DayFrame. Without Supabase (local dev), an on-device
// stand-in draws the procedural pixel character instead.
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { supabase } from "@services/supabase";
import { avatarFromPhoto } from "./avatar";
import { pixelGrid } from "./pixelGrid";
import { defaultAvatar, renderScene, type Avatar, type Scene } from "./scene";

declare const pixelBrand: unique symbol;
export type PixelArt = string & { readonly [pixelBrand]: true };

export type PhotoSource = "gallery" | "camera";

/** Pixel images the app draws itself (todo scenes) are safe by construction. */
export function sceneArt(scene: Scene, avatar: Avatar = defaultAvatar): PixelArt {
  return renderScene(scene, avatar) as PixelArt;
}

export class PermissionError extends Error {
  constructor() {
    super("camera_permission_denied");
  }
}

/**
 * Opens the gallery or the front camera. The uri is for conversion only:
 * pass it straight to `toPixelArt`, never render or store it.
 */
export async function pickPhoto(source: PhotoSource): Promise<string | null> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.85,
  };
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new PermissionError();
    const result = await ImagePicker.launchCameraAsync({
      ...options,
      cameraType: ImagePicker.CameraType.front,
    });
    return result.canceled ? null : result.assets[0].uri;
  }
  const result = await ImagePicker.launchImageLibraryAsync(options);
  return result.canceled ? null : result.assets[0].uri;
}

const MIN_PROCESSING_MS = 1800;
const MAX_UPLOAD_SIDE = 1024;

/** fal conversion runs only when the app points at a real Supabase project. */
export const falConversionEnabled = Boolean(
  process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
);

/** Downscaled JPEG data URI for upload; nothing is written to disk or kept. */
async function photoForUpload(uri: string): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  const source = await context.renderAsync();
  try {
    const long = Math.max(source.width, source.height);
    if (long > MAX_UPLOAD_SIDE) {
      const scale = MAX_UPLOAD_SIDE / long;
      context.resize({
        width: Math.round(source.width * scale),
        height: Math.round(source.height * scale),
      });
    }
    const image = await context.renderAsync();
    try {
      const { base64 } = await image.saveAsync({
        format: SaveFormat.JPEG,
        compress: 0.85,
        base64: true,
      });
      if (!base64) throw new Error("photo_read_failed");
      return `data:image/jpeg;base64,${base64}`;
    } finally {
      image.release();
    }
  } finally {
    source.release();
    context.release();
  }
}

async function ensureSession() {
  const { data } = await supabase.auth.getSession();
  if (data.session) return;
  const { error } = await supabase.auth.signInAnonymously();
  if (error) throw new Error("session_failed");
}

async function convertWithFal(uri: string): Promise<PixelArt> {
  const photo = await photoForUpload(uri);
  await ensureSession();
  const { data, error } = await supabase.functions.invoke("stylize-photo", {
    body: { photo },
  });
  if (error || typeof data?.imageUrl !== "string")
    throw new Error("stylize_failed");
  return (await pixelGrid(data.imageUrl)) as PixelArt;
}

/**
 * Converts a photo to pixel art. The result never contains the photo itself.
 * - `image`: the shareable pixel art (fal master style when enabled; otherwise
 *   the on-device stand-in scene).
 * - `avatar`: colors for the procedural task scenes, read on-device.
 */
export async function toPixelArt(
  uri: string,
  scene: Scene = "day",
): Promise<{ avatar: Avatar; image: PixelArt }> {
  const [avatar, image] = await Promise.all([
    avatarFromPhoto(uri),
    falConversionEnabled ? convertWithFal(uri) : null,
    // Keeps the reveal animation readable even when conversion is instant.
    new Promise((r) => setTimeout(r, MIN_PROCESSING_MS)),
  ]);
  return { avatar, image: image ?? sceneArt(scene, avatar) };
}
