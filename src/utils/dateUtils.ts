import { appLocale } from "@/src/i18n/config";
export const formatDate = (value: string) => new Date(value).toLocaleDateString(appLocale());
