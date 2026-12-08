import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Nearby step (optional): where the map should open. Location permission is
// requested only when "Yaklaşık konumumu kullan" is tapped; one low-accuracy
// fix is snapped to a ~10 km cell center and the exact position is dropped
// (src/location/nearby.ts). If permission is denied or the fix fails, a
// searchable list of supported city centers is the fallback. Stored only on
// this device, never in the database. `?from=profile|account|settings` returns back.
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { CaretRight, Check, MagnifyingGlass, NavigationArrow, ShieldCheck } from "phosphor-react-native";
import { useMemo, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { PillButton } from "@/src/ui/frame";
import { DotLoader } from "@/src/pixel/DotLoader";
import { NearbyPreview } from "@/src/onboarding/PermissionPreviews";
import { ChoiceTile, sky, SkyCard } from "@/src/onboarding/SkyStage";
import {
  CanvasHeading,
  CanvasLink,
  fieldStyle,
  OnboardingScreen,
  ProgressDots,
} from "@/src/components/OnboardingFrame";
import {
  continueSetup,
  type EntryFrom,
  isEntry,
  resumeSetup,
  returnTo,
  setupDots,
  useDraftKey,
  useSameAccount,
  useSetupGate,
} from "@/src/onboarding/flow";
import {
  CITIES,
  cityArea,
  displayArea,
  locateCoarse,
  type NearArea,
  useNearArea,
  useNearbyStore,
} from "@/src/location/nearby";

const fold = (v: string) =>
  v
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();



const FAIL: Record<"denied" | "off" | "failed", string> = {
  get denied() { return uiText("Konum izni verilmedi. Sorun değil; aşağıdan bir şehir seçebilirsin."); },
  get off() { return uiText("Konum servisleri kapalı görünüyor. Aşağıdan bir şehir seçebilirsin."); },
  get failed() { return uiText("Konumunu şu an alamadık. Aşağıdan bir şehir seçebilirsin."); },
};

export default function NearbyScreen() {
  useUiLanguage();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const entry = isEntry(from) ? from : null;
  const key = useDraftKey();
  // First run only: same account/identity guards as the other setup steps.
  const gate = useSetupGate("nearby", !entry);
  if (gate === "wait") return null;
  if (gate) return <Redirect href={gate} />;
  // A different account remounts the step: a picked area never carries over.
  return <NearbyStep key={key} entry={entry} />;
}

function NearbyStep({ entry }: { entry: EntryFrom | null }) {
  const language = useUiLanguage();
  const saved = useNearArea();
  const setArea = useNearbyStore((s) => s.setArea);
  const sameAccount = useSameAccount();
  const [draft, setDraft] = useState<NearArea | null | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [locating, setLocating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // A later tap (city pick or a new request) wins over an older location result.
  const ticket = useRef(0);
  const selected = draft === undefined ? saved : draft;

  const q = fold(query);
  const rows = useMemo(() => q ? CITIES.filter(c =>
    fold([c.name, c.region, uiText(c.name), uiText(c.region)].join(" ")).includes(q)
  ) : CITIES, [q, language]);

  const leave = () => {
    if (entry) returnTo(entry);
    // Skip, deny and pick all continue to notifications; another account's
    // screen saves nothing and goes to that account's own resume step.
    else router.push(sameAccount() ? continueSetup("nearby") : resumeSetup());
  };

  const save = (area: NearArea | null) => {
    // Account changed under this screen: drop the draft, write nothing.
    if (sameAccount()) setArea(area);
    leave();
  };

  const onContinue = () => {
    if (selected && selected !== saved) save(selected);
    else leave();
  };

  const locate = async () => {
    const mine = ++ticket.current;
    setLocating(true);
    setNotice(null);
    const res = await locateCoarse();
    if (mine !== ticket.current) return;
    setLocating(false);
    // Resolved after another account took over: this result is not theirs.
    if (!sameAccount()) return;
    if (res.ok) {
      setDraft(res.area);
      setNotice(uiText("{{v1}} seçildi. Tam konumun kaydedilmedi.", [displayArea(res.area.label)]));
    } else {
      setNotice(FAIL[res.reason]);
    }
  };

  const pickCity = (area: NearArea) => {
    ticket.current += 1;
    setLocating(false);
    setDraft(area);
    setNotice(null);
  };

  return (
    <OnboardingScreen
      scene="sky"
      keyboard
      top={entry ? undefined : <ProgressDots {...setupDots("nearby")} />}
      footer={
        <>
          <PillButton tone="light" label={uiText("Devam Et")} onPress={onContinue} disabled={!selected} />
          <CanvasLink
            label={entry ? uiText("Vazgeç") : uiText("Şimdilik Atla")}
            accessibilityLabel={entry ? uiText("Vazgeç, bölgeyi değiştirmeden dön") : uiText("Yakın bölgeyi şimdilik atla")}
            onPress={leave}
          />
          {entry && saved ? <CanvasLink label={uiText("Bölgeyi kaldır")} onPress={() => save(null)} /> : null}
        </>
      }
    >
      <CanvasHeading
        title={uiText("Harita nerede açılsın?")}
        body={uiText("İsteğe bağlı. Yaklaşık konumunu kullanabilir ya da bir şehir seçebilirsin.")}
      />
      <NearbyPreview area={selected ? displayArea(selected.label) : null} locating={locating} />
      <SkyCard index={1}>
        <ChoiceTile
          role="button"
          icon={NavigationArrow}
          label={locating ? uiText("Konum alınıyor…") : uiText("Yaklaşık konumumu kullan")}
          selected={selected?.source === "device"}
          onPress={locate}
          disabled={locating}
          trailing={
            locating ? (
              <DotLoader color={sky.ink} size={16} />
            ) : (
              <CaretRight size={16} color={sky.muted} weight="bold" />
            )
          }
        />
        <View style={s.noticeRow}>
          <ShieldCheck size={16} color={sky.body} weight="fill" style={s.noticeIcon} />
          <Text style={s.notice} accessibilityLiveRegion="polite">
            {notice ??
              uiText("İzin yalnızca bu düğmeye dokununca istenir. Konumun yaklaşık 10 km’lik bir bölgeye yuvarlanır; tam konumun kaydedilmez ve gönderilmez.")}
          </Text>
        </View>
      </SkyCard>
      <SkyCard index={2}>
        <View style={s.searchWrap}>
          <MagnifyingGlass size={18} color={sky.muted} style={s.searchIcon} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={uiText("Şehir ara")}
            placeholderTextColor={sky.muted}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            clearButtonMode="while-editing"
            keyboardAppearance="light"
            selectionColor={sky.ink}
            style={[fieldStyle, s.search]}
            accessibilityLabel={uiText("Şehir ara")}
            accessibilityHint={uiText("{{v1}} şehir merkezi arasında ada göre arar", [CITIES.length])}
          />
        </View>
        <View style={s.list} accessibilityRole="radiogroup">
          {rows.length === 0 ? (
            <Text style={s.empty} accessibilityLiveRegion="polite">{uiText("Bu adla bir şehir bulamadık. En yakın büyük şehri seçebilirsin.")}</Text>
          ) : (
            rows.map((c, i) => {
              const on = selected?.source === "city" && selected.label === c.name;
              return (
                <Pressable
                  key={c.id}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on, checked: on }}
                  accessibilityLabel={`${uiText(c.name)}, ${uiText(c.region)}`}
                  onPress={() => pickCity(cityArea(c))}
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        s.row,
                        on && s.rowSelected,
                        !on && i < rows.length - 1 && s.rowLine,
                        pressed && { opacity: 0.6 },
                      ]}
                    >
                      <View style={{ flex: 1 }}>
                        <Text style={[s.rowLabel, on && s.rowOn]}>{uiText(c.name)}</Text>
                        <Text style={s.rowSub}>{uiText(c.region)}</Text>
                      </View>
                      {on ? (
                        <View style={s.rowCheck}>
                          <Check size={13} color="#FFFFFF" weight="bold" />
                        </View>
                      ) : null}
                    </View>
                  )}
                </Pressable>
              );
            })
          )}
        </View>
      </SkyCard>
    </OnboardingScreen>
  );
}

const s = StyleSheet.create({
  noticeRow: { flexDirection: "row", gap: 8, paddingHorizontal: 4, paddingTop: 12 },
  noticeIcon: { marginTop: 1 },
  notice: { flex: 1, fontSize: 13, lineHeight: 19, color: sky.body },
  searchWrap: { justifyContent: "center", marginBottom: 8 },
  searchIcon: { position: "absolute", left: 16, zIndex: 1 },
  search: { paddingLeft: 44, backgroundColor: sky.tint, borderColor: sky.tintDeep, color: sky.ink },
  list: { paddingVertical: 2 },
  row: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  rowSelected: { backgroundColor: sky.tint },
  rowLine: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: sky.outline },
  rowLabel: { fontSize: 16, color: sky.body },
  rowOn: { color: sky.ink, fontWeight: "700" },
  rowSub: { fontSize: 12, color: sky.muted, marginTop: 1 },
  rowCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: sky.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: { padding: 16, textAlign: "center", fontSize: 14, color: sky.muted },
});
