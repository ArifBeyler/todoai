import { encode } from "fast-png";
import { fromByteArray } from "base64-js";

export type Avatar = {
  hair: number;
  skin: number;
  shirt: number;
  face?: number[];
};
export const defaultAvatar: Avatar = {
  hair: 0x533941,
  skin: 0xdca483,
  shirt: 0x596ba7,
};
export type Scene = "bed" | "walk" | "feed" | "shop" | "read" | "day";
export const examples = [
  "Yatağımı topla",
  "Köpeğimi gezdir",
  "Kediye mama ver",
  "Köpeğe mama al",
];

export function sceneFor(title: string): Scene {
  const t = title
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i");
  if (/yatag|yatak|bed\b/.test(t)) return "bed";
  if (/mama|pet food|kedi|cat\b|feed/.test(t))
    return /\bal\b|satın|\bbuy\b|magaza/.test(t) ? "shop" : "feed";
  if (/kopek|kopeg|yuru|gezdir|dog\b|walk/.test(t)) return "walk";
  if (/kitap|oku|read|book/.test(t)) return "read";
  return "day";
}

const W = 112,
  H = 80;
function mix(a: number, b: number, ratio: number) {
  const ch = (shift: number) =>
    Math.round(
      ((a >> shift) & 255) * (1 - ratio) + ((b >> shift) & 255) * ratio,
    );
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/** Size of the low-resolution scene grid (one cell = one art pixel). */
export const SCENE_W = W;
export const SCENE_H = H;

/** Paint a scene on its W×H grid; each cell is a 0xRRGGBB color. */
export function paintScene(
  scene: Scene,
  avatar: Avatar = defaultAvatar,
  companion?: Avatar,
): Uint32Array {
  const pixels = new Uint32Array(W * H);
  function rect(x: number, y: number, w: number, h: number, color: number) {
    const left = Math.max(0, x),
      right = Math.min(W, x + w);
    if (left >= right) return;
    for (let row = Math.max(0, y); row < Math.min(H, y + h); row++)
      pixels.fill(color, row * W + left, row * W + right);
  }
  function oval(x: number, y: number, rx: number, ry: number, color: number) {
    for (let i = -ry; i <= ry; i++) {
      const dx = Math.round(
        rx * Math.sqrt(Math.max(0, 1 - (i * i) / (ry * ry))),
      );
      rect(x - dx, y + i, dx * 2 + 1, 1, color);
    }
  }
  function line(x: number, y: number, ex: number, ey: number, color: number) {
    const n = Math.max(Math.abs(ex - x), Math.abs(ey - y), 1);
    for (let i = 0; i <= n; i++)
      rect(
        Math.round(x + ((ex - x) * i) / n),
        Math.round(y + ((ey - y) * i) / n),
        1,
        1,
        color,
      );
  }
  const wood = 0x946951,
    dark = 0x404652,
    leaf = 0x56896a;
  function plant(x: number, y: number) {
    rect(x - 3, y - 5, 7, 5, 0xc77757);
    rect(x - 4, y - 6, 9, 2, 0xe1a17b);
    rect(x, y - 15, 1, 9, leaf);
    oval(x - 2, y - 12, 3, 2, leaf);
    oval(x + 2, y - 15, 2, 3, 0x699876);
  }
  function tree(x: number, y: number) {
    rect(x - 2, y, 5, 18, wood);
    rect(x + 1, y, 2, 18, 0xac8160);
    oval(x, y - 3, 12, 11, 0x588b74);
    oval(x - 4, y - 9, 10, 9, 0x78a886);
    oval(x + 4, y - 8, 9, 7, 0x85b68d);
    rect(x - 7, y - 13, 4, 2, 0xa0c59b);
    rect(x + 3, y - 7, 4, 2, 0x9dc49a);
  }
  function person(x: number, y: number, working: boolean, look = avatar) {
    const { hair, skin, shirt, face } = look;
    oval(x, y + 1, 9, 2, 0x8b927b);
    rect(x - 5, y - 11, 4, 10, 0x4e5773);
    rect(x + 2, y - 11, 4, 10, 0x606d8a);
    rect(x - 6, y - 1, 6, 2, dark);
    rect(x + 2, y - 1, 6, 2, dark);
    rect(x - 6, y - 21, 12, 12, shirt);
    rect(x - 6, y - 19, 2, 10, mix(shirt, 0x1d2948, 0.22));
    rect(x - 7, y - 19, 3, 7, shirt);
    rect(x - 7, y - 12, 3, 4, skin);
    rect(x + 5, y - 18, 3, 6, shirt);
    rect(x + 6, y - 14, working ? 8 : 3, 3, skin);
    rect(x - 3, y - 23, 5, 4, skin);
    rect(x - 5, y - 31, 11, 10, skin);
    if (face?.length === 64)
      for (let row = 0; row < 8; row++)
        for (let col = 0; col < 8; col++)
          rect(x - 4 + col, y - 30 + row, 1, 1, face[row * 8 + col]);
    rect(x - 5, y - 33, 10, 3, hair);
    rect(x - 6, y - 31, 3, 6, hair);
    rect(x - 4, y - 31, 6, 2, hair);
    rect(x + 4, y - 31, 2, 3, hair);
    rect(x - 2, y - 27, 1, 1, dark);
    rect(x + 3, y - 27, 1, 1, dark);
    rect(x, y - 24, 2, 1, mix(skin, 0x8e494e, 0.42));
  }
  const indoors = scene === "bed" || scene === "read" || scene === "shop";
  if (indoors) {
    rect(0, 0, W, H, 0xf4dbc5);
    for (let x = 2; x < W; x += 9) rect(x, 0, 1, 48, 0xedd1bd);
    rect(0, 46, W, 3, 0xb78c75);
    rect(0, 49, W, 31, 0xe6c8a6);
    for (let i = 0; i < 4; i++) {
      rect(0, 53 + i * 9, W, 1, 0xd5b391);
      for (let x = (i % 2) * 14; x < W; x += 29)
        rect(x, 54 + i * 9, 1, 8, 0xd5b391);
    }
    rect(13, 9, 27, 26, wood);
    rect(15, 11, 23, 22, 0xb5dce1);
    oval(32, 17, 3, 3, 0xffe4a7);
    rect(25, 11, 2, 23, 0xffefda);
    rect(15, 23, 23, 2, 0xffefda);
    rect(11, 34, 31, 2, 0xb68668);
    rect(71, 14, 17, 13, wood);
    rect(73, 16, 13, 9, 0xfaf0d5);
    oval(79, 21, 4, 2, 0x98a67d);
    oval(59, 65, 38, 8, 0xc8938e);
    oval(59, 65, 31, 5, 0xdfb0a0);
    if (scene === "bed") {
      rect(57, 40, 4, 23, wood);
      rect(60, 44, 39, 9, 0xf7f0db);
      rect(61, 44, 13, 4, 0xffffed);
      rect(74, 45, 27, 12, 0x86a2ba);
      for (let x = 75; x < 100; x += 5) rect(x, 46, 2, 10, 0xadc1ce);
      rect(57, 57, 46, 3, wood);
      rect(60, 60, 3, 5, wood);
      rect(98, 59, 3, 6, wood);
      plant(12, 58);
    } else if (scene === "shop") {
      rect(66, 34, 36, 3, wood);
      rect(66, 49, 36, 3, wood);
      for (let i = 0; i < 4; i++) {
        rect(68 + i * 8, 25, 6, 9, i % 2 ? 0x7694a1 : 0xd79166);
        rect(69 + i * 8, 28, 4, 2, 0xffefcb);
      }
      rect(57, 48, 9, 12, 0xe8bc6c);
      rect(59, 51, 5, 4, 0xae674f);
      plant(12, 57);
    } else {
      rect(58, 49, 26, 3, wood);
      rect(60, 52, 2, 10, wood);
      rect(78, 52, 2, 10, wood);
      rect(57, 46, 10, 3, 0xffffe3);
      plant(93, 57);
    }
    person(44, 65, true);
    if (companion) person(72, 66, true, companion);
  } else {
    rect(0, 0, W, H, 0xc4e3e9);
    oval(87, 14, 7, 7, 0xffe7aa);
    for (const [x, y] of [
      [11, 13],
      [53, 9],
      [72, 22],
    ]) {
      oval(x, y, 8, 2, 0xf7f5e9);
      oval(x + 2, y - 2, 4, 2, 0xf7f5e9);
    }
    oval(23, 47, 45, 18, 0x9abbb0);
    oval(91, 45, 51, 16, 0xabc6aa);
    rect(0, 47, W, 33, 0xb4cd91);
    tree(13, 30);
    tree(98, 33);
    oval(54, 68, 73, 9, 0xdec8a3);
    oval(55, 66, 65, 6, 0xe9d7b3);
    for (let i = 0; i < 35; i++) {
      const x = (i * 43 + 4) % W,
        y = 50 + ((i * 17) % 29);
      if (y > 58 && y < 74) continue;
      rect(x, y, 2, 1, 0x83ac76);
      if (i % 3 === 0) rect(x, y - 1, 1, 1, 0xffecd4);
    }
    person(46, 67, scene !== "day");
    if (companion) {
      person(69, 66, scene !== "day", companion);
    } else if (scene === "walk" || scene === "feed") {
      const cat = scene === "feed",
        fur = cat ? 0xb7845b : 0x9a7155;
      oval(73, 67, 10, 2, 0xb2ac8a);
      rect(66, 57, 12, 7, fur);
      rect(74, 53, 7, 7, fur);
      rect(75, 51, 2, 3, fur);
      rect(79, 51, 2, 3, fur);
      rect(67, 63, 2, 4, dark);
      rect(75, 63, 2, 4, dark);
      rect(79, 55, 1, 1, dark);
      rect(80, 57, 3, 2, 0x644b45);
      line(66, 59, 62, cat ? 52 : 55, fur);
      if (cat) {
        rect(80, 64, 8, 3, 0x9a6a62);
        rect(79, 63, 10, 2, 0xdc9273);
      } else {
        line(58, 54, 75, 59, 0x655b60);
        rect(74, 58, 5, 2, 0xc77b71);
      }
    } else {
      rect(60, 49, 12, 15, 0xf9f1d8);
      line(62, 54, 65, 57, leaf);
      line(65, 57, 70, 51, leaf);
    }
  }
  return pixels;
}

// Paint on a low-resolution grid, then enlarge whole pixels before PNG encoding.
export function renderScene(
  scene: Scene,
  avatar: Avatar = defaultAvatar,
  companion?: Avatar,
): string {
  return encodeRegion(paintScene(scene, avatar, companion), 0, 0, W, H);
}

/** Head and shoulders of the day-scene character centred at (46, 67). */
export function renderPortrait(avatar: Avatar): string {
  return encodeRegion(paintScene("day", avatar), 34, 30, 24, 24);
}

function encodeRegion(pixels: Uint32Array, left: number, top: number, cols: number, rows: number): string {
  const scale = 3,
    width = cols * scale,
    height = rows * scale,
    data = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = pixels[(top + Math.floor(y / scale)) * W + left + Math.floor(x / scale)],
        i = (y * width + x) * 3;
      data[i] = v >> 16;
      data[i + 1] = v >> 8;
      data[i + 2] = v;
    }
  return (
    "data:image/png;base64," +
    fromByteArray(encode({ width, height, data, channels: 3, depth: 8 }))
  );
}
