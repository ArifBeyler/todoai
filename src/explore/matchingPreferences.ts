import { useQuery, useQueryClient } from "@tanstack/react-query";
import { rpcAs } from "@/src/discovery/nearby";
import { useAccount } from "@/src/social/account";

export const genders = {
  woman: "Kadın",
  man: "Erkek",
  nonbinary: "Non-binary",
  self_described: "Kendi tanımımı yaz",
  undisclosed: "Belirtmek istemiyorum",
} as const;

export const audiences = {
  woman: "Kadınlarla",
  man: "Erkeklerle",
  nonbinary: "Non-binary kişilerle",
  everyone: "Herkesle",
} as const;

export type Gender = keyof typeof genders;
export type Audience = keyof typeof audiences;
export type MatchPreferences = {
  gender: Gender;
  description: string | null;
  interested_in: Audience[];
};

const matchKey = (owner: string | null) => ["crush-match-preferences", owner] as const;

export function useMatchPreferences(owner: string | null, enabled: boolean) {
  return useQuery({
    queryKey: matchKey(owner),
    enabled: Boolean(owner) && enabled,
    gcTime: 0,
    retry: false,
    queryFn: () => rpcAs<MatchPreferences>(owner!, "crush_get_match_preferences"),
  });
}

export function useSaveMatchPreferences(owner: string) {
  const client = useQueryClient();
  return async (value: MatchPreferences | null) => {
    await rpcAs(owner, "crush_set_match_preferences", {
      p_gender: value?.gender ?? null,
      p_description: value?.description ?? null,
      p_interested_in: value?.interested_in ?? null,
    });
    if (useAccount.getState().userId !== owner) return;
    const key = matchKey(owner);
    await client.cancelQueries({ queryKey: key });
    if (useAccount.getState().userId !== owner) return;
    client.setQueryData(key, value);
    await Promise.all([
      client.resetQueries({ queryKey: ["crush-list", owner] }),
      client.invalidateQueries({ queryKey: ["crush-preferences", owner] }),
    ]);
  };
}
