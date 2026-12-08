import { uiText } from "@/src/i18n/uiCopy";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { decode } from "fast-png";
import { toByteArray } from "base64-js";
import type { Avatar } from "./scene";

export async function avatarFromPhoto(uri: string): Promise<Avatar> {
  const context = ImageManipulator.manipulate(uri);
  const source = await context.renderAsync();
  try {
    const side = Math.min(source.width, source.height);
    context.crop({
      originX: Math.floor((source.width - side) / 2),
      originY: Math.floor((source.height - side) / 2),
      width: side,
      height: side,
    });
    context.resize({ width: 16, height: 16 });
    const thumb = await context.renderAsync();
    try {
      const { base64 } = await thumb.saveAsync({
        format: SaveFormat.PNG,
        base64: true,
      });
      if (!base64) throw new Error(uiText("Fotoğraf okunamadı."));
      const { data, channels } = decode(toByteArray(base64));
      const pixel = (x: number, y: number) => {
        const i = (y * 16 + x) * channels;
        return (
          ((data[i] & 240) << 16) |
          ((data[i + 1] & 240) << 8) |
          (data[i + 2] & 240)
        );
      };
      return {
        hair: pixel(7, 3),
        skin: pixel(8, 9),
        shirt: pixel(8, 15),
        face: Array.from({ length: 64 }, (_, i) =>
          pixel(4 + (i % 8), 3 + Math.floor(i / 8)),
        ),
      };
    } finally {
      thumb.release();
    }
  } finally {
    source.release();
    context.release();
  }
}
