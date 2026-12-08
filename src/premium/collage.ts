import { uiText, appLocale } from "@/src/i18n/uiCopy";
// Pro feature: the pixel journal collage. Lays the user's most recent REAL
// completed frames (never samples, never photos) on a paper sheet with a
// pixel-font date range and one dot per day, and encodes it as a crisp PNG.
//
// Everything is drawn on the scenes' own low-res grid and enlarged by whole
// pixels at the end, so the result stays sharp at 1080 px wide.
import { fromByteArray } from "base64-js";
import { encode } from "fast-png";
import type { TodoItemModel } from "@state/useTodoStore";
import {
  defaultAvatar,
  paintScene,
  SCENE_H,
  SCENE_W,
  sceneFor,
  type Avatar,
  type Scene,
} from "@/src/pixel/scene";

/** Fewer frames than this would not read as a journal. */
export const COLLAGE_MIN = 3;
export const COLLAGE_SIZES = [4, 6, 9] as const;
export type CollageSize = (typeof COLLAGE_SIZES)[number];

export type CollageFrame = { id: string; title: string; completedAt: string };

export type Collage = {
  /** PNG file bytes, for saving/sharing. */
  bytes: Uint8Array;
  /** Same PNG as a data URI, for on-screen preview. */
  uri: string;
  width: number;
  height: number;
  count: number;
  /** Local dates of the first and last frame, "dd.mm.yyyy". */
  from: string;
  to: string;
};

/** Completed tasks, newest first. These are the user's real frames. */
export function completedFrames(todos: readonly TodoItemModel[]): CollageFrame[] {
  return todos
    .filter((t) => t.isCompleted)
    .map((t) => ({ id: t.id, title: t.title, completedAt: t.completedAt ?? t.createdAt }))
    .sort((a, b) => b.completedAt.localeCompare(a.completedAt));
}

const SCALE = 3;
const MARGIN = 8;
const GAP = 4;
const HEADER = 13;
const FOOTER = 9;

const PAPER = 0xeeedec;
const INK = 0x15171a;
const MUTED = 0x626367;
const EMPTY = 0xdbdbda;
const ACCENT = 0xc6f36b;
const ACCENT_DEEP = 0x4e6b1c;

// 3×5 pixel font; each row is 3 bits, left to right.
const GLYPHS: Record<string, readonly number[]> = {
  "0": [7, 5, 5, 5, 7],
  "1": [2, 6, 2, 2, 7],
  "2": [7, 1, 7, 4, 7],
  "3": [7, 1, 7, 1, 7],
  "4": [5, 5, 7, 1, 1],
  "5": [7, 4, 7, 1, 7],
  "6": [7, 4, 7, 5, 7],
  "7": [7, 1, 1, 1, 1],
  "8": [7, 5, 7, 5, 7],
  "9": [7, 5, 7, 1, 7],
  ".": [0, 0, 0, 0, 2],
  "-": [0, 0, 7, 0, 0],
  " ": [0, 0, 0, 0, 0],
  "/": [1, 1, 2, 4, 4],
  F: [7, 4, 6, 4, 4],
  M: [5, 7, 7, 5, 5],
  S: [7, 4, 7, 1, 7],
  K: [5, 5, 6, 5, 5],
  A: [2, 5, 7, 5, 5],
  R: [6, 5, 6, 5, 5],
  E: [7, 4, 7, 4, 7],
};
const textWidth = (text: string) => text.length * 4 - 1;

const localDate = (iso: string) => {
  const d = new Date(iso);
  return d.toLocaleDateString(appLocale(), { day: "2-digit", month: "2-digit", year: "numeric" });
};

/** Grid shape for n frames: 2 columns up to 4, otherwise 3. */
export function collageGrid(n: number) {
  const cols = n <= 4 ? 2 : 3;
  return { cols, rows: Math.max(1, Math.ceil(n / cols)) };
}

/**
 * Builds the collage from the `size` most recent frames, laid out oldest to
 * newest. Throws if fewer than COLLAGE_MIN frames are given.
 */
export function buildCollage(
  frames: readonly CollageFrame[],
  size: number,
  avatar: Avatar = defaultAvatar,
): Collage {
  const picked = frames.slice(0, size).reverse();
  const n = picked.length;
  if (n < COLLAGE_MIN) throw new Error("not_enough_frames");

  const { cols, rows } = collageGrid(n);
  const W = MARGIN * 2 + cols * SCENE_W + (cols - 1) * GAP;
  const H = MARGIN + HEADER + rows * SCENE_H + (rows - 1) * GAP + FOOTER + MARGIN;
  const px = new Uint32Array(W * H).fill(PAPER);

  const rect = (x: number, y: number, w: number, h: number, color: number) => {
    for (let row = Math.max(0, y); row < Math.min(H, y + h); row++)
      px.fill(color, row * W + Math.max(0, x), row * W + Math.min(W, x + w));
  };
  const text = (str: string, x: number, y: number, color: number) => {
    for (const ch of str) {
      const glyph = GLYPHS[ch] ?? GLYPHS[" "];
      glyph.forEach((bits, gy) => {
        for (let gx = 0; gx < 3; gx++) if (bits & (4 >> gx)) rect(x + gx, y + gy, 1, 1, color);
      });
      x += 4;
    }
  };

  // Header: lime mark, date range, frame count.
  const from = localDate(picked[0].completedAt);
  const to = localDate(picked[n - 1].completedAt);
  const ty = MARGIN + 2;
  rect(MARGIN, ty, 5, 5, ACCENT);
  rect(MARGIN + 1, ty + 1, 3, 3, ACCENT_DEEP);
  text(from === to ? from : `${from} - ${to}`, MARGIN + 8, ty, INK);
  const count = uiText("{{v1}} KARE", [n]);
  text(count, W - MARGIN - textWidth(count), ty, MUTED);

  // Frames.
  const scenes = new Map<Scene, Uint32Array>();
  const top = MARGIN + HEADER;
  for (let i = 0; i < cols * rows; i++) {
    const x0 = MARGIN + (i % cols) * (SCENE_W + GAP);
    const y0 = top + Math.floor(i / cols) * (SCENE_H + GAP);
    const frame = picked[i];
    if (!frame) {
      rect(x0, y0, SCENE_W, SCENE_H, EMPTY);
      continue;
    }
    const scene = sceneFor(frame.title);
    let art = scenes.get(scene);
    if (!art) {
      art = paintScene(scene, avatar);
      scenes.set(scene, art);
    }
    for (let y = 0; y < SCENE_H; y++)
      px.set(art.subarray(y * SCENE_W, (y + 1) * SCENE_W), (y0 + y) * W + x0);
  }

  // Footer: one dot per frame, like the completion dots on Bugün.
  const dy = H - MARGIN - FOOTER + 4;
  for (let i = 0; i < n; i++) rect(MARGIN + i * 5, dy, 3, 3, i === n - 1 ? ACCENT_DEEP : MUTED);

  // Enlarge whole pixels and encode.
  const width = W * SCALE;
  const height = H * SCALE;
  const data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    const srcRow = Math.floor(y / SCALE) * W;
    for (let x = 0; x < width; x++) {
      const v = px[srcRow + Math.floor(x / SCALE)];
      const i = (y * width + x) * 3;
      data[i] = (v >> 16) & 255;
      data[i + 1] = (v >> 8) & 255;
      data[i + 2] = v & 255;
    }
  }
  const bytes = encode({ width, height, data, channels: 3, depth: 8 });
  return {
    bytes,
    uri: `data:image/png;base64,${fromByteArray(bytes)}`,
    width,
    height,
    count: n,
    from,
    to,
  };
}
