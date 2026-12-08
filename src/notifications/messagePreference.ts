import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { useSettingsStore } from "@/src/state/useSettingsStore";

export function useMessagePreference() {
  const owner = useAccount((a) => a.userId);
  const real = useIsRealAccount();
  const local = useSettingsStore((s) => s.notifyMessages);
  const key = ["dm-push-preference", owner] as const;
  const client = useQueryClient();
  const query = useQuery({
    queryKey: key, enabled: real && !!owner, staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("profile_private")
        .select("notify_messages").eq("user_id", owner!).single();
      if (error || !data || typeof data.notify_messages !== "boolean") throw error ?? new Error("invalid_preference");
      return data.notify_messages;
    },
  });
  const change = useMutation({
    mutationFn: async (enabled: boolean) => {
      if (real) {
        const { data, error } = await supabase.from("profile_private").update({ notify_messages: enabled })
          .eq("user_id", owner!).select("user_id").single();
        if (error || !data) throw error ?? new Error("not_saved");
      }
      return enabled;
    },
    onSuccess: (enabled) => {
      if (useAccount.getState().userId !== owner) return;
      useSettingsStore.getState().set("notifyMessages", enabled);
      if (real) client.setQueryData(key, enabled);
    },
  });
  return { enabled: real ? local && query.data === true : local, known: !real || typeof query.data === "boolean",
    failed: real && query.isError, retry: query.refetch, saving: change.isPending,
    saveFailed: change.isError, set: change.mutate };
}
