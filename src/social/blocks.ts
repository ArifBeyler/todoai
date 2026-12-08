// People this account blocked (Ayarlar → Engellenenler) and unblocking them.
// The server never hands out their user ids: each row carries an opaque key
// that only works for this account (my_blocks / unblock, 20270113).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { nearbyKey, rpcAs, toAvatar } from "@/src/discovery/nearby";
import { portraitFor } from "@/src/explore/people";
import { useAccount, useIsRealAccount } from "./account";

export type Blocked = { key: string; name: string; image: string };
type Row = { block_key: string; name: string; avatar: unknown };

export const blocksKey = (owner: string | null) => ["blocks", owner ?? "none"] as const;

export function useBlocks() {
  const owner = useAccount((s) => s.userId);
  const real = useIsRealAccount();
  return useQuery({
    queryKey: blocksKey(owner),
    enabled: !!owner && real,
    queryFn: async (): Promise<Blocked[]> =>
      ((await rpcAs<Row[]>(owner!, "my_blocks")) ?? []).map((r) => ({
        key: r.block_key,
        name: r.name,
        image: portraitFor(toAvatar(r.avatar, r.name)),
      })),
  });
}

export function useUnblock() {
  const owner = useAccount((s) => s.userId);
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (key: string) => {
      if (!owner) throw new Error("missing_account");
      await rpcAs(owner, "unblock", { p_block_key: key });
    },
    onSuccess: (_result, key) => {
      if (owner !== useAccount.getState().userId) return;
      client.setQueryData<Blocked[]>(blocksKey(owner), (old) => old?.filter((b) => b.key !== key));
      // The person may show up again on the map and among Crush suggestions.
      for (const queryKey of [nearbyKey(owner!), ["crush-list", owner], blocksKey(owner)])
        void client.invalidateQueries({ queryKey });
    },
  });
}
