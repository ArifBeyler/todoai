import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import { Image, Keyboard, StyleSheet, Text, TextInput, View } from "react-native";
import { useSessionStore } from "@state/useSessionStore";
import { nearbyKey, rpcAs, RpcError } from "@/src/discovery/nearby";
import { ageOnDate, displayAge } from "@/src/profile/birthDate";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount, useIsRealAccount } from "@/src/social/account";
import { ownsProfile, readServerPrivate, useProfileOwner } from "@/src/social/appleAccount";
import { Caption, frame, frameText, Paper, PillButton } from "@/src/ui/frame";
import { CanvasHeading, CanvasLink, fieldStyle, OnboardingScreen, ProgressDots } from "@/src/components/OnboardingFrame";
import { continueSetup, isEntry, returnTo, setupDots, useDraftKey, useSameAccount, type EntryFrom } from "@/src/onboarding/flow";
import { NAME_MAX } from "@/src/profile/profileModel";
import { defaultAvatar, renderPortrait } from "@/src/pixel/scene";
import { Enter } from "@/src/onboarding/Enter";
import { Eye, House, LockSimple, MapPin, type Icon } from "phosphor-react-native";

const formatDate = (iso: string) => new Date(iso + "T00:00:00Z").toLocaleDateString(appLocale(), {
  day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
});

function Fact({ icon: I, text }: { icon: Icon; text: string }) {
  useUiLanguage();
  return (
    <View style={s.fact}>
      <View style={s.factIcon}><I size={16} color={frame.inkSoft} weight="bold" /></View>
      <Text style={s.factText}>{text}</Text>
    </View>
  );
}

export default function AgeScreen() {
  useUiLanguage();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const key = useDraftKey();
  const ready = useAccount(s => s.ready);
  const real = useIsRealAccount();
  if (backendEnabled && !ready) return null;
  if (backendEnabled && !real) return <Redirect href="/auth" />;
  return <AgeStep key={key} entry={isEntry(from) ? from : null} />;
}

function AgeStep({ entry }: { entry: EntryFrom | null }) {
  useUiLanguage();
  const saved = useSessionStore(s => s.birthDate);
  const profileName = useSessionStore(s => s.profileName);
  const avatar = useSessionStore(s => s.pixelAvatar);
  const portrait = useMemo(() => renderPortrait(avatar ?? defaultAvatar), [avatar]);
  const [name, setName] = useState(profileName);
  const userId = useAccount(a => a.userId);
  const anonymous = useAccount(a => a.isAnonymous);
  const owned = useProfileOwner(o => o.owner === userId);
  const pending = backendEnabled && (!userId || anonymous || !owned);
  const legacy = useSessionStore(s => s.birthYearConfirmed ? s.birthYear : null);
  const sameAccount = useSameAccount();
  const query = useQueryClient();
  const [day, setDay] = useState("");
  const [month, setMonth] = useState("");
  const [year, setYear] = useState(!pending && legacy ? String(legacy) : "");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const writing = useRef(false);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  const dayField = useRef<TextInput>(null);
  const monthField = useRef<TextInput>(null);
  const yearField = useRef<TextInput>(null);
  const yearValue = !pending && legacy ? String(legacy) : year;
  const iso = `${yearValue}-${month.padStart(2,"0")}-${day.padStart(2,"0")}`;
  const complete = Boolean(day && month && yearValue.length === 4);
  const age = complete ? ageOnDate(iso) : null;
  const invalid = complete && (age == null || age < 13);
  const missingName = !entry && !name.trim();
  const leave = () => {
    if (!sameAccount() || missingName) return;
    if (entry) returnTo(entry);
    else {
      useSessionStore.getState().setProfileName(name.trim());
      router.push(continueSetup("age"));
    }
  };
  const top = entry ? undefined : <ProgressDots {...setupDots("age")} />;
  const save = async () => {
    if (writing.current || !complete || invalid || missingName || !sameAccount() || pending) return;
    writing.current = true;
    setBusy(true);
    setError("");
    try {
      if (backendEnabled) {
        if (!userId || !ownsProfile(userId)) return;
        await rpcAs(userId, "set_birth_date", { dob: iso });
        if (!sameAccount() || !ownsProfile(userId)) return;
      }
      useSessionStore.getState().applyServerPrivate({ birthDate: iso, birthYear: Number(yearValue) });
      if (userId) void query.invalidateQueries({ queryKey: nearbyKey(userId) });
      if (mounted.current) leave();
    } catch (e) {
      if (!sameAccount() || !mounted.current) return;
      if (userId && e instanceof RpcError && e.reason?.includes("birth_date_already_set")) {
        const existing = await readServerPrivate(userId).catch(() => null);
        if (!sameAccount() || !mounted.current) return;
        if (existing?.birthDate && ownsProfile(userId)) {
          useSessionStore.getState().applyServerPrivate(existing);
          leave();
          return;
        }
      }
      setError(e instanceof RpcError && e.reason?.includes("birth_year_mismatch")
        ? uiText("Yıl önceki kaydınla uyuşmuyor. Kayıtlı yılını kontrol et.")
        : uiText("Doğum tarihin kaydedilemedi. Bağlantını kontrol edip yeniden dene."));
    } finally {
      writing.current = false;
      if (mounted.current) setBusy(false);
    }
  };
  const confirm = () => {
    if (pending || busy || missingName || !complete || invalid) return;
    Keyboard.dismiss();
    setConfirming(true);
    setError("");
  };
  const identity = (label: string) => (
    <View style={s.preview}
      accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Image source={{ uri: portrait }} style={s.portrait} />
      <View style={s.identity}>
        <Text style={s.previewLabel}>{label}</Text>
        <Text numberOfLines={1} style={s.previewName}>{name.trim() || uiText("Adın")}</Text>
      </View>
    </View>
  );
  const nameField = !entry && (
    <>
      {identity(uiText("Profil önizlemesi"))}
      <Caption>{uiText("Takma ad")}</Caption>
      <TextInput value={name} onChangeText={setName} placeholder={uiText("Örn. Deniz")}
        autoCapitalize="words" maxLength={NAME_MAX} returnKeyType={saved ? "done" : "next"} blurOnSubmit={Boolean(saved)}
        onSubmitEditing={() => { if (!saved) dayField.current?.focus(); }}
        accessibilityLabel={uiText("Takma ad")} placeholderTextColor={frame.faint}
        style={[fieldStyle, s.name]} />
    </>
  );
  const summary = (
    <Enter active={confirming} kind="timing" from={{ y: 12 }}>
      {!entry && identity("Profilin")}
      <View style={s.summary} accessible
        accessibilityLabel={uiText("Doğum tarihin {{v1}}, {{v2}}", [formatDate(iso), displayAge(iso) ?? ""])}>
        <View style={s.summaryText}>
          <Caption style={s.flush}>{uiText("Doğum tarihin")}</Caption>
          <Text style={s.summaryDate}>{formatDate(iso)}</Text>
        </View>
        <View style={s.ageChip}><Text style={s.ageChipText}>{displayAge(iso)}</Text></View>
      </View>
      <View style={s.facts}>
        <Fact icon={Eye} text={uiText("Profilinde yalnızca yaşın görünür.")} />
        <Fact icon={LockSimple} text={uiText("Bir kez kaydedilir, sonra değiştirilemez.")} />
        {age != null && age < 18
          ? <Fact icon={House} text={uiText("18 yaşından küçükken tanışma ve etkinlikler kapalı kalır. Karelerin ve arkadaşların seninle.")} />
          : <Fact icon={MapPin} text={uiText("Tanışma ve yakındaki etkinlikler sana açık olur.")} />}
      </View>
    </Enter>
  );
  return (
    <OnboardingScreen scene="sky" keyboard top={top} footer={<>
      <PillButton tone="light" loading={busy}
        disabled={pending || busy || missingName || (!saved && (!complete || invalid))}
        label={saved && entry ? uiText("Tamam") : confirming && !saved ? uiText("Evet, kaydet") : uiText("Devam et")}
        onPress={saved ? leave : confirming ? save : confirm} />
      {!busy && !saved && (confirming || entry) && <CanvasLink label={confirming ? uiText("Düzelt") : uiText("Vazgeç")}
        onPress={confirming ? () => { setConfirming(false); setError(""); } : leave} />}
    </>}>
      <CanvasHeading title={saved && entry ? uiText("Yaşın profilinde hazır.") : confirming && !saved ? uiText("Her şey doğru mu?") : entry ? uiText("Ne zaman doğdun?") : uiText("Seni tanıyalım.")}
        body={confirming && !saved ? uiText("Kaydetmeden önce bir kez bak. Doğum tarihin sonradan değiştirilemez.")
          : uiText("Doğum tarihin sana özel. Tanışma alanı 18 yaş ve üzeri için.")} />
      <Paper style={s.card}>
        {!pending && (!confirming || saved) && nameField}
        {pending ? <Text style={frameText.body}>{uiText("Hesabın yükleniyor…")}</Text> : saved ? <>
          <Caption>{uiText("Profilinde görünen")}</Caption><Text style={frameText.display}>{displayAge(saved)}</Text>
        </> : confirming ? summary : <>
          <Caption>{uiText("Doğum tarihin")}</Caption>
          <View style={s.fields}>
            {([{ label: uiText("Gün"), placeholder: uiText("GG"), value: day, length: 2, set: setDay, ref: dayField, next: monthField },
              { label: uiText("Ay"), placeholder: uiText("AA"), value: month, length: 2, set: setMonth, ref: monthField, next: legacy ? undefined : yearField },
              { label: uiText("Yıl"), placeholder: "YYYY", value: yearValue, length: 4, set: setYear, ref: yearField },
            ] as const).map(field => <View key={field.label} style={field.length === 4 ? s.year : s.part}>
              <Caption>{field.label}</Caption>
              <TextInput ref={"ref" in field ? field.ref : undefined} value={field.value}
                accessibilityLabel={uiText("Doğduğun {{v1}}", [field.label.toLocaleLowerCase(appLocale())])}
                placeholder={field.placeholder} placeholderTextColor={frame.faint} keyboardType="number-pad"
                editable={field.length !== 4 || !legacy} maxLength={field.length} style={[fieldStyle, s.field]}
                onChangeText={text => {
                  const digits = text.replace(/\D/g, "").slice(0,field.length);
                  field.set(digits);
                  if (digits.length === field.length && "next" in field) field.next?.current?.focus();
                }} />
            </View>)}
          </View>
          {legacy && <Text style={s.hint}>{uiText("Kayıtlı doğum yılın hazır. Gün ve ayını tamamla.")}</Text>}
        </>}
        {Boolean(error || invalid) && <Text accessibilityLiveRegion="polite" style={s.error}>
          {error || (age === null ? uiText("Geçerli bir doğum tarihi gir.") : uiText("Doğum tarihi kaydetmek için 13 yaşını doldurmuş olmalısın."))}
        </Text>}
      </Paper>
    </OnboardingScreen>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: 30 },
  preview: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 22, marginBottom: 14,
    backgroundColor: frame.paperRaised, borderWidth: 1, borderColor: frame.line,
  },
  portrait: { width: 52, height: 52, borderRadius: 14 },
  identity: { flex: 1, gap: 2 },
  previewLabel: { color: frame.inkSoft, fontSize: 13, fontWeight: "600" },
  previewName: { color: frame.ink, fontSize: 22, fontWeight: "700", letterSpacing: -0.5 },
  name: { marginBottom: 18 },
  summary: {
    flexDirection: "row", alignItems: "center", gap: 12, padding: 16, borderRadius: 22,
    backgroundColor: frame.paperRaised, borderWidth: 1, borderColor: frame.line,
  },
  summaryText: { flex: 1 },
  flush: { marginLeft: 0, marginBottom: 4 },
  summaryDate: { fontSize: 26, lineHeight: 31, fontWeight: "700", letterSpacing: -0.8, color: frame.ink },
  ageChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: "#E2EFD6" },
  ageChipText: { fontSize: 14, fontWeight: "700", color: "#36502A" },
  facts: { marginTop: 14, gap: 10 },
  fact: { flexDirection: "row", alignItems: "center", gap: 10 },
  factIcon: { width: 30, height: 30, borderRadius: 15, backgroundColor: frame.insetSoft, alignItems: "center", justifyContent: "center" },
  factText: { flex: 1, fontSize: 14, lineHeight: 19, color: frame.inkSoft },
  fields: { flexDirection: "row", gap: 10 }, part: { flex: 1 }, year: { flex: 1.55 },
  field: { paddingHorizontal: 6, minHeight: 48, textAlign: "center" },
  hint: { ...frameText.muted, marginTop: 14 }, error: { ...frameText.body, color: frame.danger, marginTop: 12 },
});
