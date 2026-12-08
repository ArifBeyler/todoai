import { Redirect, router, useLocalSearchParams } from "expo-router";
import { Text } from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { LIVE_EVENT, liveEventsEnabled, useLiveEvents } from "@/src/discovery/liveEvents";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { isPeer } from "@/src/messages/direct";
import { FrameScreen, Paper, PillButton, frameText } from "@/src/ui/frame";

export default function EventInvite() {
  useUiLanguage();
  const { event } = useLocalSearchParams<{ event?: string }>();
  const focused = useIsFocused();
  const valid = liveEventsEnabled && isPeer(event);
  const live = useLiveEvents(valid && focused);
  const selected = valid ? LIVE_EVENT + event : "";
  if (valid && live.state === "ok" && live.has(selected)) {
    return <Redirect href={{ pathname: "/(tabs)/explore", params: { view: "events", focus: selected } }} />;
  }
  const needsAccount = valid && (live.state === "not_signed_in" || live.state === "not_real_account");
  const loading = valid && !live.settled && !live.error;
  return <FrameScreen title={uiText("Etkinlik daveti")}>
    <Paper>
      <Text accessibilityLiveRegion="polite" style={frameText.body}>
        {loading ? uiText("Etkinlikler yükleniyor…") : needsAccount
          ? uiText("Etkinlikleri görmek, katılmak ve etkinlik açmak için hesabını bağla.")
          : live.error ?? uiText("Bu etkinlik artık açık olmayabilir veya hesabının görebildiği etkinlikler arasında olmayabilir.")}
      </Text>
      {needsAccount && <PillButton label={uiText("Hesabını bağla")} onPress={() => router.push("/account")} />}
      {live.error && <PillButton label={uiText("Tekrar dene")} onPress={live.refresh} />}
      <PillButton label={uiText("Etkinliklere dön")} onPress={() => router.replace({ pathname: "/(tabs)/explore", params: { view: "events" } })} />
    </Paper>
  </FrameScreen>;
}
