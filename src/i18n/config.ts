import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocales } from "expo-localization";
import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import { crushTranslations } from "../explore/crushLocale";
import en from "./locales/en.json";
import tr from "./locales/tr.json";

export type AppLanguage = "tr" | "en";
const preferenceKey = "crushdot.language.v1";
const supported = (value: unknown): value is AppLanguage => value === "en" || value === "tr";
function deviceLanguage(): AppLanguage {
  return getLocales().map(locale => locale.languageCode).find(supported) ?? "en";
}

void i18n.use(initReactI18next).init({
  lng: deviceLanguage(), fallbackLng: "en", supportedLngs: ["tr", "en"],
  initImmediate: false, resources: { tr: { translation: tr, crush: crushTranslations.tr }, en: { translation: en, crush: crushTranslations.en } },
  interpolation: { escapeValue: false },
});

export const languageReady = AsyncStorage.getItem(preferenceKey).then(async saved => {
  if (supported(saved)) await i18n.changeLanguage(saved);
}).catch(() => { /* Use the device language if preferences cannot be read. */ });

export async function selectLanguage(language: AppLanguage) {
  await languageReady;
  await AsyncStorage.setItem(preferenceKey, language);
  await i18n.changeLanguage(language);
}
export function appLocale(): "en-US" | "tr-TR" {
  return i18n.language === "tr" ? "tr-TR" : "en-US";
}
export default i18n;
