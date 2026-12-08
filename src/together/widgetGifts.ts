import { uiText } from "@/src/i18n/uiCopy";
// Widget gifts ("widget hediyesi"): one account sends a textless pixel picture
// to one peer's home-screen widget.
// Server: supabase/migrations/20261219_widget_gifts.sql
//   send_widget_gift(p_request_id, p_preset, p_friend? | p_plan?) → { id, created_at }
//   fetch_widget_gift() → { id, preset, created_at }[] (0 or 1 row)
//   widget_gift_optin() → boolean; set_widget_gift_optin(p_on) → boolean
//
// Only bundled, approved pilot pictures are sent (a preset key goes over the
// wire, never an image or text). Who may send is enforced server-side:
// accepted friends, or the two people of a completed event plan, never
// blocked, and only to a recipient who switched "Widget hediyeleri" on.
//
// Every call goes through rpcAs with the account captured in the query key or
// at tap, so a switched session fails closed and never sees another account's gift.
import * as Crypto from "expo-crypto";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { Image, type ImageSourcePropType } from "react-native";
import { rpcAs, RpcError } from "@/src/discovery/nearby";
import { isPeer } from "@/src/messages/direct";
import { useActiveApp } from "@/src/messages/unread";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { dropImage, type DropAsset } from "./pilot";

// ── Presets (approved pilot pictures, no text in them) ─────────────────────
export type GiftPreset = Extract<DropAsset, "couple" | "cafe">;
export const GIFT_PRESETS: { key: GiftPreset; label: string; source: ImageSourcePropType }[] = [
  { key: "couple", get label() { return uiText("Birlikte"); }, source: dropImage("couple") },
  { key: "cafe", get label() { return uiText("Kahve molası"); }, source: dropImage("cafe") },
];
const isPreset = (v: unknown): v is GiftPreset => GIFT_PRESETS.some((p) => p.key === v);

const pngCache = new Map<GiftPreset, Promise<string>>();
/** Raw base64 PNG (no data: prefix) of a preset, sized for the widget. */
export function presetPng(preset: GiftPreset): Promise<string> {
  let job = pngCache.get(preset);
  if (!job) {
    job = (async () => {
      const source = GIFT_PRESETS.find((p) => p.key === preset)!.source;
      const { uri } = Image.resolveAssetSource(source as number);
      const ctx = ImageManipulator.manipulate(uri);
      ctx.resize({ width: 360 });
      const image = await ctx.renderAsync();
      const { base64 } = await image.saveAsync({ format: SaveFormat.PNG, base64: true });
      if (!base64) throw new Error("empty_png");
      return base64;
    })();
    job.catch(() => pngCache.delete(preset)); // retried on the next sync
    pngCache.set(preset, job);
  }
  return job;
}

// ── Errors ────────────────────────────────────────────────────────────────
const reasonOf = (e: unknown) => (e instanceof RpcError ? (e.reason ?? e.kind) : "");
/** Network or unknown server hiccup: worth retrying, never a "no". */
const transient = (e: unknown) => !(e instanceof RpcError) || (e.kind === "offline" && !e.reason);

export function giftError(e: unknown): string {
  switch (reasonOf(e)) {
    case "account_changed":
    case "session_expired":
    case "not_signed_in": return uiText("Hesabın değişti veya oturumun sona erdi. Yeniden giriş yapıp tekrar dene.");
    case "not_real_account": return uiText("Widget hediyesi için bağlı bir hesap gerekiyor.");
    case "not_accepting": return uiText("Bu kişi widget hediyelerini şu an kabul etmiyor.");
    case "unavailable": return uiText("Bu kişiye artık hediye gönderemezsin.");
    case "rate_limited": return uiText("Biraz bekleyip yeniden dene.");
    default: return uiText("Gönderilemedi. Bağlantını kontrol edip yeniden dene.");
  }
}

// ── Recipient: the gift for the widget ─────────────────────────────────────
const ROOT = "widget-gift";
const giftKey = (owner: string | null) => [ROOT, owner ?? "none"] as const;
const POLL_MS = 5 * 60_000;

type GiftRow = { id: string; preset: GiftPreset; createdAt: string };

function parseGift(data: unknown): GiftRow | null {
  if (data === null) return null;
  if (!Array.isArray(data)) throw new RpcError("offline");
  const r = (data[0] ?? null) as Record<string, unknown> | null;
  if (!r) return null;
  const at = typeof r.created_at === "string" ? Date.parse(r.created_at) : NaN;
  if (!isPeer(r.id) || !isPreset(r.preset) || Number.isNaN(at)) return null;
  return { id: r.id, preset: r.preset, createdAt: new Date(at).toISOString() };
}

export type WidgetGift = {
  gift: { id: string; png: string; createdAt: string } | null;
  /** Account the gift belongs to (null when there is no gift). */
  owner: string | null;
  /** True once there is a definite answer (including "off" and failures). */
  settled: boolean;
  /** A transient failure (offline, image not ready): keep whatever is shown. */
  unavailable: boolean;
};

/**
 * The signed-in real account's newest gift, fetched when the app syncs
 * (launch, foreground, every few minutes while active). Signed-out,
 * anonymous, opted-out and permission failures all give `gift: null`;
 * after a transient failure the last answer of the same account is kept.
 */
export function useWidgetGift(): WidgetGift {
  const ready = useAccount((a) => a.ready);
  const owner = useAccount((a) => a.userId);
  const real = useIsRealAccount();
  const active = useActiveApp();
  const client = useQueryClient();
  const on = backendEnabled && ready && real && !!owner;

  // Never keep another account's gift in memory.
  useEffect(() => {
    client.removeQueries({ queryKey: [ROOT], predicate: (q) => q.queryKey[1] !== (owner ?? "none") });
  }, [client, owner]);

  const query = useQuery({
    queryKey: giftKey(owner),
    queryFn: async () => parseGift(await rpcAs<unknown>(owner as string, "fetch_widget_gift")),
    enabled: on,
    staleTime: 10_000,
    retry: (n, e) => transient(e) && n < 2,
    refetchInterval: on && active ? POLL_MS : false,
  });
  const { refetch } = query;
  useEffect(() => {
    if (on && active) void refetch({ cancelRefetch: false });
  }, [on, active, refetch]);

  const failed = on && query.isError;
  const offline = failed && transient(query.error);
  // Permission/account failures fail closed; a transient one keeps the last answer.
  const row = on && (!failed || offline) ? query.data ?? null : null;

  const [png, setPng] = useState<{ preset: GiftPreset; data: string | null } | null>(null);
  useEffect(() => {
    if (!row) return;
    let alive = true;
    presetPng(row.preset).then(
      (data) => { if (alive) setPng({ preset: row.preset, data }); },
      () => { if (alive) setPng({ preset: row.preset, data: null }); },
    );
    return () => {
      alive = false;
    };
  }, [row]);

  const image = row && png?.preset === row.preset ? png.data : undefined;
  const imageFailed = !!row && image === null;
  const gift = row && image ? { id: row.id, png: image, createdAt: row.createdAt } : null;
  const answered = !on || query.isSuccess || failed;
  return {
    gift,
    owner: gift ? owner : null,
    settled: ready && answered && (!row || image !== undefined),
    unavailable: offline || imageFailed,
  };
}

// ── Recipient consent ─────────────────────────────────────────────────────
const optInKey = (owner: string | null) => [ROOT, owner ?? "none", "optin"] as const;

/** "Widget hediyeleri" switch: server-side, off until the owner turns it on. */
export function useWidgetGiftOptIn() {
  const owner = useAccount((a) => a.userId);
  const ready = useAccount((a) => a.ready);
  const real = useIsRealAccount();
  const client = useQueryClient();
  const on = backendEnabled && ready && real && !!owner;
  const query = useQuery({
    queryKey: optInKey(owner),
    queryFn: async () => (await rpcAs<boolean>(owner as string, "widget_gift_optin")) === true,
    enabled: on,
    staleTime: 30_000,
  });
  const change = useMutation({
    mutationFn: async ({ who, value }: { who: string; value: boolean }) =>
      (await rpcAs<boolean>(who, "set_widget_gift_optin", { p_on: value })) === true,
    onSuccess(value, { who }) {
      if (who !== useAccount.getState().userId) return;
      client.setQueryData(optInKey(who), value);
      void client.invalidateQueries({ queryKey: giftKey(who) });
    },
  });
  const { mutate } = change;
  const set = useCallback(
    (value: boolean) => {
      if (owner) mutate({ who: owner, value });
    },
    [owner, mutate],
  );
  const mine = change.variables?.who === owner;
  return {
    available: on,
    value: change.isPending && mine ? change.variables!.value : query.data ?? false,
    loading: on && query.isPending,
    saving: change.isPending,
    error: change.isError && mine ? giftError(change.error) : on && query.isError ? uiText("Ayar okunamadı.") : null,
    set,
  };
}

// ── Sender ────────────────────────────────────────────────────────────────
export type GiftTarget = { friend: string } | { plan: string };

/**
 * Sends one preset to one target. A retry of the same (target, preset) after
 * an unknown outcome reuses its request id, so a lost response never sends twice.
 */
export function useSendWidgetGift() {
  const ids = useRef(new Map<string, string>());
  const mutation = useMutation({
    mutationFn: async ({ who, target, preset, requestId }: {
      who: string | null; target: GiftTarget; preset: GiftPreset; requestId: string;
    }) => {
      if (!who || who !== useAccount.getState().userId) throw new RpcError("account_changed");
      await rpcAs<unknown>(who, "send_widget_gift", {
        p_request_id: requestId,
        p_preset: preset,
        ...("friend" in target ? { p_friend: target.friend } : { p_plan: target.plan }),
      });
    },
  });
  const send = async (target: GiftTarget, preset: GiftPreset) => {
    if (mutation.isPending) return false;
    const who = useAccount.getState().userId;
    const key = JSON.stringify([who, target, preset]);
    const requestId = ids.current.get(key) ?? Crypto.randomUUID();
    ids.current.set(key, requestId);
    try {
      await mutation.mutateAsync({ who, target, preset, requestId });
      ids.current.delete(key);
      return true;
    } catch (e) {
      // A definite "no" frees the id; an unknown outcome keeps it for the retry.
      if (!transient(e)) ids.current.delete(key);
      return false;
    }
  };
  return {
    send,
    sending: mutation.isPending,
    error: mutation.isError ? giftError(mutation.error) : null,
    reset: mutation.reset,
  };
}
