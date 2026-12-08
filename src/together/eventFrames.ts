import { uiText } from "@/src/i18n/uiCopy";
// Joint frames of completed event plans ("ortak etkinlik karesi") for the journal.
//
// Source: useEventPlans() from the discovery slice, read only for the signed-in
// real account. A plan becomes a frame once both sides confirmed and the server
// stamped completedAt. Everything drawn is derived from fields both phones get
// identically, never from local state (own avatar, device clock), so both
// participants see the same single picture:
//
//   id      "event:<planId>"                                   (one per plan)
//   date    startsAt (the day it happened; completedAt if startsAt is unusable)
//   image   renderScene(scene(activity, title), organizer, guest)
//           organizer is always the main figure and guest the companion,
//           whichever of the two is looking; each look is hashed from
//           planId and the role, so the pair is fixed per plan.
//
// Journal frames live only as long as the current account's plan list, and
// plans the current account is not a participant of are dropped, so a
// previous account's plans can never surface after a switch.
//
// The widget's latest event frame alone is also kept on the device (plan
// fields only, tagged with the owner) so a cold launch offline or a transient
// network failure still shows it. A successful answer replaces or deletes it
// (a revoked/withdrawn plan leaves the device), a non-network failure deletes
// it, and any account change deletes the previous owner's copy.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useIsFocused } from "@react-navigation/native";
import { useEffect, useMemo, useState } from "react";
import { useEventPlans } from "@/src/discovery/eventPlans";
import { renderScene, sceneFor, type Avatar } from "@/src/pixel/scene";
import { useAccount, useIsRealAccount } from "@/src/social/account";

export type EventFrame = {
  /** Canonical frame id: "event:<planId>". */
  id: string;
  planId: string;
  eventId: string;
  title: string;
  activity: string;
  peerName: string;
  /** ISO day the event took place (shown on the card, used for ordering). */
  date: string;
  /** ISO moment both sides had confirmed. */
  completedAt: string;
  /** Data URI drawn locally, identical on both phones. */
  image: string;
};

type Plan = ReturnType<typeof useEventPlans>["plans"][number];


export const eventFrameId = (planId: string) => `event:${planId}`;

// FNV-1a, 32 bit: tiny and identical on every JS engine.
function hash(input: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

const HAIR = [0x533941, 0x2b2226, 0x8a5a3c, 0xc79a5b, 0x3d3a4a, 0x6e3b2e];
const SKIN = [0xdca483, 0xf1c6a5, 0xc68863, 0x9c6748, 0xe8b593, 0x7b4f37];
const SHIRT = [0x596ba7, 0xc77757, 0x56896a, 0xd7a43f, 0x8e5d9f, 0x4f8fa3, 0xb5525e];

function avatarOf(seed: string): Avatar {
  const h = hash(seed);
  return {
    hair: HAIR[h % HAIR.length],
    skin: SKIN[(h >>> 8) % SKIN.length],
    shirt: SHIRT[(h >>> 16) % SHIRT.length],
  };
}

const imageCache = new Map<string, string>();

/** Deterministic joint picture of one plan: organizer first, guest second. */
export function renderEventFrame(p: {
  planId: string;
  date: string;
  activity: string;
  title: string;
  organizerId: string;
  guestId: string;
}): string {
  const key = JSON.stringify([p.planId, p.date, p.activity, p.title]);
  let uri = imageCache.get(key);
  if (!uri) {
    const seed = `dayframe:event:${p.planId}:${p.date}:`;
    uri = renderScene(
      sceneFor(`${p.activity} ${p.title}`),
      avatarOf(seed + "organizer"),
      avatarOf(seed + "guest"),
    );
    if (imageCache.size >= 128) imageCache.delete(imageCache.keys().next().value!);
    imageCache.set(key, uri);
  }
  return uri;
}

const validTime = (v: unknown): v is string => typeof v === "string" && !Number.isNaN(Date.parse(v));
const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Completed plans of `owner` as frames, one per plan, newest event first. */
export function eventFramesOf(plans: readonly Plan[], owner: string): EventFrame[] {
  const byId = new Map<string, EventFrame>();
  for (const p of plans) {
    if (!p) continue;
    const planId = clean(p.planId);
    const organizerId = clean(p.organizerId);
    const guestId = clean(p.guestId);
    if (!planId || !organizerId || !guestId || organizerId === guestId) continue;
    // Only plans this account takes part in; anything else is never shown.
    if (owner !== organizerId && owner !== guestId) continue;
    if (p.myConfirmed !== true || p.otherConfirmed !== true || !validTime(p.completedAt)) continue;
    const id = eventFrameId(planId);
    if (byId.has(id)) continue;
    const completedAt = new Date(p.completedAt).toISOString();
    // The day it happened. A missing start, or one after the confirmation,
    // falls back to the confirmation time so the card never shows a future day.
    const date =
      validTime(p.startsAt) && Date.parse(p.startsAt) <= Date.parse(completedAt)
        ? new Date(p.startsAt).toISOString()
        : completedAt;
    const activity = clean(p.activity);
    const title = clean(p.title) || activity || uiText("Ortak etkinlik");
    byId.set(id, {
      id,
      planId,
      eventId: clean(p.eventId),
      title,
      activity,
      peerName: clean(owner === organizerId ? p.guestName : p.organizerName) || uiText("Arkadaşın"),
      date,
      completedAt,
      get image() { return renderEventFrame({ planId, date, activity, title, organizerId, guestId }); },
    });
  }
  return [...byId.values()]
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date) || a.id.localeCompare(b.id));
}

const NONE: EventFrame[] = [];

/** The signed-in real account's completed event frames (empty for anyone else). */
export function useEventFrames(): EventFrame[] {
  const ready = useAccount((a) => a.ready);
  const owner = useAccount((a) => a.userId);
  const real = useIsRealAccount();
  const focused = useIsFocused();
  const on = ready && real && !!owner;
  const { plans } = useEventPlans(on && focused);
  return useMemo(
    () => (on && owner && plans?.length ? eventFramesOf(plans, owner) : NONE),
    [on, owner, plans],
  );
}

// ── Device copy of the widget's latest event frame (one per owner) ─────────
type StoredEvent = Omit<EventFrame, "image">;
const latestKey = (owner: string) => "dayframe:latest-event-frame:v1:" + owner;

// Serialized like sharedFrames: a delete is never overtaken by an older write,
// and a write for a forgotten / signed-out owner never stays behind.
let latestQueue: Promise<unknown> = Promise.resolve();
const latestEpoch = new Map<string, number>();
const latestWritten = new Map<string, string>();
const epochOfLatest = (owner: string) => latestEpoch.get(owner) ?? 0;
const latestCurrent = (owner: string, gen: number) =>
  epochOfLatest(owner) === gen && useAccount.getState().userId === owner;

function enqueueLatest<T>(task: () => Promise<T>): Promise<T> {
  const run = latestQueue.then(task, task);
  latestQueue = run.catch(() => undefined);
  return run;
}

// Plain fields only: spreading an EventFrame would evaluate the image getter.
const toStored = (f: EventFrame): StoredEvent => ({
  id: f.id, planId: f.planId, eventId: f.eventId, title: f.title, activity: f.activity,
  peerName: f.peerName, date: f.date, completedAt: f.completedAt,
});

function parseLatest(raw: string | null, owner: string): StoredEvent | null {
  if (!raw) return null;
  try {
    const doc = JSON.parse(raw) as { owner?: unknown; frame?: Record<string, unknown> | null };
    const f = doc?.frame;
    if (doc?.owner !== owner || !f || typeof f !== "object") return null;
    const planId = clean(f.planId);
    if (!planId || !validTime(f.completedAt) || !validTime(f.date)) return null;
    return {
      id: eventFrameId(planId),
      planId,
      eventId: clean(f.eventId),
      title: clean(f.title) || uiText("Ortak etkinlik"),
      activity: clean(f.activity),
      peerName: clean(f.peerName) || uiText("Arkadaşın"),
      date: f.date,
      completedAt: f.completedAt,
    };
  } catch {
    return null;
  }
}

function saveLatest(owner: string, frame: StoredEvent | null) {
  const json = frame ? JSON.stringify({ owner, frame }) : null;
  const memo = json ?? "";
  if (latestWritten.get(owner) === memo) return;
  latestWritten.set(owner, memo);
  const gen = epochOfLatest(owner);
  void enqueueLatest(async () => {
    if (!json) return AsyncStorage.removeItem(latestKey(owner));
    if (!latestCurrent(owner, gen)) return;
    await AsyncStorage.setItem(latestKey(owner), json);
    if (!latestCurrent(owner, gen)) await AsyncStorage.removeItem(latestKey(owner));
  }).catch(() => {
    if (latestWritten.get(owner) === memo) latestWritten.delete(owner);
  });
}

function loadLatest(owner: string): Promise<StoredEvent | null> {
  const gen = epochOfLatest(owner);
  return enqueueLatest(async () => {
    if (!latestCurrent(owner, gen)) return null;
    const f = parseLatest(await AsyncStorage.getItem(latestKey(owner)), owner);
    return latestCurrent(owner, gen) ? f : null;
  }).catch(() => null);
}

/** Deletes an account's device copy; runs on every account change. */
export function forgetLatestEventFrame(owner: string | null): Promise<void> {
  if (!owner) return Promise.resolve();
  latestEpoch.set(owner, epochOfLatest(owner) + 1);
  latestWritten.delete(owner);
  return enqueueLatest(() => AsyncStorage.removeItem(latestKey(owner))).catch(() => undefined);
}

useAccount.subscribe((next, prev) => {
  if (prev.userId && prev.userId !== next.userId) void forgetLatestEventFrame(prev.userId);
});

/** The stored frame with its (deterministic) picture redrawn. */
function withEventImage(f: StoredEvent): EventFrame {
  const { planId, date, activity, title } = f;
  return {
    ...f,
    get image() { return renderEventFrame({ planId, date, activity, title, organizerId: "", guestId: "" }); },
  };
}

/**
 * The signed-in real account's most recently completed event frame (by
 * completedAt), for the globally mounted widget (no focus hook).
 *
 * - A successful answer (including "off" / gated) is authoritative: it is
 *   shown and replaces the device copy (none → the copy is deleted).
 * - A network failure, or no answer yet on a cold launch, falls back to the
 *   last in-memory list, else the owner's device copy.
 * - Any other failure shows nothing and deletes the device copy.
 *
 * `settled` turns true once there is something definite to show (an answer,
 * a failure, or the device copy), so the widget is never blocked by it.
 */
export function useLatestEventFrame(): { frame: EventFrame | null; settled: boolean; owner: string | null; unavailable: boolean } {
  const ready = useAccount((a) => a.ready);
  const owner = useAccount((a) => a.userId);
  const real = useIsRealAccount();
  const on = ready && real && !!owner;
  const { plans, me, settled, error, denied } = useEventPlans(on);
  const live = useMemo(() => {
    if (!on || !owner || me !== owner || denied || !plans.length) return null;
    let best: EventFrame | null = null;
    for (const f of eventFramesOf(plans, owner)) {
      const d = best ? Date.parse(f.completedAt) - Date.parse(best.completedAt) : 1;
      if (d > 0 || (d === 0 && best && f.id.localeCompare(best.id) < 0)) best = f;
    }
    return best;
  }, [on, owner, me, denied, plans]);

  const authoritative = on && me === owner && settled && error === null;

  // Device copy of this owner only.
  const [stored, setStored] = useState<{ owner: string; frame: StoredEvent | null } | null>(null);
  useEffect(() => {
    if (!on || !owner) return;
    let alive = true;
    void loadLatest(owner).then((frame) => {
      if (alive) setStored({ owner, frame });
    });
    return () => {
      alive = false;
    };
  }, [on, owner]);

  const liveId = live ? JSON.stringify(toStored(live)) : null;
  useEffect(() => {
    if (!owner) return;
    if (!denied && !authoritative) return;
    const frame = !denied && live ? toStored(live) : null;
    saveLatest(owner, frame);
    setStored({ owner, frame });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- liveId covers live
  }, [owner, denied, authoritative, liveId]);

  const ownStored = on && stored?.owner === owner ? stored.frame : null;
  const fallback = useMemo(() => (ownStored ? withEventImage(ownStored) : null), [ownStored]);
  const frame = !on || denied ? null : authoritative ? live : (live ?? fallback);
  const loaded = on && stored?.owner === owner;
  return {
    frame,
    settled: ready && (!on || authoritative || denied || (loaded && (error !== null || !!ownStored))),
    unavailable: on && !denied && error !== null && !frame,
    owner: frame ? owner : null,
  };
}
