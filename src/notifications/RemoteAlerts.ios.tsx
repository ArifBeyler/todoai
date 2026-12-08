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
import { remotePayload, type CrushPush, type DmPush } from "./pushPayload";
import { onPushNudge, syncNativePush } from "./dmPush";
import { useCrushPreferences } from "@/src/explore/crushPreferences";
import { useMessagePreference } from "./messagePreference";

// Foreground message arrivals update the inbox and open chat. Only a tap on
// an OS notification navigates. No message text is put on a foreground banner.
N.setNotificationHandler({ handleNotification: async (notification) => {
  const trigger = notification.request.trigger;
  const local = !trigger || !("type" in trigger) || trigger.type !== "push";
  const incoming = remotePayload(notification.request);
  const crush = incoming?.type === "crush_suggestions" && incoming.recipient_id === useAccount.getState().userId;
  return { shouldShowBanner: local || crush, shouldShowList: local || crush, shouldPlaySound: false, shouldSetBadge: false };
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
  const { prefs: crushPrefs } = useCrushPreferences();
  const crushEnabled = crushPrefs.data?.enabled;
  const unread = useUnread(true);
  const [pending, setPending] = useState<{ id: string; dm: DmPush | CrushPush } | null>(null);
  const [retry, setRetry] = useState(0);
  const latestTap = useRef<string | null>(null);

  useEffect(() => {
    const received = N.addNotificationReceivedListener((n) => {
      const dm = remotePayload(n.request);
      if (dm && dm.recipient_id === useAccount.getState().userId)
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
      try {
        // The server checks the friendship and block again at tap time.
        const rows = await rpcAs(owner, "read_direct_messages", { other: dm.other_id, before_id: null, page_size: 1 });
        if (!Array.isArray(rows)) throw new Error("invalid_response");
        if (cancelled || latestTap.current !== id || useAccount.getState().userId !== owner) return;
        router.navigate({ pathname: "/messages/[id]", params: { id: dm.other_id } });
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
      void syncNativePush(owner, real ? (pref.enabled || crushEnabled ? true : pref.known && crushEnabled !== undefined ? false : null) : false, token, crushEnabled === true).catch(() => {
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
  }, [ready, owner, real, active, pref.known, pref.enabled, crushEnabled, language]);
  return null;
}
