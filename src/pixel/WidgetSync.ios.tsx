import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Writes the frame the home-screen widget shows into the shared keychain item
// "latestFrame" and asks WidgetKit to redraw right after (no waiting for the
// app to go to the background).
//
// Payload: { title, png, owner, frameId, peer?, at? }
//   title    label text
//   peer     the other person of a joint (shared/event) frame; the widget shows
//            it whole, alone on the small widget ("<peer> ile")
//   owner    account a shared/event frame belongs to; null for your own
//            frame or a pilot drop (device-local, not tied to an account)
//   frameId  "own:<todo id>" | "shared:<task id>" | "event:<plan id>" |
//            "drop:<drop id>"
//   at       ISO time of that frame; the widget shows a received gift instead
//            only when the gift is newer
// The widget decodes title + png (+ peer, at); owner/frameId let this process
// verify what is on the widget (also after a relaunch) before trusting it.
//
// Gifts are not written here: the widget fetches the account's newest gift
// itself on its timeline with a scoped installation secret
// (widgetInstallation.ts), keeps the last answer offline and compares it with
// "at". This component keeps that installation in line with the account and
// asks the widget to refetch when the app sees a different gift.
//
// All writes go through one queue. Only the newest request runs (older queued
// ones are skipped), a shared frame is only written while its owner is still
// signed in, and if the account changes mid-write the item is removed again.
import { useTranslation } from "react-i18next";
import { useEffect, useMemo } from "react";
import { Image } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { reloadWidgetTimelines } from "@/modules/distortion-wave/widget";
import { dropImage, friendById } from "@/src/together/pilot";
import { showSamples } from "@/src/discovery/frames";
import { useActiveApp } from "@/src/messages/unread";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { useLatestEventFrame } from "@/src/together/eventFrames";
import { useSharedFrames } from "@/src/together/sharedFrames";
import { useTogetherStore } from "@/src/together/useTogetherStore";
import { useWidgetGift } from "@/src/together/widgetGifts";
import { useFrame } from "./useFrame";
import { syncWidgetInstallation, widgetKeychain as options } from "./widgetInstallation";

const KEY = "latestFrame";
/** A partner's frame stays on the widget for a day, then your own frame returns. */
const DROP_TTL_MS = 24 * 60 * 60 * 1000;

type Payload = { title: string; png: string; owner: string | null; frameId: string; peer?: string; at?: string };
type Shown = { owner: string | null; frameId: string | null; json: string | null };

async function assetPng(mod: number) {
  const { uri } = Image.resolveAssetSource(mod);
  const ctx = ImageManipulator.manipulate(uri);
  ctx.resize({ width: 360 });
  const image = await ctx.renderAsync();
  const { base64 } = await image.saveAsync({ format: SaveFormat.PNG, base64: true });
  return base64;
}

// What the widget holds, as far as this process knows (read once from the
// keychain, then tracked). undefined = unknown, read before the next write.
let shown: Shown | undefined;
let queue: Promise<void> = Promise.resolve();
let newest = 0;

async function readShown(): Promise<Shown> {
  if (shown) return shown;
  const json = await SecureStore.getItemAsync(KEY, options);
  let owner: string | null = null;
  let frameId: string | null = null;
  try {
    const p = json ? (JSON.parse(json) as Partial<Payload>) : null;
    if (typeof p?.owner === "string" && p.owner) owner = p.owner;
    if (typeof p?.frameId === "string" && p.frameId) frameId = p.frameId;
  } catch {
    // Unreadable: treated as unverified below.
  }
  shown = { owner, frameId, json };
  return shown;
}

/** On the widget but not provably this account's (or device-local) frame. */
const foreign = (s: Shown, account: string | null) =>
  !!s.json && (!s.frameId || (s.owner !== null && s.owner !== account));

// Gifts are no longer written into "latestFrame": the widget fetches them
// itself (widget_feed, see widgetInstallation.ts) and keeps its own copy per
// installation. Older builds kept a PNG copy per owner here; drop those once.
const LEGACY_GIFT_PREFIX = "dayframe:widget-gift:v1:";
void AsyncStorage.getAllKeys()
  .then((keys) => AsyncStorage.multiRemove(keys.filter((k) => k.startsWith(LEGACY_GIFT_PREFIX))))
  .catch(() => undefined);

/** ISO time of a frame, or undefined when unknown (the widget then prefers a gift). */
function isoAt(s: string | undefined): string | undefined {
  const t = s ? Date.parse(s) : NaN;
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}

type Next = Payload | null | (() => Promise<Payload | null>);

/**
 * Queue `next` for the widget. With `onlyIfForeign`, it is written only when
 * the widget currently holds another account's (or an unverified) frame.
 */
function commit(next: Next, onlyIfForeign = false, keepOfflineEvent = false) {
  const job = ++newest;
  queue = queue
    .then(async () => {
      if (job !== newest) return; // superseded by a newer request
      const now = await readShown();
      if (onlyIfForeign && !foreign(now, useAccount.getState().userId)) return;
      if (keepOfflineEvent && now.owner === useAccount.getState().userId && now.frameId?.startsWith("event:")) return;
      const payload = typeof next === "function" ? await next() : next;
      if (job !== newest) return;
      // A shared frame is written only while its owner is signed in.
      if (payload?.owner && useAccount.getState().userId !== payload.owner) return;
      const json = payload ? JSON.stringify(payload) : null;
      if (now.json === json) return;
      try {
        if (json) await SecureStore.setItemAsync(KEY, json, options);
        else await SecureStore.deleteItemAsync(KEY, options);
        shown = { owner: payload?.owner ?? null, frameId: payload?.frameId ?? null, json };
        // The account changed while writing: never leave its frame behind.
        if (payload?.owner && useAccount.getState().userId !== payload.owner) {
          await SecureStore.deleteItemAsync(KEY, options);
          shown = { owner: null, frameId: null, json: null };
        }
      } finally {
        reloadWidgetTimelines();
      }
    })
    .catch((error) => {
      shown = undefined; // re-read before the next write
      console.warn("DayFrame widget güncellenemedi", error);
    });
}

export function WidgetSync() {
  useUiLanguage();
  const { i18n } = useTranslation();
  const language = i18n.language;
  useEffect(() => {
    void SecureStore.setItemAsync("appLanguage", JSON.stringify(language), options)
      .then(() => reloadWidgetTimelines()).catch(() => {});
  }, [language]);
  const own = useFrame();
  const ready = useAccount((a) => a.ready);
  const account = useAccount((a) => a.userId);
  // Frozen shared frames of the signed-in real account only (none when signed
  // out, anonymous, in preview, or after an account/permission error), newest first.
  const { frames: shared, settled, owner } = useSharedFrames();
  const joint = shared[0];
  // Latest completed event frame of the same account (same picture as the
  // journal); settles on failure or when events are off, so it never blocks.
  const { frame: event, settled: eventSettled, owner: eventOwner, unavailable: missingOfflineEvent } = useLatestEventFrame();
  const real = useIsRealAccount();
  const active = useActiveApp();
  // The app's own view of the newest gift: only used to nudge the widget.
  const { gift } = useWidgetGift();
  const giftSeen = gift ? `${gift.id}|${gift.createdAt}` : "";
  const onWidget = useTogetherStore((s) => s.dropsOnWidget);
  const latest = useTogetherStore((s) => s.drops[0]);
  // Pilot drops come from the fictional partner: never on the widget with a backend.
  const drop =
    showSamples && onWidget && latest && Date.now() - Date.parse(latest.createdAt) < DROP_TTL_MS ? latest : undefined;

  const ownPayload = useMemo<Payload | null>(
    () =>
      own
        ? { title: own.title, png: own.image.split(",")[1], owner: null, frameId: `own:${own.id}`, at: isoAt(own.at) }
        : null,
    [own],
  );

  // The newest of your own latest frame, the latest shared frame (finishedAt)
  // and the latest completed event frame (completedAt). Ties, in order:
  // shared, event, your own frame. Gifts are compared by the widget.
  const framePayload = useMemo<Payload | null>(() => {
    if (!account) return ownPayload;
    const time = (s: string | undefined) => {
      const t = s ? Date.parse(s) : NaN;
      return Number.isNaN(t) ? -Infinity : t;
    };
    const cands: { at: number; payload: Payload }[] = [];
    if (joint && owner === account) {
      cands.push({
        at: time(joint.finishedAt),
        payload: {
          title: joint.title, peer: joint.peerName, png: joint.image.split(",")[1], owner: account,
          frameId: joint.id, at: isoAt(joint.finishedAt),
        },
      });
    }
    if (event && eventOwner === account) {
      cands.push({
        at: time(event.completedAt),
        payload: {
          title: event.title, peer: event.peerName, png: event.image.split(",")[1], owner: account,
          frameId: event.id, at: isoAt(event.completedAt),
        },
      });
    }
    if (ownPayload) cands.push({ at: time(own?.at), payload: ownPayload });
    let best: { at: number; payload: Payload } | null = null;
    for (const c of cands) if (!best || c.at > best.at) best = c;
    return best?.payload ?? null;
  }, [own, joint, owner, event, eventOwner, account, ownPayload]);

  // Widget credential follows the account (sign-in, switch, sign-out) and is
  // re-confirmed on launch / foreground.
  useEffect(() => {
    if (ready) syncWidgetInstallation();
  }, [ready, account, real, active]);

  // The app saw a different newest gift (or none any more): let the widget
  // refetch now instead of at its next timeline refresh.
  useEffect(() => {
    reloadWidgetTimelines();
  }, [giftSeen]);

  useEffect(() => {
    // Stored session not read yet: nothing is known, touch nothing.
    if (!ready) return;
    if (!settled || !eventSettled) {
      // The new account's shared or event frames are still loading. Keep whatever is on
      // the widget, unless it is a previous account's (or unverified) frame:
      // replace that with your own frame right away instead of waiting.
      commit(ownPayload, true);
      return;
    }
    if (drop) {
      commit(async () => {
        const png = await assetPng(dropImage(drop.asset) as number);
        if (!png) return framePayload;
        const name = friendById(drop.fromId)?.name ?? uiText("Partnerin");
        return { title: uiText("{{v1}}’den", [name]), png, owner: null, frameId: `drop:${drop.id}`, at: isoAt(drop.createdAt) };
      });
      return;
    }
    commit(framePayload, false, missingOfflineEvent);
  }, [framePayload, ownPayload, drop, settled, eventSettled, ready, account, missingOfflineEvent]);
  return null;
}
