import { useTranslation as useI18nTranslation } from "react-i18next";
import { selectLanguage } from "@/src/i18n/config";

export function useTranslation() {
  const { t, i18n } = useI18nTranslation();
  return { t, language: i18n.language, setLanguage: selectLanguage };
}
