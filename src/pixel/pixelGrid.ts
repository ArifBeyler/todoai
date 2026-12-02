// Pixel-grid pass applied to every fal result so all posts share one visible
// pixel size: average BLOCK×BLOCK cells, quantize each channel to LEVELS steps,
// repaint the cell. Tuned on ~1400px-wide images (see _shared/pixelStyle.ts);
// fewer levels band dark photos into purple/green patches.
import { decode, encode } from "fast-png";
import { fromByteArray } from "base64-js";

const BLOCK = 5;
const LEVELS = 40;

export async function pixelGrid(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("result_download_failed");
  const { width: W, height: H, channels: C, data } = decode(
    new Uint8Array(await res.arrayBuffer()),
  );
  const out = new Uint8Array(W * H * 3);
  const step = 255 / (LEVELS - 1);
  const q = (v: number) => Math.round(Math.round(v / step) * step);

  for (let by = 0; by < H; by += BLOCK) {
    const yEnd = Math.min(H, by + BLOCK);
    for (let bx = 0; bx < W; bx += BLOCK) {
      const xEnd = Math.min(W, bx + BLOCK);
      let r = 0,
        g = 0,
        b = 0,
        n = 0;
      for (let y = by; y < yEnd; y++)
        for (let x = bx; x < xEnd; x++) {
          const i = (y * W + x) * C;
          r += data[i];
          g += data[i + 1];
          b += data[i + 2];
          n++;
        }
      const cr = q(r / n),
        cg = q(g / n),
        cb = q(b / n);
      for (let y = by; y < yEnd; y++)
        for (let x = bx; x < xEnd; x++) {
          const o = (y * W + x) * 3;
          out[o] = cr;
          out[o + 1] = cg;
          out[o + 2] = cb;
        }
    }
  }
  const png = encode({ width: W, height: H, data: out, channels: 3 });
  return `data:image/png;base64,${fromByteArray(png)}`;
}
