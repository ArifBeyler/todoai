// Photo → pixel-art conversion. The ONLY way to get a `PixelArt` value.
//
// Pixel stories use `PixelArt`, a branded string that cannot be a picker URI.
// An explicit Keşfet photo post uses a separate, re-encoded JPEG.
//
// With Supabase configured, photos go to the `stylize-photo` edge function
// (fal + master prompt in supabase/functions/_shared/pixelStyle.ts: the art
// style changes, the photo's angle, framing, pose and objects stay locked),
// then through the pixel-grid pass. The photo is sent as a downscaled data URI
// and never stored by DayFrame. Without Supabase (local dev), an on-device
// stand-in draws the procedural pixel character instead.
import type { ProfileStyle } from "@/src/constants/styles";
import { fromByteArray, toByteArray } from "base64-js";
import { decode, encode } from "fast-png";
import * as ImagePicker from "expo-image-picker";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { FunctionsHttpError } from "@supabase/supabase-js";
import { visualGenerationEnabled, ensureSession, supabase } from "@services/supabase";
import { avatarFromPhoto } from "./avatar";
import { pixelGrid } from "./pixelGrid";
import { defaultAvatar, renderScene, type Avatar, type Scene } from "./scene";

declare const pixelBrand: unique symbol;
export type PixelArt = string & { readonly [pixelBrand]: true };
declare const explorePhotoBrand: unique symbol;
export type ExplorePhoto = string & { readonly [explorePhotoBrand]: true };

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
 * Opens the gallery or camera. The picker URI is temporary.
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

/** Downscaled JPEG data URI for upload; nothing is written to disk or kept. */
async function encodeJpeg(uri: string, maxSide: number, compress: number): Promise<string> {
  const context = ImageManipulator.manipulate(uri);
  const source = await context.renderAsync();
  try {
    const long = Math.max(source.width, source.height);
    if (long > maxSide) {
      const scale = maxSide / long;
      context.resize({
        width: Math.round(source.width * scale),
        height: Math.round(source.height * scale),
      });
    }
    const image = await context.renderAsync();
    try {
      const { base64 } = await image.saveAsync({
        format: SaveFormat.JPEG,
        compress,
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

/** Re-encode without picker metadata and bound the local post's storage size. */
export async function prepareExplorePhoto(uri: string): Promise<ExplorePhoto> {
  for (const size of [640, 480, 320, 240]) {
    const image = await encodeJpeg(uri, size, 0.72);
    if (image.length <= 32_000) return image as ExplorePhoto;
  }
  throw new Error("explore_photo_too_large");
}

const PNG_PREFIX = "data:image/png;base64,";
/** Same bounds as post_map_story() (20261220_map_stories.sql), with headroom. */
const MAP_STORY_MAX_SIDE = 512;
const MAP_STORY_MAX_CHARS = 150_000;

function nearestPng(
  rgb: ArrayLike<number>,
  w: number,
  h: number,
  channels: number,
  maxSide: number,
) {
  const scale = Math.min(1, maxSide / Math.max(w, h));
  const width = Math.max(1, Math.round(w * scale));
  const height = Math.max(1, Math.round(h * scale));
  const out = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const sx = Math.min(w - 1, Math.floor((x + 0.5) / scale));
      const sy = Math.min(h - 1, Math.floor((y + 0.5) / scale));
      const i = (sy * w + sx) * channels;
      const o = (y * width + x) * 3;
      out[o] = rgb[i];
      out[o + 1] = rgb[i + 1];
      out[o + 2] = rgb[i + 2];
    }
  return PNG_PREFIX + fromByteArray(encode({ width, height, data: out, channels: 3, depth: 8 }));
}

/**
 * Bounds a pixel frame for the map story: a small RGB PNG (≤ 512 px a side,
 * ≤ 150 000 chars), downscaled nearest-neighbour so the pixel look stays.
 * Takes only `PixelArt`, so a picker photo can never reach the server.
 */
export async function prepareMapStoryArt(image: PixelArt): Promise<PixelArt> {
  if (!image.startsWith(PNG_PREFIX)) throw new Error("map_story_format");
  const decoded = decode(toByteArray(image.slice(PNG_PREFIX.length)));
  const { width, height, channels, depth, palette } = decoded;
  if (depth !== 8 || palette || (channels !== 3 && channels !== 4))
    throw new Error("map_story_format");
  if (width <= MAP_STORY_MAX_SIDE && height <= MAP_STORY_MAX_SIDE && image.length <= MAP_STORY_MAX_CHARS)
    return image;
  for (const side of [320, 256, 192, 128]) {
    const out = nearestPng(decoded.data, width, height, channels, side);
    if (out.length <= MAP_STORY_MAX_CHARS) return out as PixelArt;
  }
  throw new Error("map_story_too_large");
}

type StyleOptions ={ profileStyle?: ProfileStyle; photoStyle?: never } | { photoStyle?: ProfileStyle; profileStyle?: never };

async function convertWithFal(uri: string, options: StyleOptions): Promise<PixelArt> {
  const photo = await encodeJpeg(uri, MAX_UPLOAD_SIDE, 0.85);
  await ensureSession();
  const { data, error } = await supabase.functions.invoke("stylize-photo", {
    body: { photo, ...options },
  });
  if (error instanceof FunctionsHttpError) {
    if (error.context.status === 429) throw new Error("daily_limit_reached");
    if ([404, 503].includes(error.context.status)) throw new Error("stylize_unavailable");
  }
  if (error || typeof data?.imageUrl !== "string")
    throw new Error("stylize_failed");
  if (options.profileStyle || options.photoStyle) {
    if (data.profileStyle !== options.profileStyle || data.photoStyle !== options.photoStyle) throw new Error("profile_style_unavailable");
    const response = await fetch(data.imageUrl);
    if (!response.ok) throw new Error("result_download_failed");
    return `data:image/png;base64,${fromByteArray(new Uint8Array(await response.arrayBuffer()))}` as PixelArt;
  }
  return (await pixelGrid(data.imageUrl)) as PixelArt;
}

/** Produces the approved profile portrait using its selected studio style. */
export async function generateProfilePortrait(uri: string, profileStyle: ProfileStyle) {
  if (!visualGenerationEnabled) throw new Error("stylize_unavailable");
  const avatar = await avatarFromPhoto(uri);
  const image = await convertWithFal(uri, { profileStyle });
  return { avatar, image };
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
  options: StyleOptions = {},
): Promise<{ avatar: Avatar; image: PixelArt }> {
  const [avatar, image] = await Promise.all([
    avatarFromPhoto(uri),
    visualGenerationEnabled ? convertWithFal(uri, options) : null,
    // Keeps the reveal animation readable even when conversion is instant.
    new Promise((r) => setTimeout(r, MIN_PROCESSING_MS)),
  ]);
  return { avatar, image: image ?? sceneArt(scene, avatar) };
}
