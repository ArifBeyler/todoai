import { useLocalPhoto } from "@/src/profile/localPhoto";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// "Profili düzenle": name, handle, bio, city and interests (birth year and
// country open their own private steps), on the
// home-screen language (dark canvas, light paper cards, dark pill). Saves into
// the persisted session store; leaving with unsaved changes asks first.
import { router, useNavigation, type Href } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import {
  CalendarBlank,
  GlobeHemisphereEast,
  MapPin,
  NavigationArrow,
  UserCircle,
} from "phosphor-react-native";
import { displayArea, useNearArea } from "@/src/location/nearby";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type KeyboardTypeOptions,
} from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { PROFILE_LIMITS, useSessionStore } from "@state/useSessionStore";
import { displayAge } from "@/src/profile/birthDate";
import { countryName } from "@/src/profile/countries";
import { defaultAvatar, renderScene } from "@/src/pixel/scene";
import { InterestChip } from "@/src/profile/InterestChip";
import { useAccount } from "@/src/social/account";
import { ownsProfile, useProfileOwner } from "@/src/social/appleAccount";
import { backendEnabled, visualGenerationEnabled } from "@/src/services/supabase";
import {
  CITY_MAX,
  HANDLE_MAX,
  handleFor,
  INTEREST_OPTIONS,
  interestLabel,
  NAME_MAX,
  profileDetailHref,
  validateProfile,
  type ProfileDraft,
} from "@/src/profile/profileModel";
import { Caption, frame, FrameHeader, Inset, Paper, PillButton, Row } from "@/src/ui/frame";
import { Appear, haptic } from "@/src/ui/motion";

function sameDraft(a: ProfileDraft, b: ProfileDraft) {
  return (
    a.name.trim() === b.name.trim() &&
    a.handle === b.handle &&
    a.bio.trim() === b.bio.trim() &&
    a.city.trim() === b.city.trim() &&
    a.interests.length === b.interests.length &&
    a.interests.every((x) => b.interests.includes(x))
  );
}

function confirmDiscard(onDiscard: () => void) {
  const title = uiText("Değişiklikler kaydedilmedi");
  const body = uiText("Çıkarsan yaptığın değişiklikler kaybolacak.");
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.confirm(`${title}\n\n${body}`)) onDiscard();
    return;
  }
  Alert.alert(title, body, [
    { text: uiText("Düzenlemeye devam et"), style: "cancel" },
    { text: uiText("Vazgeç"), style: "destructive", onPress: onDiscard },
  ]);
}

function Field({
  label,
  value,
  onChangeText,
  error,
  hint,
  counter,
  prefix,
  multiline,
  maxLength,
  keyboardType,
  autoCapitalize = "sentences",
  placeholder,
  last,
  editable = true,
}: {
  editable?: boolean;
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string;
  hint?: string;
  counter?: string;
  prefix?: string;
  multiline?: boolean;
  maxLength?: number;
  keyboardType?: KeyboardTypeOptions;
  autoCapitalize?: "none" | "sentences" | "words";
  placeholder?: string;
  last?: boolean;
}) {
  useUiLanguage();
  const [focused, setFocused] = useState(false);
  return (
    <View style={[s.field, !last && s.fieldGap]}>
      <View style={s.labelRow}>
        <Text style={s.label} nativeID={`label-${label}`}>
          {label}
        </Text>
        {counter ? (
          <Text style={[s.counter, error && s.counterError]} accessibilityLabel={uiText("{{v1}} karakter", [counter])}>
            {counter}
          </Text>
        ) : null}
      </View>
      <View
        style={[
          s.inputBox,
          multiline && s.inputBoxMulti,
          focused && s.inputFocused,
          error ? s.inputError : null,
        ]}
      >
        {prefix ? <Text style={s.prefix}>{prefix}</Text> : null}
        <TextInput
          value={value}
          onChangeText={onChangeText}
          editable={editable}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          accessibilityLabel={label}
          accessibilityLabelledBy={`label-${label}`}
          accessibilityHint={hint}
          placeholder={placeholder}
          placeholderTextColor={frame.faint}
          multiline={multiline}
          maxLength={maxLength}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          autoCorrect={!prefix && keyboardType === undefined}
          selectionColor={frame.accentDeep}
          style={[s.input, multiline && s.inputMulti, !editable && { color: frame.muted }]}
        />
      </View>
      {error ? (
        <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={s.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

/** A real (non-anonymous) account whose server profile isn't merged locally yet. */
const awaitingMerge = (userId: string | null, isAnonymous: boolean, owner: string | null) =>
  backendEnabled && !!userId && !isAnonymous && owner !== userId;

export default function EditProfileScreen() {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  const userId = useAccount((a) => a.userId);
  const isAnonymous = useAccount((a) => a.isAnonymous);
  const owner = useProfileOwner((o) => o.owner);

  // Until the connected account's profile is merged, the store still holds the
  // previous account's values: show a loader, never a form built from them.
  if (awaitingMerge(userId, isAnonymous, owner)) {
    const leave = () => {
      if (router.canGoBack()) router.back();
      else router.replace("/(tabs)/profile");
    };
    return (
      <View style={s.screen}>
        <StatusBar style="light" />
        <FrameHeader title={uiText("Profili düzenle")} back={leave} top={insets.top} />
        <View style={s.loading} accessibilityLiveRegion="polite">
          <ActivityIndicator color="white" />
          <Text style={s.footerNote}>{uiText("Hesabının profili yükleniyor…")}</Text>
        </View>
      </View>
    );
  }
  // A new account or owner gets a fresh editor snapshotting the resolved profile.
  return <ProfileEditor key={`${userId ?? "local"}:${owner ?? "-"}`} />;
}

function ProfileEditor() {
  const localPhoto = useLocalPhoto();
  const language = useUiLanguage();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const store = useSessionStore();
  const avatar = store.pixelAvatar ?? defaultAvatar;
  const portrait = useMemo(() => renderScene("day", avatar), [avatar]);

  // Birth year is not part of this form: it is set once through the age step
  // (with its own confirmation) and read live from the store, so a stale
  // snapshot here can never write it.
  const hasBirthDate = !!store.birthDate;
  const nearArea = useNearArea();
  const initial = useMemo<ProfileDraft>(
    () => ({
      name: store.profileName ?? "",
      handle: handleFor(store.handle ?? "", store.profileName ?? ""),
      bio: store.bio ?? "",
      city: store.city ?? "",
      interests: store.interests ?? [],
    }),
    // Snapshot once: the form owns the values until it is saved.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  const [draft, setDraft] = useState<ProfileDraft>(initial);
  const set = <K extends keyof ProfileDraft>(key: K, value: ProfileDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  // The draft belongs to the account (and local profile) it was opened for.
  // If the user signs out or another account takes over meanwhile, the draft
  // is stale and must not be written into the new profile.
  const openedFor = useRef({
    userId: useAccount.getState().userId,
    onboarded: useSessionStore.getState().onboardingCompleted,
  });
  const userId = useAccount((a) => a.userId);
  const onboarded = store.onboardingCompleted;
  const stale =
    (openedFor.current.userId !== null && userId !== openedFor.current.userId) ||
    (openedFor.current.onboarded && !onboarded);

  const errors = validateProfile(draft);
  const valid = Object.keys(errors).length === 0;
  const dirty = !stale && !sameDraft(draft, initial);
  const canSave = dirty && valid;

  // Show an error only once its field differs from what was loaded, so the
  // screen never opens covered in red.
  const shown = (key: keyof ProfileDraft) =>
    errors[key] && draft[key] !== initial[key] ? errors[key] : undefined;

  // Unsaved-changes guard: covers the header back, hardware back and router.back.
  const saved = useRef(false);
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: !dirty });
    const unsubscribe = navigation.addListener("beforeRemove", (e) => {
      if (!dirty || saved.current) return;
      e.preventDefault();
      confirmDiscard(() => navigation.dispatch(e.data.action));
    });
    return unsubscribe;
  }, [navigation, dirty]);

  // Gentle shake + haptic when a seventh interest is tapped.
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const [limitNote, setLimitNote] = useState(false);
  const toggleInterest = (label: string) => {
    const has = draft.interests.includes(label);
    if (!has && draft.interests.length >= PROFILE_LIMITS.interests) {
      haptic("light");
      setLimitNote(true);
      shake.value = withSequence(
        withTiming(-7, { duration: 50 }),
        withTiming(7, { duration: 70 }),
        withTiming(-4, { duration: 60 }),
        withTiming(0, { duration: 50 }),
      );
      return;
    }
    setLimitNote(false);
    set("interests", has ? draft.interests.filter((x) => x !== label) : [...draft.interests, label]);
  };

  const save = () => {
    if (!canSave) return;
    // Re-check at the moment of saving, not just at the last render.
    const account = useAccount.getState();
    const now = account.userId;
    if (
      (openedFor.current.userId !== null && now !== openedFor.current.userId) ||
      (openedFor.current.onboarded && !useSessionStore.getState().onboardingCompleted) ||
      // A real account must own the local profile right now (merge finished).
      (backendEnabled && !!now && !account.isAnonymous && !ownsProfile(now))
    ) {
      return;
    }
    // No birthYear here: it is only set through the age step.
    useSessionStore.getState().updateProfile({
      profileName: draft.name.trim(),
      handle: draft.handle,
      bio: draft.bio.trim(),
      city: draft.city.trim(),
      interests: draft.interests,
    });
    haptic("success");
    saved.current = true;
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile");
  };

  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)/profile");
  };

  const editCharacter = () =>
    router.push({ pathname: "/(onboarding)/character", params: { from: "profile" } });
  // Country is saved directly by the picker (private, outside this draft).
  const editCountry = () => router.push(profileDetailHref("country"));
  const country = countryName(store.countryCode, language);
  // Unconfirmed years go through the age step, which asks before saving.
  const editBirthDate = () => router.push(profileDetailHref("birthDate"));
  // Device-only map area; the step saves it directly (never in this draft).
  const editNearby = () =>
    router.push({ pathname: "/(onboarding)/nearby", params: { from: "profile" } });

  const previewName = draft.name.trim() || uiText("Adın");
  const count = draft.interests.length;

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingBottom: 24 }}
        >
          <FrameHeader title={uiText("Profili düzenle")} back={leave} top={insets.top} />

          {/* (a) Live preview + character */}
          <Appear index={0}>
            <Paper>
              <View style={s.preview}>
                <Image
                  source={{ uri: localPhoto.uri || portrait }}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                  accessibilityIgnoresInvertColors
                />
                <LinearGradient
                  pointerEvents="none"
                  colors={["transparent", "rgba(13,15,19,0.78)"]}
                  style={s.previewShade}
                />
                <View
                  style={s.previewText}
                  accessible
                  accessibilityLabel={uiText("Önizleme: {{v1}}{{v2}}", [previewName, draft.city.trim() ? `, ${draft.city.trim()}` : ""])}
                >
                  <Text style={s.previewName} numberOfLines={1}>
                    {previewName}
                  </Text>
                  <View style={s.previewMeta}>
                    {draft.city.trim() ? <MapPin size={14} color="white" weight="fill" /> : null}
                    <Text style={s.previewCity} numberOfLines={1}>
                      {draft.city.trim() ? `${draft.city.trim()}  ·  ` : ""}
                      {"@"}
                      {draft.handle || "kullanici"}
                    </Text>
                  </View>
                </View>
              </View>
              <PillButton label={uiText("Profil fotoğrafın")} tone="light" style={{marginTop:12}}
                onPress={() => router.push("/(onboarding)/profile-photo?from=profile" as Href)} />
              {visualGenerationEnabled && <PillButton
                icon={UserCircle}
                label={uiText("Karakterini yeniden oluştur")}
                tone="light"
                onPress={editCharacter}
                style={{ marginTop: 12 }}
              />}
            </Paper>
          </Appear>

          {/* (b) Identity */}
          <Appear index={1}>
            <Paper title={uiText("Hakkında")}>
              <Field
                label={uiText("Ad")}
                value={draft.name}
                onChangeText={(v) => set("name", v)}
                maxLength={NAME_MAX}
                autoCapitalize="words"
                placeholder={uiText("Adın")}
                error={shown("name")}
              />
              <Field
                label={uiText("Kullanıcı adı")}
                prefix="@"
                value={draft.handle}
                onChangeText={(v) => set("handle", v.toLowerCase().replace(/\s+/g, "_"))}
                maxLength={HANDLE_MAX}
                autoCapitalize="none"
                hint={uiText("Küçük harf, rakam ve _ · 3–20 karakter")}
                error={shown("handle")}
              />
              <Field
                label={uiText("Biyografi")}
                value={draft.bio}
                onChangeText={(v) => set("bio", v.replace(/\n{2,}/g, "\n"))}
                multiline
                maxLength={PROFILE_LIMITS.bio}
                placeholder={uiText("Günlerini birkaç kelimeyle anlat")}
                counter={`${draft.bio.length}/${PROFILE_LIMITS.bio}`}
                error={shown("bio")}
                last
              />
            </Paper>
          </Appear>

          {/* (c) Place and age */}
          <Appear index={2}>
            <Paper title={uiText("Konum ve özel bilgiler")}>
              <Field
                label={uiText("Şehir")}
                value={draft.city}
                onChangeText={(v) => set("city", v)}
                maxLength={CITY_MAX}
                autoCapitalize="words"
                placeholder={uiText("İsteğe bağlı")}
                hint={uiText("Profilinde göstermek istediğin şehir.")}
                error={shown("city")}
              />
              <Inset>
                {hasBirthDate ? (
                  <Row
                    icon={CalendarBlank}
                    label={uiText("Yaş")}
                    detail={displayAge(store.birthDate) ?? ""}
                    accessibilityLabel={displayAge(store.birthDate) ?? uiText("Yaş")}
                  />
                ) : (
                  <Row
                    icon={CalendarBlank}
                    label={uiText("Yaş")}
                    detail={uiText("Doğum tarihi ekle")}
                    onPress={editBirthDate}
                    accessibilityLabel={uiText("Doğum tarihini ekle")}
                  />
                )}
                <Row
                  icon={GlobeHemisphereEast}
                  label={uiText("Ülke")}
                  detail={country ?? uiText("Seçilmedi")}
                  onPress={editCountry}
                  accessibilityLabel={uiText("Ülke: {{v1}}. Değiştir", [country ?? uiText("seçilmedi")])}
                />
                <Row
                  icon={NavigationArrow}
                  label={uiText("Harita bölgesi")}
                  detail={nearArea ? displayArea(nearArea.label) : uiText("Seçilmedi")}
                  onPress={editNearby}
                  accessibilityLabel={uiText("Harita bölgesi: {{v1}}. Değiştir", [nearArea ? displayArea(nearArea.label) : uiText("seçilmedi")])}
                  last
                />
              </Inset>
              <Text style={s.hint}>{uiText("Profilinde yalnızca yaşın görünür. Doğum tarihin ve ülken gizli kalır. Yakındakiler’de görünmeyi açarsan yaklaşık harita bölgen paylaşılır.")}</Text>
            </Paper>
          </Appear>

          {/* (d) Interests */}
          <Appear index={3}>
            <Paper
              title={uiText("İlgi alanları")}
              trailing={
                <View style={[s.countPill, count === PROFILE_LIMITS.interests && s.countPillFull]}>
                  <Text
                    style={[s.countText, count === PROFILE_LIMITS.interests && s.countTextFull]}
                    accessibilityLabel={uiText("{{v1}} / {{v2}} seçildi", [count, PROFILE_LIMITS.interests])}
                  >
                    {count}/{PROFILE_LIMITS.interests}
                  </Text>
                </View>
              }
            >
              <Caption style={{ marginLeft: 0 }}>{uiText("En fazla") + " "}{PROFILE_LIMITS.interests}{" " + uiText("tane seç. Profilinde etiket olarak görünür.")}</Caption>
              <Animated.View style={[s.chips, shakeStyle]}>
                {INTEREST_OPTIONS.map((label) => (
                  <InterestChip
                    key={label}
                    label={interestLabel(label, language)}
                    selected={draft.interests.includes(label)}
                    onPress={() => toggleInterest(label)}
                  />
                ))}
              </Animated.View>
              {limitNote ? (
                <Text style={s.error} accessibilityRole="alert" accessibilityLiveRegion="polite">{uiText("En fazla") + " "}{PROFILE_LIMITS.interests}{" " + uiText("ilgi alanı seçebilirsin. Yenisini eklemek için birini kaldır.")}</Text>
              ) : null}
            </Paper>
          </Appear>
        </ScrollView>

        {/* Sticky save bar */}
        <View style={[s.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
          <LinearGradient
            pointerEvents="none"
            colors={["rgba(13,15,19,0)", frame.canvas]}
            style={s.footerFade}
          />
          <PillButton
            label={uiText("Kaydet")}
            tone="light"
            onPress={save}
            disabled={!canSave}
            style={canSave ? s.saveOn : undefined}
          />
          {stale ? (
            <Text style={s.footerNote} accessibilityLiveRegion="polite">{uiText("Hesap değişti. Bu taslak kaydedilemez; ekranı kapatıp yeniden aç.")}</Text>
          ) : !valid && dirty ? (
            <Text style={s.footerNote} accessibilityLiveRegion="polite">{uiText("Kaydetmek için işaretli alanları düzelt.")}</Text>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  preview: {
    height: 220,
    borderRadius: 26,
    overflow: "hidden",
    backgroundColor: "#202329",
    justifyContent: "flex-end",
  },
  previewShade: { position: "absolute", left: 0, right: 0, bottom: 0, height: "65%" },
  previewText: { padding: 16, gap: 4 },
  previewName: {
    color: "white",
    fontSize: 30,
    fontWeight: "800",
    letterSpacing: -1,
  },
  previewMeta: { flexDirection: "row", alignItems: "center", gap: 5 },
  previewCity: { color: "rgba(255,255,255,0.86)", fontSize: 14, fontWeight: "500", flexShrink: 1 },
  field: {},
  fieldGap: { marginBottom: 14 },
  labelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    marginBottom: 6,
    marginHorizontal: 4,
  },
  label: { fontSize: 13, fontWeight: "600", color: frame.muted },
  counter: { fontSize: 12, color: frame.faint, fontVariant: ["tabular-nums"] },
  counterError: { color: frame.danger },
  inputBox: {
    minHeight: 50,
    borderRadius: 18,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
  },
  inputBoxMulti: { alignItems: "flex-start", paddingVertical: 10 },
  inputFocused: { borderColor: "rgba(21,23,26,0.35)" },
  inputError: { borderColor: frame.danger, backgroundColor: "#FBF3F1" },
  prefix: { fontSize: 16, color: frame.muted, fontWeight: "600", marginRight: 2 },
  input: { flex: 1, fontSize: 16, color: frame.ink, paddingVertical: 12 },
  inputMulti: { minHeight: 72, paddingVertical: 2, textAlignVertical: "top" },
  hint: { fontSize: 12, color: frame.muted, marginTop: 6, marginHorizontal: 4 },
  error: {
    fontSize: 13,
    color: frame.danger,
    fontWeight: "500",
    marginTop: 6,
    marginHorizontal: 4,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  countPill: {
    minWidth: 46,
    height: 28,
    borderRadius: 14,
    paddingHorizontal: 10,
    backgroundColor: frame.inset,
    alignItems: "center",
    justifyContent: "center",
  },
  countPillFull: { backgroundColor: frame.accent },
  countText: { fontSize: 13, fontWeight: "700", color: frame.inkSoft, fontVariant: ["tabular-nums"] },
  countTextFull: { color: frame.accentInk },
  footer: { paddingHorizontal: 14, paddingTop: 10, backgroundColor: frame.canvas },
  footerFade: { position: "absolute", left: 0, right: 0, top: -24, height: 24 },
  saveOn: { backgroundColor: frame.accent, borderColor: "transparent" },
  footerNote: { color: frame.onCanvasMuted, fontSize: 12, textAlign: "center", marginTop: 8 },
});
