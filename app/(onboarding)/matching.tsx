import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, TextInput, View } from "react-native";
import { CanvasHeading, CanvasLink, fieldStyle, OnboardingScreen, ProgressDots } from "@/src/components/OnboardingFrame";
import {
  audiences, genders, useMatchPreferences, useSaveMatchPreferences,
  type Audience, type Gender, type MatchPreferences,
} from "@/src/explore/matchingPreferences";
import { continueSetup, setupDots, useSetupGate } from "@/src/onboarding/flow";
import { ChoiceTile } from "@/src/onboarding/SkyStage";
import { ageOnDate } from "@/src/profile/birthDate";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { ownsProfile, useProfileOwner } from "@/src/social/appleAccount";
import { frame, PillButton } from "@/src/ui/frame";
import { useSessionStore } from "@state/useSessionStore";

export default function MatchingScreen() {
  useUiLanguage();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const entry = from === "settings" || from === "crush" ? from : null;
  const gate = useSetupGate("matching", !entry);
  const owner = useAccount(a => a.userId);
  const ready = useAccount(a => a.ready);
  const real = useIsRealAccount();
  const owned = useProfileOwner(s => !!owner && s.owner === owner);
  const age = ageOnDate(useSessionStore(s => s.birthDate));
  const adult = age !== null && age >= 18;
  const preferences = useMatchPreferences(owner, real && owned && adult && !gate);

  function leave() {
    if (!entry) router.push(continueSetup("matching"));
    else if (router.canGoBack()) router.back();
    else if (entry === "settings") router.replace("/settings");
    else router.replace({ pathname: "/(tabs)/explore", params: { view: "crushes" } });
  }

  if (gate === "wait" || !ready) return null;
  if (gate) return <Redirect href={gate} />;
  if (backendEnabled && !real) return <Redirect href="/auth" />;
  if (!adult) return <Redirect href={entry ? "/(tabs)/home" : "/(onboarding)/age"} />;

  if (!real || !owned || !owner || preferences.isPending || preferences.isError) {
    const message = !real ? uiText("Tercihlerini hesabına giriş yaptığında kaydedebilirsin.")
      : preferences.isError ? uiText("Tercihlerin yüklenemedi. Bağlantını kontrol edip tekrar deneyebilirsin.")
      : uiText("Tercihlerin yükleniyor…");
    return <OnboardingScreen scene="sky" footer={<>
      {preferences.isError && <PillButton label={uiText("Tekrar dene")} tone="light" onPress={() => void preferences.refetch()} />}
      <CanvasLink label={entry ? uiText("Geri dön") : uiText("Şimdilik geç")} onPress={leave} />
    </>}>
      <CanvasHeading title={uiText("Crush tercihlerin")} body={message} />
    </OnboardingScreen>;
  }

  return <Editor key={owner} owner={owner} initial={preferences.data} firstRun={!entry} leave={leave} />;
}

function Editor({ owner, initial, firstRun, leave }: {
  owner: string; initial: MatchPreferences | null; firstRun: boolean; leave: () => void;
}) {
  useUiLanguage();
  const [page, setPage] = useState<"gender" | "audience">("gender");
  const [gender, setGender] = useState<Gender | null>(initial?.gender ?? null);
  const [description, setDescription] = useState(initial?.description ?? "");
  const [choices, setChoices] = useState<Audience[]>(initial?.interested_in ?? []);
  const [confirmClear, setConfirmClear] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const running = useRef(false);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const persist = useSaveMatchPreferences(owner);
  const hasGender = gender !== null && (gender !== "self_described" || description.trim().length > 0);

  async function save(value: MatchPreferences | null) {
    if (running.current || !ownsProfile(owner) || useAccount.getState().userId !== owner) return;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      await persist(value);
      if (mounted.current && ownsProfile(owner) && useAccount.getState().userId === owner) leave();
    } catch {
      if (mounted.current) setError(uiText("Tercihlerin güncellenemedi. Tekrar dene."));
    } finally {
      running.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function toggle(choice: Audience) {
    setChoices(old => {
      if (old.includes(choice)) return old.filter(item => item !== choice);
      return choice === "everyone" ? ["everyone"] : [...old.filter(item => item !== "everyone"), choice];
    });
  }

  const identityPage = page === "gender";
  return <OnboardingScreen key={page} scene="sky" keyboard
    top={firstRun ? <ProgressDots {...setupDots("matching")} /> : undefined}
    footer={<>
      {error ? <Text accessibilityLiveRegion="polite" style={s.message}>{error}</Text> : null}
      {confirmClear ? <>
        <Text style={s.message}>{uiText("Tercihlerin silinecek ve Crush önerilerinden çıkacaksın.")}</Text>
        <PillButton tone="light" label={uiText("Tercihlerimi sil")} loading={busy} onPress={() => void save(null)} />
        <CanvasLink label={uiText("Vazgeç")} disabled={busy} onPress={() => setConfirmClear(false)} />
      </> : <>
        <PillButton tone="light" loading={busy} label={identityPage ? uiText("Devam et") : uiText("Tercihleri kaydet")}
          disabled={!hasGender || (!identityPage && !choices.length)}
          onPress={() => {
            if (identityPage) setPage("audience");
            else if (gender && choices.length) void save({
              gender, description: gender === "self_described" ? description.trim() : null, interested_in: choices,
            });
          }} />
        {!identityPage && <CanvasLink label={uiText("Önceki soruya dön")} disabled={busy} onPress={() => setPage("gender")} />}
        <CanvasLink label={firstRun ? uiText("Şimdilik geç") : uiText("Kaydetmeden dön")} disabled={busy} onPress={leave} />
        {identityPage && initial && <CanvasLink label={uiText("Tercihlerimi sil")} onPress={() => setConfirmClear(true)} />}
      </>}
    </>}>
    <CanvasHeading title={identityPage ? uiText("Kendini nasıl tanımlarsın?") : uiText("Crush’ta kimlerle tanışmak istersin?")}
      body={identityPage ? uiText("Yanıtların sana özel. Crush önerilerinde karşılıklı tercihleri dikkate alırız.")
        : uiText("Birden fazla seçim yapabilirsin. Bu tercihleri daha sonra Ayarlar’dan değiştirebilirsin.")} />
    <View style={s.options}>
      {identityPage ? <>
        {(Object.keys(genders) as Gender[]).map(id => <ChoiceTile key={id} role="radio" label={uiText(genders[id])}
          disabled={busy || confirmClear} selected={gender === id} onPress={() => setGender(id)} />)}
        {gender === "self_described" && <TextInput accessibilityLabel={uiText("Kendi tanımın")} maxLength={80}
          editable={!busy && !confirmClear} value={description} onChangeText={setDescription}
          style={fieldStyle} placeholderTextColor={frame.muted} placeholder={uiText("Kendi tanımın")} />}
        {(gender === "self_described" || gender === "undisclosed") && (
          <Text style={s.message}>{uiText("Bu seçimle yalnızca “Herkesle” seçen kişilerle eşleşebilirsin.")}</Text>
        )}
      </> : (Object.keys(audiences) as Audience[]).map(id => <ChoiceTile key={id} label={uiText(audiences[id])}
        selected={choices.includes(id)} disabled={busy} onPress={() => toggle(id)} />)}
    </View>
  </OnboardingScreen>;
}

const s = StyleSheet.create({
  options: { gap: 8, paddingHorizontal: 16 },
  message: { color: frame.onCanvas, textAlign: "center", paddingVertical: 4 },
});
