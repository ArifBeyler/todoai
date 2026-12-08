import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { AppState, Platform } from "react-native";
import { rpcAs } from "@/src/discovery/nearby";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { dmKey, isPeer } from "./direct";

export const unreadKey = (owner: string) => [...dmKey(owner), "unread"] as const;
type Count = { other_id: string; unread_count: number };

export function useActiveApp() {
  const active = () => Platform.OS === "web" && typeof document !== "undefined"
    ? document.visibilityState !== "hidden"
    : AppState.currentState === "active";
  const [value, setValue] = useState(active);
  useEffect(() => {
    const change = () => setValue(active());
    const sub = AppState.addEventListener("change", change);
    if (Platform.OS === "web" && typeof document !== "undefined") document.addEventListener("visibilitychange", change);
    change();
    return () => {
      sub.remove();
      if (Platform.OS === "web" && typeof document !== "undefined") document.removeEventListener("visibilitychange", change);
    };
  }, []);
  return value;
}

export function useUnread(poll = false) {
  const owner = useAccount((a) => a.userId);
  const real = useIsRealAccount();
  const active = useActiveApp();
  const query = useQuery({
    queryKey: unreadKey(owner ?? "none"), enabled: real && !!owner && active,
    queryFn: async () => {
      const rows = await rpcAs<Count[]>(owner!, "dm_unread_counts");
      if (!Array.isArray(rows)) throw new Error("invalid_counts");
      return Object.fromEntries(rows.filter((r) => isPeer(r.other_id) && Number.isSafeInteger(r.unread_count) && r.unread_count > 0)
        .map((r) => [r.other_id, r.unread_count])) as Record<string, number>;
    },
    retry: false, staleTime: 4000, refetchInterval: active && poll ? 10_000 : false,
  });
  const counts = real && !query.isError ? query.data : undefined;
  return { counts, total: counts && Object.values(counts).reduce((a, b) => a + b, 0) };
}
