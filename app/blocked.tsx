// Ayarlar → Engellenenler: everyone this account blocked, with a way back.
import { Image, StyleSheet, Text, View } from "react-native";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useIsRealAccount } from "@/src/social/account";
import { useBlocks, useUnblock } from "@/src/social/blocks";
import { FrameScreen, Paper, PillButton, frame } from "@/src/ui/frame";

export default function BlockedScreen() {
  useUiLanguage();
  const real = useIsRealAccount();
  const blocks = useBlocks();
  const unblock = useUnblock();
  const people = blocks.data ?? [];

  return (
    <FrameScreen title={uiText("Engellenenler")} back>
      <Paper style={s.paper}>
        <Text style={s.note}>
          {uiText("Engellediğin kişiler seni haritada, önerilerde, etkinliklerde ve oyun davetlerinde görmez; sen de onları görmezsin. Engeli kaldırmak arkadaşlığı geri getirmez.")}
        </Text>
      </Paper>

      {!real ? (
        <Paper style={s.paper}><Text style={s.note}>{uiText("Engelleme, bağlı hesaplarda kullanılır.")}</Text></Paper>
      ) : blocks.isError ? (
        <Paper style={s.paper}>
          <Text style={s.note} accessibilityLiveRegion="polite">{uiText("Liste yüklenemedi. Bağlantını kontrol edip tekrar dene.")}</Text>
          <View style={s.gap}><PillButton tone="light" label={uiText("Tekrar dene")} onPress={() => void blocks.refetch()} /></View>
        </Paper>
      ) : blocks.isPending ? (
        <Paper style={s.paper}><Text style={s.note}>{uiText("Yükleniyor…")}</Text></Paper>
      ) : !people.length ? (
        <Paper style={s.paper}><Text style={s.note}>{uiText("Engellediğin kimse yok.")}</Text></Paper>
      ) : (
        people.map((person) => (
          <Paper key={person.key} style={[s.paper, s.row]}>
            <Image source={{ uri: person.image }} style={s.avatar} accessibilityIgnoresInvertColors />
            <Text style={s.name} numberOfLines={1}>{person.name}</Text>
            <PillButton
              tone="light"
              label={uiText("Engeli kaldır")}
              loading={unblock.isPending && unblock.variables === person.key}
              disabled={unblock.isPending}
              onPress={() => unblock.mutate(person.key)}
            />
          </Paper>
        ))
      )}
      {unblock.isError ? (
        <Text style={s.error} accessibilityLiveRegion="polite">{uiText("Engel kaldırılamadı. Bağlantını kontrol edip tekrar dene.")}</Text>
      ) : null}
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  paper: { padding: 14, marginBottom: 10 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  gap: { marginTop: 10 },
  avatar: { width: 44, height: 44, borderRadius: 22 },
  name: { flex: 1, fontSize: 16, fontWeight: "700", color: frame.ink },
  note: { fontSize: 14, lineHeight: 20, color: frame.inkSoft },
  error: { fontSize: 14, color: frame.danger, paddingHorizontal: 14 },
});
