import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Paper, PillButton, frame } from "@/src/ui/frame";
import { useAccount, useIsRealAccount } from "./account";
import { openThread } from "@/src/messages/direct";
import { IntroControls } from "./IntroControls";
import { useFriendRequests, type IntroAction } from "./introductions";

export function RequestInbox() {
  useUiLanguage();
  const real = useIsRealAccount();
  const owner = useAccount((s) => s.userId);
  return real && owner ? <Inbox key={owner} /> : null;
}

const ACK: Partial<Record<IntroAction, string>> = {
  get accept() { return uiText("Tanışma isteği kabul edildi."); }, get decline() { return uiText("İstek reddedildi."); }, get cancel() { return uiText("İstek geri çekildi."); },
  get block() { return uiText("Kişi engellendi."); }, get report() { return uiText("Bildirim gönderildi ve kişi engellendi."); },
};

function Inbox() {
  useUiLanguage();
  const { data = [], isPending, isFetching, isError, refetch } = useFriendRequests();
  const [note, setNote] = useState("");
  useFocusEffect(useCallback(() => { void refetch({ cancelRefetch: false }); }, [refetch]));
  return (
    <Paper title={uiText("Tanışma istekleri")} style={s.paper}>
      {isPending ? <Text style={s.body}>{uiText("İstekler yükleniyor…")}</Text> : null}
      {isError ? <Text style={s.body}>{uiText("İstekler yüklenemedi.")}</Text> : null}
      {!isPending && !isError && !data.length ? <Text style={s.body}>{uiText("Bekleyen tanışma isteğin yok.")}</Text> : null}
      {data.map((p) => (
        <View key={p.id} style={s.row}>
          <View style={s.person}>
            <Image source={{ uri: p.image }} style={s.avatar} />
            <View style={s.meta}>
              <Text style={s.name}>{p.name}</Text>
              <Text style={s.body}>{p.incoming ? uiText("Seninle tanışmak istiyor") : uiText("Gönderdiğin istek yanıt bekliyor")}</Text>
            </View>
          </View>
          <IntroControls name={p.name} target={{ kind: "relationship", id: p.id }}
            primary={p.incoming ? { label: uiText("Kabul et"), action: "accept" } : undefined}
            secondary={p.incoming ? { label: uiText("Reddet"), action: "decline" } : { label: uiText("İsteği geri çek"), action: "cancel" }}
            onDone={(a) => {
              if (a === "accept") openThread(p.id);
              else setNote(ACK[a] ?? "");
            }} />
        </View>
      ))}
      {note ? <Text style={s.body} accessibilityLiveRegion="polite">{note}</Text> : null}
      <View style={s.footer}>
        <PillButton tone="light" label={uiText("İstekleri yenile")} loading={isFetching} onPress={() => void refetch()} />
        <Pressable style={s.link} accessibilityRole="button" onPress={() => router.push("/invite")}>
          <Text style={s.name}>{uiText("Arkadaşlarım")}</Text>
        </Pressable>
      </View>
    </Paper>
  );
}

const s = StyleSheet.create({
  paper: { marginBottom: 8 },
  row: { padding: 12, marginBottom: 6, backgroundColor: frame.paperRaised, borderRadius: frame.radiusInner },
  person: { flexDirection: "row", gap: 10, alignItems: "center" },
  avatar: { width: 46, height: 46, borderRadius: 13 },
  meta: { flex: 1 },
  name: { fontSize: 15, fontWeight: "700", color: frame.ink },
  body: { fontSize: 14, color: frame.muted, lineHeight: 19 },
  footer: { marginTop: 8, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 12 },
  link: { minHeight: 44, justifyContent: "center" },
});
