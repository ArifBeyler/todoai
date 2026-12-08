import { rpcAs } from "@/src/discovery/nearby";
import { gameRooms, type RoomGame } from "@/src/games/roomInvite";
import { uiText } from "@/src/i18n/uiCopy";

export type ChatInvite = {
  message_id: string;
  game: RoomGame;
  code: string;
  state: "member" | "open" | "ended" | "full";
};

export function gameInInviteBody(body?: string | null): RoomGame | null {
  const match = body?.match(
    /^[^\n]+\ndayframe:\/\/games\/join\?game=(who|cups|truth|odd)&code=[A-F0-9]{10}$/,
  );
  return match ? (match[1] as RoomGame) : null;
}

export function invitePreview(body: string) {
  const game = gameInInviteBody(body);
  return game
    ? uiText("Oyun daveti · {{v1}}", [uiText(gameRooms[game].title)])
    : body;
}

export async function readInviteStates(
  owner: string,
  peer: string,
  ids: string[],
) {
  const states: Record<string, ChatInvite> = {};
  for (let offset = 0; offset < ids.length; offset += 80) {
    const batch = await rpcAs<ChatInvite[]>(owner, "game_chat_invite_states", {
      other: peer,
      message_ids: ids.slice(offset, offset + 80),
    });
    for (const invite of batch ?? []) states[invite.message_id] = invite;
  }
  return states;
}
