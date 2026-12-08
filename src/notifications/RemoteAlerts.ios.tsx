import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import { router, useRootNavigationState } from "expo-router";
import * as N from "expo-notifications";
import { useEffect, useRef, useState } from "react";
import { useActiveApp, useUnread } from "@/src/messages/unread";
import { dmKey, inaccessible } from "@/src/messages/direct";
import { rpcAs } from "@/src/discovery/nearby";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { useSessionStore } from "@state/useSessionStore";
import { remotePayload, type RemotePush } from "./pushPayload";
import { onPushNudge, syncNativePush } from "./dmPush";
import { useCrushPreferences } from "@/src/explore/crushPreferences";
import { useMessagePreference, useRequestPreference } from "./messagePreference";

// Foreground message arrivals update the inbox and open chat. Only a tap on
// an OS notification navigates. No message text is put on a foreground banner.
N.setNotificationHandler({ handleNotification: async (notification) => {
  const trigger = notification.request.trigger;
  const local = !trigger || !("type" in trigger) || trigger.type !== "push";
  const incoming = remotePayload(notification.request);
  // Messages update the open app silently; crush and social alerts still show.
  const shown = !!incoming && incoming.type !== "direct_message" && incoming.recipient_id === useAccount.getState().userId;
  return { shouldShowBanner: local || shown, shouldShowList: local || shown, shouldPlaySound: false, shouldSetBadge: false };
} });

export function RemoteAlerts() {
  const { i18n } = useTranslation();
  const language = i18n.language;
  const client = useQueryClient();
  const root = useRootNavigationState();
  const active = useActiveApp();
  const ready = useAccount((a) => a.ready);
  const owner = useAccount((a) => a.userId);
  const real = useIsRealAccount();
  const tour = useSessionStore((s) => s.onboardingCompleted);
  const pref = useMessagePreference();
  const requestPref = useRequestPreference();
  const { prefs: crushPrefs } = useCrushPreferences();
  const crushEnabled = crushPrefs.data?.enabled;
  const unread = useUnread(true);
  const [pending, setPending] = useState<{ id: string; dm: RemotePush } | null>(null);
  const [retry, setRetry] = useState(0);
  const latestTap = useRef<string | null>(null);

  useEffect(() => {
    const received = N.addNotificationReceivedListener((n) => {
      const dm = remotePayload(n.request);
      if (!dm || dm.recipient_id !== useAccount.getState().userId) return;
      if (dm.type === "social") {
        const me = dm.recipient_id;
        const keys = dm.kind === "event_plan" ? [["event-plans", me], ["event-plan-notices", me]]
          : [["friend-requests", me], ["friends", me], ["crush-list", me]];
        for (const queryKey of keys) void client.invalidateQueries({ queryKey });
        return;
      }
      void client.invalidateQueries({ queryKey: dm.type === "crush_suggestions" ? ["crush-list", dm.recipient_id] : dmKey(dm.recipient_id) });
    });
    const take = (response: N.NotificationResponse | null) => {
      if (!response || response.actionIdentifier !== N.DEFAULT_ACTION_IDENTIFIER) return;
      const r = response.notification.request;
      const dm = remotePayload(r);
      if (!dm || latestTap.current === r.identifier) return;
      latestTap.current = r.identifier;
      setPending({ id: r.identifier, dm });
    };
    const opened = N.addNotificationResponseReceivedListener(take);
    take(N.getLastNotificationResponse());
    return () => { opened.remove(); received.remove(); };
  }, [client]);

  useEffect(() => {
    if (!pending || !ready || !root?.key || !active) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const { dm, id } = pending;
    const clear = () => {
      if (cancelled || latestTap.current !== id) return;
      setPending(null);
      if (N.getLastNotificationResponse()?.notification.request.identifier === id) N.clearLastNotificationResponse();
    };
    const resolve = async () => {
      if (!real || !owner) return; // allow an in-progress sign-in to finish
      if (dm.recipient_id !== owner) { clear(); return; }
      if (!tour) return;
      if (dm.type === "crush_suggestions") {
        void client.invalidateQueries({ queryKey: ["crush-list", owner] });
        router.navigate({ pathname: "/(tabs)/explore", params: { view: "crushes", focus: "", crushList: "1" } });
        clear();
        return;
      }
      if (dm.type === "social" && dm.kind === "request") {
        // Pending requests are listed at the top of the Messages tab.
        void client.invalidateQueries({ queryKey: ["friend-requests", owner] });
        router.navigate("/(tabs)/messages");
        clear();
        return;
      }
      if (dm.type === "social" && dm.kind === "event_plan") {
        router.navigate({ pathname: "/events/plans", params: { plan: dm.subject } });
        clear();
        return;
      }
      const other = dm.other_id;
      try {
        // The server checks the friendship and block again at tap time.
        const rows = await rpcAs(owner, "read_direct_messages", { other, before_id: null, page_size: 1 });
        if (!Array.isArray(rows)) throw new Error("invalid_response");
        if (cancelled || latestTap.current !== id || useAccount.getState().userId !== owner) return;
        router.navigate({ pathname: "/messages/[id]", params: { id: other } });
        clear();
      } catch (e) {
        if (cancelled) return;
        if (inaccessible(e)) clear();
        else timer = setTimeout(() => setRetry((r) => r + 1), 15_000);
      }
    };
    void resolve();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [pending, ready, root?.key, active, real, owner, tour, retry, client]);

  useEffect(() => {
    if (!ready || !active) return;
    if (!real || unread.total !== undefined)
      void N.setBadgeCountAsync(real ? unread.total! : 0).catch(() => undefined);
  }, [ready, active, real, owner, unread.total]);

  useEffect(() => {
    if (!ready || !owner || !active) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = (token?: string) => {
      clearTimeout(timer);
      const social = requestPref.enabled;
      const anyOn = pref.enabled || crushEnabled || social;
      const allKnown = pref.known && requestPref.known && crushEnabled !== undefined;
      void syncNativePush(owner, real ? (anyOn ? true : allKnown ? false : null) : false, token, crushEnabled === true, social).catch(() => {
        if (alive) {
          clearTimeout(timer);
          timer = setTimeout(() => sync(), 60_000);
        }
      });
    };
    sync();
    const remove = onPushNudge(() => sync());
    const rotation = N.addPushTokenListener((token) => {
      if (typeof token.data === "string") sync(token.data);
    });
    return () => { alive = false; clearTimeout(timer); remove(); rotation.remove(); };
  }, [ready, owner, real, active, pref.known, pref.enabled, requestPref.known, requestPref.enabled, crushEnabled, language]);
  return null;
}
