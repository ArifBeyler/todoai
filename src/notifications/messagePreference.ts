import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { useSettingsStore } from "@/src/state/useSettingsStore";

// An account-level push preference stored in profile_private (the server
// checks it again before each push) and mirrored in the local settings store.
type Pref = { column: "notify_messages" | "notify_requests"; local: "notifyMessages" | "notifyRequests" };

function usePushPreference({ column, local: localKey }: Pref) {
  const owner = useAccount((a) => a.userId);
  const real = useIsRealAccount();
  const local = useSettingsStore((s) => s[localKey]);
  const key = ["push-preference", column, owner] as const;
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key, enabled: real && !!owner, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profile_private")
        .select(column).eq("user_id", owner!).single();
      const value = (data as Record<string, unknown> | null)?.[column];
      if (error || typeof value !== "boolean") throw error ?? new Error("invalid_preference");
      return value;
    },
  });
  const change = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (real) {
        const { data, error } = await supabase.from("profile_private").update({ [column]: enabled })
          .eq("user_id", owner!).select("user_id").single();
        if (error || !data) throw error ?? new Error("not_saved");
      }
      return enabled;
    },
    onSuccess: (enabled) => {
      if (useAccount.getState().userId !== owner) return;
      useSettingsStore.getState().set(localKey, enabled);
      if (real) client.setQueryData(key, enabled);
    },
  });
  return { enabled: real ? local && query.data === true : local, known: !real || typeof query.data === "boolean",
    failed: real && query.isError, retry: query.refetch, saving: change.isPending,
    saveFailed: change.isError, set: change.mutate };
}

export const useMessagePreference = () => usePushPreference({ column: "notify_messages", local: "notifyMessages" });

/** Requests to connect, accepted requests and event joins. */
export const useRequestPreference = () => usePushPreference({ column: "notify_requests", local: "notifyRequests" });
