import { createURL } from "expo-linking";

export const gameRooms = {
  truth: {
    rpc: "truth_game",
    storage: "crushdot:truth:",
    cache: "truth-room",
    title: "Doğruluk mu Cesaret mi?",
  },
  who: {
    rpc: "who_game",
    storage: "crushdot:who:",
    cache: "who-room",
    title: "Ben Kimim?",
  },
  cups: {
    rpc: "pong_series",
    storage: "crushdot:pong-series:",
    cache: "pong-series",
    title: "Bardak Atışı",
  },
  odd: {
    rpc: "odd_game",
    storage: "crushdot:odd-word:",
    cache: "odd-room",
    title: "Farklı Kelime",
  },
} as const;
export type RoomGame = keyof typeof gameRooms;
export function roomInviteUrl(game: RoomGame, code: string) {
  return createURL("games/join", { queryParams: { game, code } });
}

export function isRoomCode(value: string) {
  return /^[A-F0-9]{10}$/.test(value);
}
