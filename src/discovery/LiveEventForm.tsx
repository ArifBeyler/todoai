import { uiText, useUiLanguage, appLocale } from "@/src/i18n/uiCopy";
// Reusable "create event" form. Purely visual: it owns the draft and its
// validation (validateDraft mirrors create_event's checks), and hands a
// validated draft to `onSubmit`. No photos: the host is always shown as their
// pixel portrait. Fields match 20261217_events.sql: title, activity, start,
// optional place label. Nothing else is collected, so nothing is silently lost.
import {
  ArrowLeft,
  ArrowRight,
  CalendarBlank,
  Check,
  Coffee,
  DiceFive,
  DribbbleLogo,
  Footprints,
  ImageSquare,
  MapPin,
  MusicNotes,
  Ticket,
  X,
} from "phosphor-react-native";
import { useMemo, useState, type ReactNode } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { frame, PillButton } from "@/src/ui/frame";
import { DISCOVERY_ACTIVITIES } from "./activities";
import {
  EVENT_LIMITS,
  validateDraft,
  type EventDraft,
  type ValidDraft,
} from "./liveEvents";

const EMPTY: EventDraft = {
  title: "",
  place: "",
  activity: null,
  startsAt: null,
};

const activityIcons = {
  walk: Footprints,
  coffee: Coffee,
  concert: MusicNotes,
  exhibition: ImageSquare,
  sport: DribbbleLogo,
  "board-games": DiceFive,
};
function available(day: Date, slot: { h: number; m: number }) {
  return (
    new Date(
      day.getFullYear(),
      day.getMonth(),
      day.getDate(),
      slot.h,
      slot.m,
    ).getTime() -
      Date.now() >=
    EVENT_LIMITS.minLeadMinutes * 60000
  );
}

function days(now: Date) {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const label =
      i === 0
        ? uiText("Bugün")
        : i === 1
          ? uiText("Yarın")
          : d.toLocaleDateString(appLocale(), { weekday: "short" });
    return { key: d.toDateString(), date: d, label };
  });
}
// 08.00–22.00 every 30 minutes.
const SLOTS = Array.from({ length: 29 }, (_, i) => ({
  h: 8 + Math.floor(i / 2),
  m: (i % 2) * 30,
}));
const slotLabel = (t: { h: number; m: number }) =>
  `${String(t.h).padStart(2, "0")}.${t.m ? "30" : "00"}`;

export function LiveEventForm({
  areaLabel,
  busy,
  error,
  onSubmit,
  onClose,
}: {
  /** Shown so the host knows only the approximate area is shared. */
  areaLabel: string;
  busy?: boolean;
  error?: string | null;
  onSubmit: (draft: ValidDraft) => void;
  onClose: () => void;
}) {
  const language = useUiLanguage();
  const { top, bottom } = useSafeAreaInsets();
  const [draft, setDraft] = useState<EventDraft>(EMPTY);
  const [day, setDay] = useState<Date | null>(null);
  const [slot, setSlot] = useState<{ h: number; m: number } | null>(null);
  const [preview, setPreview] = useState(false);
  const [tried, setTried] = useState(false);
  const dayList = useMemo(() => days(new Date()), [language]);
  const startsAt =
    day && slot
      ? new Date(
          day.getFullYear(),
          day.getMonth(),
          day.getDate(),
          slot.h,
          slot.m,
        )
      : null;
  const result = validateDraft({ ...draft, startsAt });
  const problem = "problem" in result ? result.problem : null;
  const set = <K extends keyof EventDraft>(k: K, v: EventDraft[K]) =>
    setDraft((d) => ({ ...d, [k]: v }));
  const selectedActivity = DISCOVERY_ACTIVITIES.find(
    (item) => item.id === draft.activity,
  );
  const Icon = draft.activity ? activityIcons[draft.activity] : Ticket;
  const close = () => {
    if (!busy) onClose();
  };
  const submit = () => {
    setTried(true);
    // Re-validate at tap time so a slot that just slipped into the past is caught.
    const now = validateDraft({ ...draft, startsAt });
    if (busy) return;
    if (!("draft" in now)) {
      setPreview(false);
      return;
    }
    Keyboard.dismiss();
    if (preview) onSubmit(now.draft);
    else setPreview(true);
  };

  return (
    <Modal
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={
        preview
          ? () => {
              if (!busy) setPreview(false);
            }
          : close
      }
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={s.modal}
      >
        <View
          accessibilityViewIsModal
          style={[
            s.dialog,
            { paddingTop: top + 6, paddingBottom: Math.max(bottom, 12) },
          ]}
        >
          <View style={s.header}>
            <Text accessibilityRole="header" style={s.title}>
              {uiText(preview ? "Bilet önizlemesi" : "Etkinlik oluştur")}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={uiText(
                preview ? "Düzenlemeye dön" : "Formu kapat",
              )}
              disabled={busy}
              style={s.close}
              onPress={preview ? () => setPreview(false) : close}
            >
              {preview ? (
                <ArrowLeft size={20} color="white" />
              ) : (
                <X size={20} color="white" />
              )}
            </Pressable>
          </View>
          <ScrollView
            key={preview ? "preview" : "edit"}
            style={s.scroll}
            contentContainerStyle={s.body}
            keyboardShouldPersistTaps="handled"
          >
            {preview && startsAt && selectedActivity ? (
              <>
                <View style={s.ticket}>
                  <View style={s.ticketTop}>
                    <View style={s.stamp}>
                      <Icon size={36} weight="duotone" color={frame.ink} />
                    </View>
                    <Text style={s.kind}>{selectedActivity.label}</Text>
                  </View>
                  <Text style={s.ticketTitle}>{draft.title.trim()}</Text>
                  <View style={s.seam}>
                    <View style={s.dashes} />
                    <View style={[s.notch, { left: -9 }]} />
                    <View style={[s.notch, { right: -9 }]} />
                  </View>
                  <View style={s.ticketField}>
                    <CalendarBlank size={22} />
                    <Text style={s.value}>
                      {startsAt.toLocaleDateString(appLocale(), {
                        weekday: "long",
                        day: "numeric",
                        month: "long",
                      })}{" "}
                      · {slot && slotLabel(slot)}
                    </Text>
                  </View>
                  <View style={s.ticketField}>
                    <MapPin size={22} />
                    <Text style={s.value}>
                      {[draft.place.trim(), areaLabel]
                        .filter(Boolean)
                        .join(" · ")}
                    </Text>
                  </View>
                </View>
                <Text style={s.note}>
                  {uiText(
                    "Etkinliğinde fotoğrafın değil, piksel karakterin görünür. Katılımcılar yalnızca sayı olarak görünür. Etkinlik üzerinden yeni sohbet başlatılamaz.",
                  )}
                </Text>
              </>
            ) : (
              <>
                <View style={s.panel}>
                  <View style={s.region}>
                    <MapPin size={15} color={frame.accentInk} />
                    <Text style={s.regionName}>{areaLabel}</Text>
                  </View>
                  <Field label={uiText("Başlık")}>
                    <TextInput
                      value={draft.title}
                      onChangeText={(v) => set("title", v)}
                      maxLength={EVENT_LIMITS.title}
                      editable={!busy}
                      accessibilityLabel={uiText("Etkinlik başlığı")}
                      placeholder={uiText("Örn. Sahilde akşam yürüyüşü")}
                      placeholderTextColor={frame.faint}
                      style={s.input}
                    />
                  </Field>
                  <Field label={uiText("Etkinlik türü")}>
                    <View style={s.chips}>
                      {DISCOVERY_ACTIVITIES.map((a) => (
                        <Chip
                          icon={activityIcons[a.id]}
                          key={a.id}
                          label={a.label}
                          selected={draft.activity === a.id}
                          disabled={busy}
                          onPress={() => set("activity", a.id)}
                        />
                      ))}
                    </View>
                  </Field>
                </View>
                <View style={s.panel}>
                  <Field label={uiText("Gün")}>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={s.row}
                    >
                      {dayList.map((d) => (
                        <Chip
                          key={d.key}
                          label={d.label}
                          detail={d.date.toLocaleDateString(appLocale(), {
                            day: "numeric",
                            month: "short",
                          })}
                          selected={day?.toDateString() === d.key}
                          disabled={busy}
                          onPress={() => {
                            setDay(d.date);
                            if (slot && !available(d.date, slot)) setSlot(null);
                          }}
                        />
                      ))}
                    </ScrollView>
                  </Field>
                  <Field label={uiText("Saat")}>
                    <ScrollView
                      horizontal
                      showsHorizontalScrollIndicator={false}
                      contentContainerStyle={s.row}
                    >
                      {SLOTS.map((t) => (
                        <Chip
                          key={slotLabel(t)}
                          label={slotLabel(t)}
                          disabled={busy || (!!day && !available(day, t))}
                          selected={slot?.h === t.h && slot.m === t.m}
                          onPress={() => setSlot(t)}
                        />
                      ))}
                    </ScrollView>
                  </Field>
                  <Field label={uiText("Buluşma yeri (isteğe bağlı)")}>
                    <TextInput
                      value={draft.place}
                      onChangeText={(v) => set("place", v)}
                      maxLength={EVENT_LIMITS.place}
                      editable={!busy}
                      accessibilityLabel={uiText("Buluşma yeri")}
                      placeholder={uiText("Örn. Moda Sahili")}
                      placeholderTextColor={frame.faint}
                      style={s.input}
                    />
                    <View style={s.hint}>
                      <MapPin size={14} color={frame.muted} />
                      <Text style={s.caption}>
                        {uiText("Haritada yalnızca yaklaşık bölge (")}
                        {areaLabel}
                        {uiText(
                          ") görünür. Yazdığın buluşma yerini etkinliği görenler okur; ev veya kapı adresi yazma.",
                        )}
                      </Text>
                    </View>
                  </Field>
                </View>
              </>
            )}
          </ScrollView>
          <View style={s.footer}>
            {tried && problem && (
              <Text accessibilityRole="alert" style={s.error}>
                {problem}
              </Text>
            )}
            {preview && error && (
              <Text accessibilityRole="alert" style={s.error}>
                {error}
              </Text>
            )}
            <PillButton
              tone="light"
              style={s.cta}
              icon={preview ? Ticket : ArrowRight}
              label={uiText(
                preview
                  ? error
                    ? "Tekrar dene"
                    : "Etkinliği yayınla"
                  : "Bileti önizle",
              )}
              loading={busy}
              disabled={busy}
              onPress={submit}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  useUiLanguage();
  return (
    <View style={s.field}>
      <Text style={s.label}>{label}</Text>
      {children}
    </View>
  );
}

function Chip({
  label,
  detail,
  icon: ChipIcon,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  detail?: string;
  icon?: typeof Coffee;
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  useUiLanguage();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        s.chip,
        !!detail && s.day,
        selected && s.chipSelected,
        disabled && { opacity: 0.35 },
      ]}
    >
      {ChipIcon && (
        <ChipIcon
          size={18}
          weight={selected ? "fill" : "regular"}
          color={frame.ink}
        />
      )}
      {selected && !detail && !ChipIcon && (
        <Check size={13} weight="bold" color={frame.accentInk} />
      )}
      <Text style={[s.chipLabel, selected && s.chipLabelSelected]}>
        {label}
      </Text>
      {detail && <Text style={s.dateDetail}>{detail}</Text>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  modal: { flex: 1, backgroundColor: frame.canvas },
  dialog: { flex: 1, width: "100%", maxWidth: 560, alignSelf: "center" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 10,
  },
  title: {
    flex: 1,
    color: frame.onCanvas,
    fontSize: 29,
    fontWeight: "800",
    letterSpacing: -1.3,
  },
  close: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.canvasButton,
  },
  scroll: { flex: 1 },
  body: { paddingHorizontal: 14, paddingBottom: 12, gap: 12 },
  panel: {
    padding: 17,
    gap: 18,
    backgroundColor: frame.paper,
    borderRadius: 24,
  },
  region: {
    alignSelf: "flex-start",
    backgroundColor: frame.accent,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 14,
    gap: 4,
  },
  regionName: {
    flexShrink: 1,
    color: frame.accentInk,
    fontWeight: "700",
    fontSize: 12,
  },
  footer: { paddingHorizontal: 16, paddingTop: 9, gap: 6 },
  cta: { backgroundColor: frame.accent, minHeight: 52 },
  day: {
    flexDirection: "column",
    alignItems: "flex-start",
    justifyContent: "center",
    minWidth: 68,
    minHeight: 60,
    borderRadius: 14,
    gap: 2,
  },
  dateDetail: { fontWeight: "500", fontSize: 13, color: frame.inkSoft },
  ticket: {
    overflow: "hidden",
    borderRadius: 24,
    paddingVertical: 24,
    backgroundColor: frame.paperRaised,
    gap: 16,
  },
  ticketTop: {
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  stamp: {
    backgroundColor: frame.accent,
    width: 60,
    height: 60,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  kind: { fontSize: 15, color: frame.inkSoft, fontWeight: "700" },
  ticketTitle: {
    fontSize: 32,
    letterSpacing: -1,
    fontWeight: "800",
    color: frame.ink,
    paddingHorizontal: 22,
  },
  seam: { height: 18, justifyContent: "center" },
  dashes: {
    marginHorizontal: 14,
    borderWidth: 0.8,
    borderStyle: "dashed",
    borderColor: frame.faint,
  },
  notch: {
    position: "absolute",
    height: 18,
    width: 18,
    borderRadius: 9,
    backgroundColor: frame.canvas,
  },
  ticketField: {
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  value: { flex: 1, fontSize: 16, fontWeight: "600", color: frame.ink },
  field: { gap: 6 },
  label: { color: frame.ink, fontSize: 14, fontWeight: "700" },
  input: {
    minHeight: 46,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: frame.line,
    borderRadius: 14,
    backgroundColor: frame.paperRaised,
    color: frame.ink,
    fontSize: 16,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  row: { flexDirection: "row", gap: 6 },
  chip: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    borderRadius: 19,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
  },
  chipSelected: { backgroundColor: frame.accent, borderColor: "#88A742" },
  chipLabel: { color: frame.ink, fontSize: 14, fontWeight: "600" },
  chipLabelSelected: { color: frame.accentInk },
  hint: { flexDirection: "row", gap: 6, alignItems: "flex-start" },
  caption: { flex: 1, color: frame.muted, fontSize: 13, lineHeight: 17 },
  note: {
    paddingHorizontal: 8,
    color: frame.onCanvasMuted,
    fontSize: 13,
    lineHeight: 17,
  },
  error: { color: "#FFAB9E", fontSize: 13 },
});
