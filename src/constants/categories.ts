import { uiText } from "@/src/i18n/uiCopy";
export const CATEGORIES = [
  { get label() { return uiText("Ev İşi"); }, value: "housework" },
  { get label() { return uiText("Spor"); }, value: "sports" },
  { get label() { return uiText("İş"); }, value: "work" },
  { get label() { return uiText("Sosyal"); }, value: "social" },
  { get label() { return uiText("Alışveriş"); }, value: "shopping" },
  { get label() { return uiText("Sağlık"); }, value: "health" },
  { get label() { return uiText("Eğitim"); }, value: "education" },
  { get label() { return uiText("Diğer"); }, value: "other" },
] as const;
