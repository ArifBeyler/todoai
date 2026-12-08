import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// "Profilini tamamla": shown at account connection and invite return for a
// real account that is still missing its optional private details (birth
// year, country). Never forces anything; solo use works without them. Only
// rendered once the local profile is confirmed to belong to the signed-in
// account, so a half-finished account switch can't show the old account's gaps.
import { router } from "expo-router";
import { CalendarBlank, GlobeHemisphereEast } from "phosphor-react-native";
import { useEffect } from "react";
import { StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { useSessionStore } from "@state/useSessionStore";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { loadProfileOwner, useProfileOwner } from "@/src/social/appleAccount";
import { Inset, Paper, Row, frame } from "@/src/ui/frame";
import { missingProfileDetails, profileDetailHref, type MissingDetail } from "./profileModel";

const LABEL: Record<MissingDetail, { label: string; detail: string }> = {
  birthDate: { get label() { return uiText("Doğum tarihi"); }, get detail() { return uiText("Bir kez kaydedilir"); } },
  country: { get label() { return uiText("Ülke"); }, get detail() { return uiText("Yalnızca sende görünür"); } },
};

export function ProfileCompletion({ style }: { style?: StyleProp<ViewStyle> }) {
  useUiLanguage();
  const real = useIsRealAccount();
  const userId = useAccount((a) => a.userId);
  const birthDate = useSessionStore((s) => s.birthDate);
  const countryCode = useSessionStore((s) => s.countryCode);
  // Flips when SocialSync's reconciliation binds the profile to this account;
  // stays hidden (fail closed) while it is pending or retrying after an error.
  const owned = useProfileOwner((o) => !!userId && o.owner === userId);

  useEffect(() => {
    if (real) loadProfileOwner();
  }, [real]);

  const missing = missingProfileDetails({ birthDate, countryCode });
  if (!real || !owned || missing.length === 0) return null;

  return (
    <Paper title={uiText("Profilini tamamla")} style={style}>
      <Text style={s.body}>{uiText("İstersen eksik bilgilerini şimdi ekle. Görevlerin ve karelerin bunlar olmadan da çalışır.")}</Text>
      <Inset>
        {missing.map((m, i) => (
          <Row
            key={m}
            icon={m === "birthDate" ? CalendarBlank : GlobeHemisphereEast}
            label={LABEL[m].label}
            detail={LABEL[m].detail}
            onPress={() => router.push(profileDetailHref(m))}
            accessibilityLabel={uiText("{{v1}} ekle", [LABEL[m].label])}
            last={i === missing.length - 1}
          />
        ))}
      </Inset>
    </Paper>
  );
}

const s = StyleSheet.create({
  body: { color: frame.muted, fontSize: 14, lineHeight: 20, marginBottom: 12 },
});
