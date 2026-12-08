import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Country step: manual pick from a searchable list of Turkish country names.
// Stores only the ISO 3166-1 alpha-2 code via updateProfile({ countryCode }).
// This step never asks for location (the separate nearby step may, on tap);
// no city, no guessed default. Optional and
// reversible, so "Devam Et" saves right away (no separate confirmation).
// The list virtualizes rows; search covers every country.
// `?from=profile|account` returns back.
import { router, useLocalSearchParams } from "expo-router";
import { CaretDown, Check, GlobeHemisphereEast, MagnifyingGlass } from "phosphor-react-native";
import { useMemo, useRef, useState } from "react";
import { FlatList, Modal, ScrollView, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useSessionStore } from "@state/useSessionStore";
import { COUNTRIES, countryName } from "@/src/profile/countries";
import { frame, PillButton } from "@/src/ui/frame";
import { CanvasLink } from "@/src/components/OnboardingFrame";
import {
  type EntryFrom,
  isEntry,
  resumeSetup,
  returnTo,
  useDraftKey,
  useSameAccount,
} from "@/src/onboarding/flow";

/** "Türkiye" / "turkiye" / "TR" all match; Turkish-aware, accents ignored. */
const fold = (v: string) =>
  v
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();


export default function CountryScreen() {
  useUiLanguage();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const entry = isEntry(from) ? from : null;
  // A different account remounts the picker: no stale pick carries over.
  return <CountryPicker key={useDraftKey()} entry={entry} />;
}

function CountryPicker({ entry }: { entry: EntryFrom | null }) {
  const language = useUiLanguage();
  const index = useMemo(() => COUNTRIES.map(country => {
    const name = countryName(country.code, language) ?? country.name;
    return { ...country, name, key: fold(name) };
  }).sort((a, b) => a.name.localeCompare(b.name, language)), [language]);
  const saved = useSessionStore((s) => s.countryCode);
  const updateProfile = useSessionStore((s) => s.updateProfile);
  const sameAccount = useSameAccount();
  const [query, setQuery] = useState("");
  // undefined = untouched: follow the account's saved value (it may arrive late).
  const [draft, setDraft] = useState<string | null | undefined>(undefined);
  const [picker, setPicker] = useState(false);
  const [focused, setFocused] = useState(false);
  const insets = useSafeAreaInsets();
  const list = useRef<FlatList<(typeof index)[number]>>(null);
  const selected = draft === undefined ? saved : draft;

  const q = fold(query);
  const results = useMemo(
    () => (q ? index.filter((c) => c.key.includes(q) || c.code.toLowerCase() === q) : index),
    [q, index],
  );
  const rows = useMemo(() => {
    if (q || !selected) return results;
    const pick = results.find(c => c.code === selected);
    return pick ? [pick, ...results.filter(c => c.code !== selected)] : results;
  }, [q, selected, results]);

  const leave = () => {
    Keyboard.dismiss();
    if (entry) returnTo(entry);
    else router.replace(resumeSetup());
  };

  const save = (code: string | null) => {
    // Account changed under this screen: drop the draft, write nothing.
    if (sameAccount()) updateProfile({ countryCode: code });
    leave();
  };

  const onContinue = () => {
    if (selected && selected !== saved) save(selected);
    else leave();
  };

  const chosen = index.find(country => country.code === selected);
  const closePicker = () => {
    Keyboard.dismiss();
    setFocused(false);
    setPicker(false);
    setQuery("");
  };

  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <View style={s.column}>
        <View style={s.nav}>
          <CanvasLink label={entry ? uiText("Vazgeç") : uiText("Şimdilik atla")} onPress={leave} />
        </View>
        <ScrollView contentContainerStyle={s.intro}>
          <View style={s.pass}>
            <View style={s.stamp} accessible={false}><GlobeHemisphereEast weight="duotone" size={92} color={frame.accentInk} /></View>
            <View style={s.perforation} />
            <Text accessibilityRole="header" style={s.passTitle}>{uiText("Hangi ülkedesin?")}</Text>
            <Text style={s.passHint}>{uiText("Profiline bir ülke ekleyebilirsin. Konum izni gerekmez.")}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={chosen ? chosen.name + uiText(", ülkeyi değiştir") : uiText("Ülke seç")} onPress={() => setPicker(true)}
              style={s.select}>
              <Text style={s.selectLabel}>{chosen?.name ?? uiText("Ülke seç")}</Text>
              <CaretDown size={20} color={frame.ink} />
            </Pressable>
          </View>
        </ScrollView>
        <View style={[s.footer, { paddingBottom: Math.max(12, insets.bottom) }]}>
          <PillButton tone="light" label={uiText("Devam et")} disabled={!selected} onPress={onContinue} style={{ backgroundColor: frame.accent }} />
          {entry && saved && <CanvasLink label={uiText("Ülkeyi kaldır")} onPress={() => save(null)} />}
        </View>
      </View>
      <Modal visible={picker} presentationStyle="pageSheet" animationType="slide" onRequestClose={closePicker}>
        <KeyboardAvoidingView style={s.sheet} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={s.handle} />
          <View style={s.nav}><Text accessibilityRole="header" style={s.sheetTitle}>{uiText("Ülke seç")}</Text><CanvasLink label={uiText("Kapat")} onPress={closePicker} /></View>
        <View style={[s.searchBox, focused && s.focus]}>
          <MagnifyingGlass size={20} color={focused ? frame.accent : frame.onCanvasMuted} />
          <TextInput
            value={query}
            onChangeText={value => {
              setQuery(value);
              list.current?.scrollToOffset({ offset: 0, animated: false });
            }}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={uiText("Ülke ara")}
            placeholderTextColor={frame.onCanvasMuted}
            autoCorrect={false}
            autoCapitalize="none"
            keyboardAppearance="dark"
            selectionColor={frame.accent}
            returnKeyType="search"
            clearButtonMode="while-editing"
            style={s.search}
            accessibilityLabel={uiText("Ülke ara")}
          />
        </View>
        <FlatList
          ref={list}
          style={s.list}
          numColumns={2}
          columnWrapperStyle={s.gridRow}
          contentContainerStyle={s.gridContent}
          data={rows}
          extraData={selected}
          keyExtractor={item => item.code}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          ListEmptyComponent={<Text style={s.empty} accessibilityLiveRegion="polite">{uiText("Ülke bulunamadı. Başka bir ad veya ülke kodu dene.")}</Text>}
          renderItem={({ item }) => {
            const on = item.code === selected;
            const flag = String.fromCodePoint(...Array.from(item.code, c => 127397 + c.charCodeAt(0)));
            return (
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={item.name}
                onPress={() => { setDraft(item.code); closePicker(); }}
                style={[s.row, on && s.selected]}>
                <View style={s.tileTop}><Text style={s.flag}>{flag}</Text>{on ? <Check size={19} color={frame.accent} weight="bold" /> : <Text style={s.code}>{item.code}</Text>}</View>
                <Text style={s.label}>{item.name}</Text>
              </Pressable>
            );
          }}
        />
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  column: { flex: 1, width: "100%", maxWidth: 520, alignSelf: "center", paddingHorizontal: 20 },
  nav: { minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  intro: { flexGrow: 1, justifyContent: "center", paddingVertical: 18 },
  pass: { backgroundColor: "#DAE3C9", borderRadius: 30, padding: 24 },
  stamp: { alignSelf: "flex-start", transform: [{ rotate: "-12deg" }] },
  perforation: { borderStyle: "dashed", borderWidth: 1, borderColor: "#A8B59B", marginVertical: 22 },
  passTitle: { fontSize: 34, letterSpacing: -1.5, fontWeight: "800", color: frame.ink },
  passHint: { marginTop: 7, fontSize: 16, lineHeight: 22, color: frame.inkSoft },
  select: { marginTop: 24, borderRadius: 16, minHeight: 56, paddingHorizontal: 18, backgroundColor: frame.paperRaised, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  selectLabel: { flex: 1, fontSize: 18, fontWeight: "600", color: frame.ink },
  sheet: { flex: 1, backgroundColor: frame.canvas, paddingHorizontal: 20, paddingBottom: 12 },
  handle: { width: 36, height: 5, borderRadius: 3, backgroundColor: frame.muted, alignSelf: "center", marginVertical: 10 },
  sheetTitle: { fontSize: 26, fontWeight: "700", color: frame.onCanvas },
  searchBox: { marginTop: 18, flexDirection: "row", alignItems: "center", paddingHorizontal: 14, gap: 10, borderRadius: 17, backgroundColor: frame.canvasRaised, borderColor: frame.lineOnCanvas, borderWidth: 1.5 },
  focus: { borderColor: frame.accent },
  search: { flex: 1, minHeight: 52, fontSize: 17, color: frame.onCanvas },
  list: { flex: 1, marginTop: 12 },
  gridContent: { paddingBottom: 28 },
  gridRow: { gap: 10, marginBottom: 10 },
  row: { width: "48.5%", flexShrink: 1, minHeight: 90, padding: 13, justifyContent: "space-between", gap: 8, borderRadius: 17, backgroundColor: frame.canvasRaised, borderWidth: 1, borderColor: frame.lineOnCanvas },
  tileTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  code: { fontSize: 12, fontWeight: "700", letterSpacing: 1, color: frame.onCanvasMuted },
  selected: { backgroundColor: "#222B1D", borderColor: frame.accent },
  flag: { fontSize: 24 },
  label: { fontSize: 16, fontWeight: "600", color: frame.onCanvas },
  empty: { padding: 16, fontSize: 15, color: frame.onCanvasMuted },
  footer: { paddingTop: 8 },
});
