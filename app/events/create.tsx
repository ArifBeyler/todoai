import { Redirect, router } from "expo-router";
import { DatingAgeGate } from "@/src/discovery/DatingAgeGate";
import { LiveEventForm } from "@/src/discovery/LiveEventForm";
import {
  liveEventsEnabled,
  useCreateLiveEvent,
} from "@/src/discovery/liveEvents";
import { cellOfArea } from "@/src/discovery/nearbyLocation";
import { displayArea, useNearArea } from "@/src/location/nearby";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useIsRealAccount } from "@/src/social/account";

export default function CreateFromHome() {
  useUiLanguage();
  return (
    <DatingAgeGate title={uiText("Etkinlik oluştur")}>
      <Composer />
    </DatingAgeGate>
  );
}

function Composer() {
  const real = useIsRealAccount();
  const area = useNearArea();
  const create = useCreateLiveEvent(area ? cellOfArea(area) : null);
  if (!liveEventsEnabled || !real || !area)
    return (
      <Redirect
        href={{ pathname: "/(tabs)/explore", params: { view: "events" } }}
      />
    );
  return (
    <LiveEventForm
      areaLabel={displayArea(area.label)}
      busy={create.busy}
      error={create.error}
      onClose={() =>
        router.canGoBack() ? router.back() : router.replace("/(tabs)/home")
      }
      onSubmit={async (draft) => {
        const selection = await create.create(draft);
        if (selection !== undefined)
          router.replace({
            pathname: "/(tabs)/explore",
            params: { view: "events", focus: selection ?? "" },
          });
      }}
    />
  );
}
