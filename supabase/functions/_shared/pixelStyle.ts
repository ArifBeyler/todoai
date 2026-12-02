// DayFrame master style prompt. Applied to EVERY photo a user adds: profile
// character, stories, Keşfet posts. Think Instagram where every post is in
// one shared pixel-art look. Works for any subject: selfies, groups, pets,
// food, rooms, streets, landscapes.
//
// Rule: ONLY the art style changes. Camera angle, framing/crop, aspect ratio,
// poses, expressions, every object and its position, lighting and mood stay
// exactly as in the photo. image_urls order matters: [photo, styleReference].
// Pair with the pixel-grid pass (5px blocks at ~1400px wide, 40 levels per
// channel) so every post shares the same visible pixel size. Fewer levels
// (e.g. 14) band dark photos into purple/green patches.
export const PIXEL_STYLE_ENDPOINT = "google/nano-banana-2.1/edit";
export const PIXEL_STYLE_VERSION = "dayframe-master-v3";

export const PIXEL_STYLE_PROMPT = [
  "Convert the FIRST image into pixel art in the art style of the SECOND image.",
  "The second image is a style reference only: copy its rendering (cozy anime-style pixel art, visible chunky square pixels, soft muted palette, clean dark outlines, soft pixel dithering in the shading). Never copy its content, characters, objects or layout.",
  "Treat the first image like a photo being posted: keep it exactly as shot. Same camera angle and perspective, same framing and crop, same aspect ratio, same subject placement, same background, every object in the same place, same lighting direction, exposure, time of day and mood. Do not brighten, flatten or recolor the scene.",
  "If there are people or animals, keep each one recognizable with the same pose, head tilt, gaze, expression, hairstyle, facial hair, clothing and colors. Keep the same number of people or animals.",
  "If there are no people, do not add any. Food, rooms, streets and landscapes stay the same subject, only redrawn in this style.",
  "Do not add, remove, move or replace anything. No new props, no stickers, no text, no logos, no watermark, no borders.",
].join(" ");

export function pixelStyleInput(photoUrl: string, styleReferenceUrl: string) {
  return {
    prompt: PIXEL_STYLE_PROMPT,
    image_urls: [photoUrl, styleReferenceUrl],
    num_images: 1,
    aspect_ratio: "auto",
    output_format: "png",
    resolution: "1K",
  } as const;
}
