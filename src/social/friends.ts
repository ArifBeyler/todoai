import { uiText } from "@/src/i18n/uiCopy";
// Real friends and invites (task slice 2 §1, §3). Reads go through RLS
// (own friendship rows, friends' profiles); every write is an RPC from
// supabase/migrations/20261204_friendships_invites.sql.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { defaultAvatar, renderScene, type Avatar } from "@/src/pixel/scene";
import { backendEnabled, supabase } from "@/src/services/supabase";
import { useAccount } from "./account";

export type RealFriend = {
  id: string;
  name: string;
  handle: string | null;
  avatar: Avatar;
  /** Pixel portrait (data URI). Public surfaces stay pixel. */
  image: string;
};

type ProfileRow = { id: string; handle: string | null; display_name: string; avatar: unknown };

const isAvatar = (v: unknown): v is Avatar =>
  !!v &&
  typeof v === "object" &&
  ["hair", "skin", "shirt"].every((k) => typeof (v as Record<string, unknown>)[k] === "number");

export function toFriend(p: ProfileRow): RealFriend {
  const avatar = isAvatar(p.avatar) ? p.avatar : defaultAvatar;
  return {
    id: p.id,
    name: p.display_name?.trim() || (p.handle ? `@${p.handle}` : uiText("Arkadaşın")),
    handle: p.handle,
    avatar,
    image: renderScene("day", avatar),
  };
}

/** Query keys start with the account id so one account never sees another's cache. */
export const friendsKey = (userId: string | null) => ["friends", userId ?? "none"] as const;

async function fetchFriends(me: string): Promise<RealFriend[]> {
  const { data: rows, error } = await supabase
    .from("friendships")
    .select("requester_id, addressee_id")
    .eq("status", "accepted");
  if (error) throw error;
  const ids = (rows ?? []).map((r) => (r.requester_id === me ? r.addressee_id : r.requester_id));
  if (!ids.length) return [];
  const { data: people, error: pErr } = await supabase
    .from("profiles")
    .select("id, handle, display_name, avatar")
    .in("id", ids);
  if (pErr) throw pErr;
  return (people as ProfileRow[]).map(toFriend).sort((a, b) => a.name.localeCompare(b.name, "tr"));
}

/**
 * Accepted friends of the signed-in account. Empty without a backend or for
 * an anonymous account (it can't have friends).
 */
export function useFriends() {
  const userId = useAccount((a) => a.userId);
  const isAnonymous = useAccount((a) => a.isAnonymous);
  const enabled = backendEnabled && !!userId && !isAnonymous;
  const query = useQuery({
    queryKey: friendsKey(userId),
    queryFn: () => fetchFriends(userId!),
    enabled,
    staleTime: 15_000,
  });
  return {
    friends: enabled ? (query.data ?? []) : [],
    loading: enabled && query.isPending,
    fetching: enabled && query.isFetching,
    failed: enabled && query.isError,
    refresh: query.refetch,
  };
}

export function useRefreshFriends() {
  const client = useQueryClient();
  return useCallback(() => client.invalidateQueries({ queryKey: ["friends"] }), [client]);
}

// ── Invites ───────────────────────────────────────────────────────────────

/** Invite deep link; the Expo scheme in app.json is `dayframe`. */
export const inviteLink = (code: string) => `dayframe://invite/${code}`;

/** "ABCDEFGHJK" → "ABCDE-FGHJK", easier to read aloud and type. */
export const groupCode = (code: string) => code.replace(/(.{5})(?=.)/g, "$1-");

/** The server ignores anything but letters and digits; so do we. */
export const normalizeCode = (raw: string) => raw.toUpperCase().replace(/[^A-Z0-9]/g, "");

export type InviteError =
  | "invalid"
  | "expired"
  | "used"
  | "own_code"
  | "age_restricted"
  | "unavailable"
  | "rate_limited"
  | "not_real_account"
  | "offline";

export const INVITE_ERROR_TEXT: Record<InviteError, string> = {
  get invalid() { return uiText("Bu kod geçerli değil. Harfleri kontrol edip yeniden dene."); },
  get expired() { return uiText("Bu davetin süresi dolmuş. Arkadaşından yeni bir kod iste."); },
  get used() { return uiText("Bu davet zaten kullanılmış. Arkadaşından yeni bir kod iste."); },
  get own_code() { return uiText("Bu senin kendi davetin. Kodu arkadaşınla paylaş."); },
  get age_restricted() { return uiText("Davetler 18 yaşını doldurmuş ve doğum tarihini kaydetmiş hesaplara açık."); },
  get unavailable() { return uiText("Bu davet şu anda kullanılamıyor."); },
  get rate_limited() { return uiText("Çok fazla deneme yapıldı. Biraz bekleyip yeniden dene."); },
  get not_real_account() { return uiText("Davetler için önce hesabını Apple, Google ya da e-postayla bağla."); },
  get offline() { return uiText("Sunucuya ulaşılamadı. Bağlantını kontrol edip yeniden dene."); },
};

function serverError(message: string | undefined): InviteError {
  if (message?.includes("not_real_account") || message?.includes("not_signed_in")) return "not_real_account";
  for (const error of ["rate_limited", "age_restricted", "unavailable"] as const) {
    if (message?.includes(error)) return error;
  }
  return "offline";
}

export async function createInvite(): Promise<
  { ok: true; code: string; expiresAt: string } | { ok: false; error: InviteError }
> {
  const { data, error } = await supabase.rpc("create_invite", { kind: "friend" });
  if (error || !data) return { ok: false, error: serverError(error?.message) };
  const d = data as { code: string; expires_at: string };
  return { ok: true, code: d.code, expiresAt: d.expires_at };
}

export async function redeemInvite(
  code: string,
): Promise<{ ok: true; friend: RealFriend; already: boolean } | { ok: false; error: InviteError }> {
  const { data, error } = await supabase.rpc("redeem_invite", { code: normalizeCode(code) });
  if (error || !data) return { ok: false, error: serverError(error?.message) };
  const d = data as { ok: boolean; error?: InviteError; already?: boolean; friend?: ProfileRow };
  if (!d.ok || !d.friend) return { ok: false, error: d.error ?? "invalid" };
  return { ok: true, friend: toFriend(d.friend), already: !!d.already };
}

export async function unfriend(friendId: string): Promise<boolean> {
  const { error } = await supabase.rpc("unfriend", { other: friendId });
  return !error;
}
