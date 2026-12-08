import { uiText } from "@/src/i18n/uiCopy";
export const DISCOVERY_ACTIVITIES = [
  { id: "walk", get label() { return uiText("Yürüyüş"); } },
  { id: "coffee", get label() { return uiText("Kahve"); } },
  { id: "concert", get label() { return uiText("Konser"); } },
  { id: "exhibition", get label() { return uiText("Sergi"); } },
  { id: "sport", get label() { return uiText("Spor"); } },
  { id: "board-games", get label() { return uiText("Masa oyunu"); } },
] as const;

export type DiscoveryActivity = (typeof DISCOVERY_ACTIVITIES)[number]["id"];
export const DISCOVERY_ACTIVITY_LIMIT = 3;
