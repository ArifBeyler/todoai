import { EventTicket, TicketScreen } from "./EventTicket";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarPlus, CaretRight, ChatCircleDots, Check, Flag, X, type Icon } from "phosphor-react-native";
import { useRef, useState } from "react";
import { Image, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAB_BAR_HEIGHT } from "@/src/components/CustomTabBar";
import { DotLoader } from "@/src/pixel/DotLoader";
import { useAccount } from "@/src/social/account";
import { frame, PillButton } from "@/src/ui/frame";
import { PressScale } from "@/src/ui/motion";
import type { SampleEvent } from "./sampleEvents";

import { EventCarousel, type CarouselSelection } from "./EventCarousel";

export function EventMapControls({ selected, events, hasMore, onSelect, ...selection }: CarouselSelection & {
  selected?: string;
  events: readonly SampleEvent[];
  hasMore: boolean;
  onSelect: (id?: string) => void;
}) {
  useUiLanguage();
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const event = events.find((item) => item.id === selected);

  return (
    <View pointerEvents="box-none" style={[s.overlay, { bottom: TAB_BAR_HEIGHT + bottom + 10 }]}>
      {event ? (
        <EventDetails key={event.id} event={event} onClose={() => onSelect()} />
      ) : (
        <ScrollView style={[s.sheet, { maxHeight: height * 0.45 }]} contentContainerStyle={s.contents}
          bounces={false} keyboardShouldPersistTaps="handled">
          <>
            <Text accessibilityRole="header" style={s.title}>{uiText("Katılıma açık")}</Text>
            <Text accessibilityLiveRegion="polite" style={s.caption}>
              {events.length ? uiText("{{v1}} örnek etkinlik{{v2}}", [events.length, hasMore ? " " + uiText("· Sıradaki birazdan") : ""])
                : hasMore ? uiText("İlk örnek etkinlik birazdan belirecek.")
                : uiText("Etkinlikleri görmek için haritayı kaydır veya yakınlaştır.")}
            </Text>
            {!!events.length && <EventCarousel {...selection} onOpen={onSelect} cards={events.map(item => ({
              id: item.id, title: item.title, subtitle: item.time + " · " + item.location, image: item.image,
            }))} />}
          </>
        </ScrollView>
      )}
    </View>
  );
}

function EventDetails({ event, onClose }: { event: SampleEvent; onClose: () => void }) {
  useUiLanguage();
  const scroll = useRef<ScrollView>(null);
  const [tear, setTear] = useState(0);
  function confirmTicket() {
    scroll.current?.scrollToEnd({ animated: false });
    setTear(value => value + 1);
  }
  const owner = useAccount((s) => s.userId) ?? "local";
  const client = useQueryClient();
  const key = ["sample-event-rsvp", owner, event.id];
  const storageKey = `crushdot:sample-event:${owner}:${event.id}`;
  const [action, setAction] = useState<"message" | "report">();
  const rsvp = useQuery({
    queryKey: key,
    queryFn: async () => (await AsyncStorage.getItem(storageKey)) === "joined",
  });
  const save = useMutation({
    mutationFn: (going: boolean) => going
      ? AsyncStorage.setItem(storageKey, "joined")
      : AsyncStorage.removeItem(storageKey),
    onSuccess: (_, going) => {
      client.setQueryData(key, going);
      if (going) confirmTicket();
    },
  });

  return (
    <TicketScreen onClose={onClose}>
      <ScrollView ref={scroll} style={{ flex: 1 }} bounces={false} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled">
        <EventTicket title={event.title} cover={event.image} kind={uiText("Örnek etkinlik")}
          when={event.time} where={event.location} joined={!!rsvp.data} tear={tear}>
          <View style={s.detailBody}>
            <Text style={s.detail}>{event.detail}</Text>
            <View style={s.organizer}>
              <Image source={event.organizer.photo} style={s.hostPhoto} accessible={false} />
              <View style={s.rowText}>
                <Text style={s.name}>{event.organizer.name}</Text>
                <Text style={s.caption}>{uiText("Ev sahibi")}</Text>
              </View>
            </View>
            {save.isError || rsvp.isError
              ? <Text accessibilityRole="alert" style={s.error}>{uiText("Katılım bilgisi kaydedilemedi. Tekrar dene.")}</Text>
              : rsvp.data && <Text accessibilityLiveRegion="polite" style={s.caption}>{uiText("Örnek katılımın bu cihazda kaydedildi.")}</Text>}
          </View>
        </EventTicket>
      </ScrollView>
      <View style={s.actions}>
        <EventButton
          label={rsvp.isError ? uiText("Tekrar dene") : rsvp.data ? uiText("Katılımı kaldır") : uiText("Katıl")}
          icon={rsvp.data ? Check : CalendarPlus}
          tone={rsvp.data ? "joined" : "join"}
          busy={rsvp.isPending || save.isPending}
          onPress={() => {
            if (rsvp.isError) void rsvp.refetch();
            else save.mutate(!rsvp.data);
          }}
        />
        <EventButton label={uiText("Mesaj")} accessibilityLabel={uiText("Mesaj gönder")} icon={ChatCircleDots}
          tone="message" onPress={() => setAction("message")} />
        <EventButton label={uiText("Şikâyet")} accessibilityLabel={uiText("Şikâyet et")} icon={Flag}
          tone="report" onPress={() => setAction("report")} />
      </View>
      {action && (
        <EventAction mode={action} event={event} storageKey={storageKey} onClose={() => setAction(undefined)} />
      )}
    </TicketScreen>
  );
}

const actionColors = {
  join: frame.accentInk,
  joined: frame.success,
  message: frame.ink,
  report: "#922C20",
};

function EventButton({ label, accessibilityLabel = label, icon: ActionIcon, tone, busy, onPress }: {
  label: string;
  accessibilityLabel?: string;
  icon: Icon;
  tone: keyof typeof actionColors;
  busy?: boolean;
  onPress: () => void;
}) {
  useUiLanguage();
  const primary = tone === "join" || tone === "joined";
  const color = actionColors[tone];
  return (
    <View style={primary ? s.primaryActionSlot : s.secondaryActionSlot}>
      <PressScale accessibilityLabel={accessibilityLabel} disabled={busy} onPress={onPress}
        feedback="light" scale={0.93} hitSlop={0} style={[s.actionButton, s[tone]]}>
        {busy
          ? <DotLoader color={color} size={16} />
          : <>
              <ActionIcon size={22} color={color} weight={primary ? "fill" : "bold"} />
              <Text style={[s.actionLabel, { color }]}>{label}</Text>
            </>}
      </PressScale>
    </View>
  );
}

const REPORT_REASONS = ["Yanıltıcı etkinlik", "Uygunsuz içerik", "Güvenlik kaygısı", "Diğer"] as const;

function EventAction({ mode, event, storageKey, onClose }: {
  mode: "message" | "report";
  event: SampleEvent;
  storageKey: string;
  onClose: () => void;
}) {
  useUiLanguage();
  const message = mode === "message";
  const { bottom } = useSafeAreaInsets();
  const [draft, setDraft] = useState("");
  const [reason, setReason] = useState<(typeof REPORT_REASONS)[number]>();
  const [confirmation, setConfirmation] = useState(false);
  const key = `${storageKey}:${mode}`;
  const client = useQueryClient();
  const history = useQuery({
    queryKey: [key],
    enabled: message,
    queryFn: async (): Promise<string[]> => {
      const value = await AsyncStorage.getItem(key);
      const parsed: unknown = value ? JSON.parse(value) : [];
      return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      if (!message) {
        if (reason) await AsyncStorage.setItem(key, reason);
        return;
      }
      const next = [...(history.data ?? []), draft.trim()].slice(-20);
      await AsyncStorage.setItem(key, JSON.stringify(next));
      client.setQueryData([key], next);
    },
    onSuccess: () => {
      setConfirmation(true);
      setDraft("");
    },
  });
  const close = () => { if (!save.isPending) onClose(); };

  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={s.modal}>
        <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[s.dialog, { marginBottom: bottom + 12 }]}>
          <View style={s.dialogHeader}>
            <View style={s.rowText}>
              <Text accessibilityRole="header" style={s.title}>
                {message ? uiText("{{v1}}’e mesaj", [event.organizer.name]) : uiText("Etkinliği şikâyet et")}
              </Text>
              <Text style={s.caption} numberOfLines={2}>{event.title}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={uiText("Pencereyi kapat")} style={s.dialogClose} onPress={close}>
              <X size={18} weight="bold" color={frame.ink} />
            </Pressable>
          </View>
          {confirmation && !message ? (
            <>
              <Text accessibilityLiveRegion="polite" style={s.detail}>{uiText("Örnek şikâyetin bu cihazda kaydedildi.")}</Text>
              <PillButton label={uiText("Tamam")} onPress={close} />
            </>
          ) : message ? (
            <>
              <Text style={s.caption}>{uiText("Örnek sohbet. Yazdıkların bu cihazda kalır.")}</Text>
              {!!history.data?.length && (
                <ScrollView style={s.history} contentContainerStyle={s.historyContents}>
                  {history.data.slice(-5).map((item, index) => <Text key={index} style={s.bubble}>{item}</Text>)}
                </ScrollView>
              )}
              {history.isError
                ? <PillButton label={uiText("Mesajları tekrar yükle")} onPress={() => void history.refetch()} />
                : <TextInput value={draft} onChangeText={setDraft} maxLength={500} multiline
                    accessibilityLabel={uiText("Mesajın")} placeholder={uiText("Mesajını yaz…")} placeholderTextColor={frame.muted}
                    style={s.input} />}
              {confirmation && <Text accessibilityLiveRegion="polite" style={s.caption}>{uiText("Mesajın bu cihazda kaydedildi.")}</Text>}
              <PillButton label={uiText("Mesajı kaydet")} icon={ChatCircleDots} loading={save.isPending}
                disabled={!draft.trim() || history.isPending || history.isError} onPress={() => save.mutate()} />
            </>
          ) : (
            <>
              <Text style={s.caption}>{uiText("Örnek şikâyet. Seçimin bu cihazda kalır.")}</Text>
              <View style={s.reasons}>
                {REPORT_REASONS.map(item => (
                  <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: reason === item }}
                    disabled={save.isPending} onPress={() => setReason(item)}
                    style={[s.reason, reason === item && s.reasonSelected]}>
                    <Text style={s.reasonLabel}>{uiText(item)}</Text>
                    {reason === item && <Check size={15} color={frame.ink} weight="bold" />}
                  </Pressable>
                ))}
              </View>
              <PillButton label={uiText("Şikâyeti kaydet")} tone="danger" icon={Flag}
                disabled={!reason} loading={save.isPending} onPress={() => save.mutate()} />
            </>
          )}
          {save.isError && <Text accessibilityRole="alert" style={s.error}>{uiText("Kaydedilemedi. Tekrar dene.")}</Text>}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: { position: "absolute", left: 12, right: 12, alignItems: "center" },
  sheet: {
    width: "100%", maxWidth: 520, backgroundColor: frame.paper,
    borderRadius: 24, boxShadow: "0px 6px 22px rgba(0,0,0,0.28)",
  },
  contents: { padding: 13, gap: 7 },
  title: { color: frame.ink, fontSize: 19, fontWeight: "700", letterSpacing: -0.45 },
  caption: { color: frame.muted, fontSize: 13, lineHeight: 17 },
  row: {
    minHeight: 54, flexDirection: "row", alignItems: "center", paddingHorizontal: 8,
    paddingVertical: 6, borderRadius: 14, gap: 9, backgroundColor: frame.paperRaised,
  },
  pressed: { opacity: 0.75 },
  organizer: { flexDirection: "row", alignItems: "center", gap: 10, padding: 9, backgroundColor: frame.paperRaised, borderRadius: 14 },
  hostPhoto: { width: 42, height: 42, borderRadius: 11 },
  organizerThumb: { width: 34, height: 34, borderRadius: 9, backgroundColor: frame.paperRaised },
  rowText: { flex: 1 },
  name: { color: frame.ink, fontSize: 15, fontWeight: "700" },
  detailSheet: { borderRadius: 26, overflow: "hidden" },
  detailContents: { paddingBottom: 10 },
  cover: { width: "100%", height: 110, backgroundColor: frame.paperRaised },
  detailBody: { paddingHorizontal: 20, paddingVertical: 10, gap: 6 },
  eventTitle: { color: frame.ink, fontSize: 23, fontWeight: "800", letterSpacing: -0.65 },
  meta: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 6 },
  close: { position: "absolute", top: 9, right: 9, width: 44, height: 44, borderRadius: 22, backgroundColor: frame.paper,
    alignItems: "center", justifyContent: "center" },
  detail: { color: frame.ink, fontSize: 14, lineHeight: 19 },
  actions: { flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, borderTopWidth: 0 },
  primaryActionSlot: { flex: 1.25 },
  secondaryActionSlot: { flex: 1 },
  actionButton: {
    minHeight: 62, paddingVertical: 7, paddingHorizontal: 6, borderRadius: 15,
    alignItems: "center", justifyContent: "center", gap: 3, borderWidth: 1, borderBottomWidth: 4,
  },
  join: { backgroundColor: frame.accent, borderColor: "#88A742", borderBottomColor: "#6A852E" },
  joined: { backgroundColor: frame.successSoft, borderColor: "#A0B7A5", borderBottomColor: "#72937A" },
  message: { backgroundColor: frame.paperRaised, borderColor: "#AAA9A5", borderBottomColor: "#84827E" },
  report: { backgroundColor: frame.dangerSoft, borderColor: "#D79E95", borderBottomColor: "#B66F63" },
  actionLabel: { fontSize: 13, fontWeight: "800", textAlign: "center" },
  modal: { flex: 1, backgroundColor: "rgba(0,0,0,0.57)", justifyContent: "flex-end", alignItems: "center", paddingHorizontal: 12 },
  dialog: { width: "100%", maxWidth: 520, borderRadius: 25, backgroundColor: frame.paper, padding: 15, gap: 10 },
  dialogHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
  dialogClose: { width: 44, height: 44, borderRadius: 22, backgroundColor: frame.paperRaised, alignItems: "center", justifyContent: "center" },
  input: { minHeight: 80, maxHeight: 130, padding: 12, borderWidth: 1, borderColor: frame.line, borderRadius: 14, color: frame.ink, fontSize: 16, textAlignVertical: "top" },
  history: { maxHeight: 115 },
  historyContents: { gap: 5, alignItems: "flex-end" },
  bubble: { maxWidth: "90%", borderRadius: 12, backgroundColor: frame.accent, color: frame.accentInk, paddingVertical: 6, paddingHorizontal: 10 },
  reasons: { gap: 5 },
  reason: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44, borderRadius: 12, paddingHorizontal: 11, backgroundColor: frame.paperRaised },
  reasonSelected: { backgroundColor: frame.accent },
  reasonLabel: { color: frame.ink, fontSize: 14, fontWeight: "600" },
  error: { color: frame.danger, fontSize: 13 },
});
