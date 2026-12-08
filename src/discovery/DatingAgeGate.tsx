import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import type { ReactNode } from "react";
import { router } from "expo-router";
import { Text } from "react-native";
import { useProfileAge } from "@/src/profile/useProfileAge";
import { profileDetailHref } from "@/src/profile/profileModel";
import { FrameScreen, Paper, PillButton, frameText, TAB_SCROLL_PADDING } from "@/src/ui/frame";

export function DatingAgeGate({ title, children }: { title: string; children: ReactNode }) {
  useUiLanguage();
  const { age, pending } = useProfileAge();
  if (age != null && age >= 18) return <>{children}</>;
  return (
    <FrameScreen title={title} bottomPadding={TAB_SCROLL_PADDING}>
      <Paper title={pending ? uiText("Profilin yükleniyor…") : uiText("Tanışma için 18+")}>
        <Text style={frameText.body}>{pending ? uiText("Hesap bilgilerinin yüklenmesi bekleniyor.")
          : age == null ? uiText("Tanışmak için doğum tarihini ekle. Profilinde yalnızca yaşın görünür.")
          : uiText("18 yaşını doldurduğunda tanışmaya katılabilirsin. Bu arada görevlerini ve günlüğünü kullanabilirsin.")}</Text>
        {!pending && age == null && <PillButton label={uiText("Doğum tarihini ekle")} onPress={() => router.push(profileDetailHref("birthDate"))} />}
      </Paper>
    </FrameScreen>
  );
}
