import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { StyleSheet, Text, View } from "react-native";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { supabase } from "@/src/services/supabase";
import { useSettingsStore, type Settings } from "@/src/state/useSettingsStore";
import { frame, PillButton } from "@/src/ui/frame";
import { useAccount, useIsRealAccount } from "./account";

type Rule = Settings["requestsFrom"];
const SEGMENTS: { key: Rule; label: string }[] = [
  { key: "everyone", get label() { return uiText("Herkes"); } }, { key: "mutuals", get label() { return uiText("Ortak arkadaş"); } }, { key: "nobody", get label() { return uiText("Kimse"); } },
];

export function RequestPreference() {
  useUiLanguage();
  const real = useIsRealAccount();
  const owner = useAccount((s) => s.userId);
  const ready = useAccount((s) => s.ready);
  const local = useSettingsStore((s) => s.requestsFrom);
  const set = useSettingsStore((s) => s.set);
  if (!ready) return <Text style={s.text}>{uiText("Yükleniyor…")}</Text>;
  return real && owner ? <AccountPreference key={owner} owner={owner} /> : (
    <SegmentedControl segments={SEGMENTS} activeKey={local} onSelect={(k) => set("requestsFrom", k as Rule)} />
  );
}

function AccountPreference({ owner }: { owner: string }) {
  useUiLanguage();
  const client = useQueryClient();
  const key = ["intro-preference", owner] as const;
  const query = useQuery({
    queryKey: key,
    queryFn: async (): Promise<Rule> => {
      const { data, error } = await supabase.from("profile_private")
        .select("requests_from").eq("user_id", owner).single();
      if (error || !data) throw error ?? new Error("missing_profile");
      return data.requests_from === "friends_of_friends" ? "mutuals" : data.requests_from;
    },
  });
  const change = useMutation({
    mutationFn: async (rule: Rule) => {
      const { data, error } = await supabase.from("profile_private")
        .update({ requests_from: rule === "mutuals" ? "friends_of_friends" : rule })
        .eq("user_id", owner).select("user_id").single();
      if (!data || error) throw error ?? new Error("missing_profile");
      return rule;
    },
    onSuccess: (rule) => client.setQueryData(key, rule),
  });
  return (
    <View>
      {query.data ? <View pointerEvents={change.isPending ? "none" : "auto"}>
        <SegmentedControl segments={SEGMENTS} activeKey={query.data}
          onSelect={(k) => { if (!change.isPending) change.mutate(k as Rule); }} />
      </View> : null}
      {query.isPending || change.isPending ? <Text style={s.text}>{change.isPending ? uiText("Kaydediliyor…") : uiText("Yükleniyor…")}</Text> : null}
      {query.isError || change.isError ? (
        <>
          <Text style={s.text} accessibilityLiveRegion="polite">{uiText("İstek tercihin") + " "}{change.isError ? "kaydedilemedi" : uiText("yüklenemedi")}.</Text>
          <PillButton tone="light" label={uiText("Yeniden dene")} onPress={() => {
            if (change.isError && change.variables) change.mutate(change.variables);
            else void query.refetch();
          }} />
        </>
      ) : null}
    </View>
  );
}
const s = StyleSheet.create({ text: { color: frame.muted, fontSize: 14 } });
