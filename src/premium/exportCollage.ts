import { uiText } from "@/src/i18n/uiCopy";
// Saves/shares a collage PNG. Gated here, not only in the UI: without the
// store-verified Pro entitlement no file is written and nothing is shared.
//
// iOS: the PNG goes to the cache folder and opens the system share sheet,
// which offers "Görüntüyü Kaydet" (Photos), AirDrop, Messages, Instagram…
// Web: the browser downloads the PNG.
import { Platform } from "react-native";
import { useEntitlementStore } from "./entitlement";
import type { Collage } from "./collage";

export type ExportResult = "shared" | "downloaded" | "locked" | "unavailable";

const fileName = (c: Collage) =>
  `crushdot-kolaj-${c.to.split(".").reverse().join("-")}-${c.count}.png`;

export async function exportCollage(collage: Collage): Promise<ExportResult> {
  if (!useEntitlementStore.getState().active) return "locked";

  if (Platform.OS === "web") {
    const doc = (globalThis as { document?: Document }).document;
    if (!doc) return "unavailable";
    const a = doc.createElement("a");
    a.href = collage.uri;
    a.download = fileName(collage);
    doc.body.appendChild(a);
    a.click();
    a.remove();
    return "downloaded";
  }

  const Sharing = await import("expo-sharing");
  if (!(await Sharing.isAvailableAsync())) return "unavailable";
  const { File, Paths } = await import("expo-file-system");
  const file = new File(Paths.cache, fileName(collage));
  if (file.exists) file.delete();
  file.create();
  file.write(collage.bytes);
  await Sharing.shareAsync(file.uri, {
    mimeType: "image/png",
    UTI: "public.png",
    dialogTitle: uiText("Kolajını kaydet veya paylaş"),
  });
  return "shared";
}
