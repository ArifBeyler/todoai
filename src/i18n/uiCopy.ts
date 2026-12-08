import { useTranslation } from "react-i18next";
import i18n, { appLocale } from "./config";
import english from "./locales/ui.en.json";

export { appLocale };

/** Subscribe the screen to language changes without replacing navigation state. */
export function useUiLanguage() {
  return useTranslation().i18n.language;
}

const catalog: Readonly<Record<string, string>> = english;

/** App-authored copy only. Insert names, message bodies and other user data verbatim. */
export function uiText(turkish: string, values: readonly unknown[] = []): string {
  const english = values[0] === 1 ? catalog[turkish + "_one"] ?? catalog[turkish] : catalog[turkish];
  const pattern = i18n.language === "tr" ? turkish : english ?? turkish;
  return pattern.replace(/\{\{v(\d+)\}\}/g, (_, index: string) => String(values[Number(index) - 1] ?? ""));
}
