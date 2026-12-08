import { router, type Href } from "expo-router";
import {
  IdentificationCard,
  Trophy,
  Detective,
  Lightning,
} from "phosphor-react-native";
import { Text, View, StyleSheet } from "react-native";
import { FrameScreen, PillButton, frame } from "@/src/ui/frame";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
export default function Games() {
  useUiLanguage();
  return (
    <FrameScreen title={uiText("Oyunlar")} back>
      <View style={s.card}>
        <IdentificationCard size={54} weight="duotone" color={frame.ink} />
        <Text style={s.meta}>{uiText("2 kişi · 6 tur")}</Text>
        <Text style={s.title}>{uiText("Ben Kimim?")}</Text>
        <Text style={s.body}>
          {uiText(
            "Biriniz ipucu verir, diğeriniz gizli karakteri tahmin eder. Her turda roller değişir.",
          )}
        </Text>
        <PillButton
          label={uiText("Oyna")}
          onPress={() => router.push("/games/who" as Href)}
        />
      </View>
      <View style={[s.card, { backgroundColor: frame.paper, marginTop: 0 }]}>
        <Trophy size={48} weight="duotone" color={frame.ink} />
        <Text style={s.meta}>{uiText("2 kişi · 10 bardak")}</Text>
        <Text style={s.title}>{uiText("Bardak Atışı")}</Text>
        <Text style={s.body}>
          {uiText("Topu masadan sektir, kırmızı bardaklara sok.")}
        </Text>
        <PillButton
          label={uiText("Bardak Atışı oyna")}
          onPress={() => router.push("/games/cups" as Href)}
        />
      </View>
      <View style={[s.card, { backgroundColor: "#DBD6F2", marginTop: 0 }]}>
        <Detective size={48} weight="duotone" color={frame.ink} />
        <Text style={s.meta}>{uiText("3–6 kişi")}</Text>
        <Text style={s.title}>{uiText("Farklı Kelime")}</Text>
        <Text style={s.body}>
          {uiText("İpuçlarını dinle, farklı kelimeyi alanı bul.")}
        </Text>
        <PillButton
          label={uiText("Farklı Kelime oyna")}
          onPress={() => router.push("/games/odd" as Href)}
        />
      </View>
      <View style={[s.card, { backgroundColor: "#FAC7AB", marginTop: 0 }]}>
        <Lightning size={48} weight="duotone" color={frame.ink} />
        <Text style={s.meta}>{uiText("2 kişi · 6 tur")}</Text>
        <Text style={s.title}>{uiText("Doğruluk mu Cesaret mi?")}</Text>
        <Text style={s.body}>
          {uiText("Bir soru yanıtla ya da küçük bir meydan okumayı kabul et.")}
        </Text>
        <PillButton
          label={uiText("Oyuna gir")}
          onPress={() => router.push("/games/truth" as Href)}
        />
      </View>
    </FrameScreen>
  );
}
const s = StyleSheet.create({
  card: {
    margin: 16,
    padding: 24,
    gap: 14,
    borderRadius: 28,
    backgroundColor: frame.accent,
  },
  meta: { color: frame.accentInk, fontWeight: "700" },
  title: { fontSize: 34, fontWeight: "800", color: frame.ink },
  body: { fontSize: 16, lineHeight: 22, color: frame.inkSoft },
});
