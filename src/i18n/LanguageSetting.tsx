import { useState } from "react";
import { Text, View } from "react-native";
import { useTranslation } from "react-i18next";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { frame } from "@/src/ui/frame";
import { selectLanguage } from "./config";

export function LanguageSetting() {
  const { i18n } = useTranslation();
  const [failed, setFailed] = useState(false);
  const tr = i18n.language === "tr";
  return <View style={{ padding: 14, gap: 8 }}>
    <Text style={{ color: frame.ink, fontWeight: "600" }}>{tr ? "Uygulama dili" : "App language"}</Text>
    <SegmentedControl activeKey={i18n.language} segments={[{ key: "tr", label: "Türkçe" }, { key: "en", label: "English" }]}
      onSelect={key => {
        setFailed(false);
        if (key === "en" || key === "tr") void selectLanguage(key).catch(() => setFailed(true));
      }} />
    {failed && <Text accessibilityRole="alert">{tr ? "Dil kaydedilemedi. Tekrar dene." : "Couldn’t save your language. Try again."}</Text>}
  </View>;
}
