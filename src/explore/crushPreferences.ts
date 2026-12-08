import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { rpcAs, RpcError } from "@/src/discovery/nearby";
import { useAccount, useIsRealAccount } from "@/src/social/account";

type Preferences = { enabled: boolean; answers: Record<string, number> };
type Candidate = { card_key?: string; name: string; years: number; avatar: unknown; reason: string; choice: number };

export function useCrushPreferences() {
  const owner = useAccount(a => a.userId);
  const real = useIsRealAccount();
  const prefs = useQuery({
    queryKey: ["crush-preferences", owner],
    enabled: real,
    queryFn: async () => {
      const result = await rpcAs<Preferences>(owner!, "crush_my_preferences");
      if (!result) throw new Error("missing_preferences");
      return result;
    },
  });
  return { owner, real, prefs };
}

export function useCrushAction(owner: string | null, fn: "crush_save_answer" | "crush_set_visibility") {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (args: Record<string, unknown>) => rpcAs(owner!, fn, args),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["crush-preferences", owner] }),
        client.invalidateQueries({ queryKey: ["crush-list", owner] }),
      ]);
    },
  });
}

export function useCrushList(owner: string | null, enabled: boolean) {
  return useQuery({
    queryKey: ["crush-list", owner], enabled,
    refetchOnMount: "always",
    queryFn: async () => {
      try {
        return (await rpcAs<Candidate[]>(owner!, "crush_request_cards")) ?? [];
      } catch (error) {
        // Older pilot servers can still display read-only suggestions.
        if (!(error instanceof RpcError && error.reason?.includes("Could not find the function public.crush_request_cards"))) throw error;
        return (await rpcAs<Candidate[]>(owner!, "crush_suggestions")) ?? [];
      }
    },
  });
}

export function useRequestCrush(owner: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (cardKey: string) => {
      if (!owner) throw new Error("missing_account");
      return rpcAs<string>(owner, "request_crush", { card_key: cardKey });
    },
    onSuccess: (_result, cardKey) => {
      if (owner !== useAccount.getState().userId) return;
      client.setQueryData<Candidate[]>(["crush-list", owner], cards => cards?.filter(card => card.card_key !== cardKey));
      void client.invalidateQueries({ queryKey: ["friend-requests", owner] });
      void client.invalidateQueries({ queryKey: ["crush-list", owner] });
    },
  });
}
