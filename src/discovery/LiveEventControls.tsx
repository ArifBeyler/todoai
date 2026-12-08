import { createURL } from "expo-linking";
import { EventTicket, TicketScreen } from "./EventTicket";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Live events sheet (EXPO_PUBLIC_LIVE_EVENTS=1 only). Mirrors the layout of
// EventMapControls (samples) but every row, count and state comes from the
// server through liveEvents.ts (20261217_events.sql). Hosts are pixel
// portraits; the map marker is the area centre; attendees are a count.
import { router, type Href } from "expo-router";
import {
  ArrowUpRight, MapPin, Ticket, ArrowClockwise, CalendarCheck, CalendarPlus, CaretRight, ChatCircleDots, Check, Flag, Plus,
  Prohibit, Users, X, type Icon,
} from "phosphor-react-native";
import { useRef, useState, type ReactNode } from "react";
import {
  Alert, Image, Modal, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAB_BAR_HEIGHT } from "@/src/components/CustomTabBar";
import { openThread } from "@/src/messages/direct";
import { DotLoader } from "@/src/pixel/DotLoader";
import { useAccount } from "@/src/social/account";
import { frame, PillButton } from "@/src/ui/frame";
import { DISCOVERY_ACTIVITIES } from "./activities";
import { LiveEventForm } from "./LiveEventForm";
import {
  EVENT_CHAT_RULE, EVENT_REPORT_REASONS, formatEventTime, useCreateLiveEvent, useLiveEventAction,
  type EventReportReason, type LiveEvent, type LiveEvents,
} from "./liveEvents";

const openNearby = () => router.setParams({ view: "map", focus: "" });
// Private host–guest plans live on their own screen (app/events/plans.tsx);
// this sheet only links there and never reads them.
const openPlans = (eventId?: string) =>
  router.push((eventId ? `/events/plans?event=${encodeURIComponent(eventId)}` : "/events/plans") as Href);

import { EventCarousel, type CarouselSelection } from "./EventCarousel";

export function LiveEventControls({ live, selected, onSelect, ...selection }: CarouselSelection & {
  live: LiveEvents;
  selected?: string;
  onSelect: (id?: string) => void;
}) {
  useUiLanguage();
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const event = live.events.find((e) => e.selection === selected);
  const area = live.areas.find((a) => a.id === selected);
  const shown = area ? live.events.filter((e) => area.eventIds.includes(e.selection)) : live.events;
  const ok = live.state === "ok";
  const closeWith = (message: string) => { setNotice(message); onSelect(); };

  return (
    <View pointerEvents="box-none" style={[s.overlay, { bottom: TAB_BAR_HEIGHT + bottom + 10 }]}>
      {event ? (
        <LiveEventDetails key={event.id} event={event} onClose={() => onSelect()}
          onReported={() => closeWith(uiText("Şikâyetin alındı. Ev sahibini engelledin; bu etkinliği artık görmeyeceksin."))}
          onCancelled={() => closeWith(uiText("Etkinliğin iptal edildi."))} />
      ) : (
        <ScrollView style={[s.sheet, { maxHeight: height * 0.45 }]} contentContainerStyle={s.contents}
          bounces={false} keyboardShouldPersistTaps="handled">
          <View style={s.headerRow}>
            <View style={s.rowText}>
              <View style={s.regionLine}>
                <MapPin size={17} color={frame.ink} weight="bold" />
                <Text accessibilityRole="header" style={s.regionLabel} numberOfLines={2}>
                  {ok && live.areaStatus === "visible" ? live.areaLabel : uiText("Yakınındaki etkinlikler")}
                </Text>
              </View>
            </View>
            {ok && (
              <Pressable accessibilityRole="button" accessibilityLabel={uiText("Planlarım")} onPress={() => openPlans()}
                style={s.iconButton}>
                <CalendarCheck size={19} weight="bold" color={frame.ink} />
              </Pressable>
            )}
            {ok && (
              <Pressable accessibilityRole="button" accessibilityLabel={uiText("Etkinlikleri yenile")}
                accessibilityState={{ busy: live.fetching }} disabled={live.fetching} onPress={live.refresh} style={s.iconButton}>
                {live.fetching ? <DotLoader color={frame.ink} size={14} /> : <ArrowClockwise size={18} weight="bold" color={frame.ink} />}
              </Pressable>
            )}
          </View>
          {notice && <Text accessibilityLiveRegion="polite" style={s.notice}>{notice}</Text>}
          <SheetBody {...selection} live={live} shown={shown} filtered={!!area} onSelect={onSelect}
            onCreate={() => { setNotice(null); setCreating(true); }} />
        </ScrollView>
      )}
      {creating && ok && (
        <CreateEvent live={live} onClose={() => setCreating(false)}
          onCreated={(selection) => {
            setCreating(false);
            setNotice(uiText("Etkinliğin yayında."));
            if (selection) onSelect(selection);
          }} />
      )}
    </View>
  );
}

function SheetBody({ live, shown, filtered, onSelect, onCreate, ...selection }: CarouselSelection & {
  live: LiveEvents; shown: LiveEvent[]; filtered: boolean; onSelect: (id?: string) => void; onCreate: () => void;
}) {
  useUiLanguage();
  if (live.state === undefined || live.loading) {
    return (
      <View style={s.loading} accessibilityLiveRegion="polite">
        <DotLoader color={frame.ink} size={16} />
        <Text style={s.caption}>{uiText("Etkinlikler yükleniyor…")}</Text>
      </View>
    );
  }
  switch (live.state) {
    case "unsupported":
      return <Text style={s.detail}>{uiText("Canlı etkinlikler bu sürümde kullanılamıyor.")}</Text>;
    case "not_signed_in":
    case "not_real_account":
      return (
        <>
          <Text style={s.detail}>{uiText("Etkinlikleri görmek, katılmak ve etkinlik açmak için hesabını bağla.")}</Text>
          <PillButton label={uiText("Hesabını bağla")} onPress={() => router.push("/account")} />
        </>
      );
    case "age_restricted":
      return <Text style={s.detail}>{uiText("Etkinlikler 18 yaş üstü hesaplara açık. Doğum tarihin profilinde kayıtlı olmalı.")}</Text>;
    case "restricted":
      return <Text style={s.detail}>{uiText("Hesabın şu anda etkinliklere katılamıyor.")}</Text>;
  }
  if (live.error && !live.events.length) {
    return (
      <>
        <Text accessibilityRole="alert" style={s.error}>{live.error}</Text>
        <PillButton label={uiText("Tekrar dene")} icon={ArrowClockwise} loading={live.fetching} onPress={live.refresh} />
      </>
    );
  }
  return (
    <>
      {live.error && <Text accessibilityRole="alert" style={s.error}>{uiText("Liste yenilenemedi. Son bilinen hâli görüyorsun.")}</Text>}

      {filtered && (
        <Pressable accessibilityRole="button" onPress={() => onSelect()} style={s.link}>
          <Text style={s.linkLabel}>{uiText("Tüm etkinlikleri göster")}</Text>
        </Pressable>
      )}
      {!shown.length && (
        <View style={s.emptyCard}>
          <View accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.art}>
            <View style={s.backTicket} />
            <View style={s.frontTicket}>
              <Ticket color={frame.accentInk} size={30} weight="fill" />
              <View style={s.stubLine}/>
            </View>
          </View>
          <View style={s.emptyCopy}>
            <Text accessibilityRole="header" style={s.emptyTitle}>
              {uiText(live.areaStatus === "visible" ? "İlk etkinliği sen aç" : "Bölgende neler var?")}
            </Text>
            <Pressable accessibilityRole="button" onPress={live.areaStatus === "visible" ? onCreate : openNearby} style={s.emptyButton}>
              <Text style={s.emptyAction}>{uiText(live.areaStatus === "visible" ? "Etkinlik oluştur" : "Yakındakiler’e git")}</Text>
              <ArrowUpRight size={15} weight="bold" color={frame.accentInk}/>
            </Pressable>
          </View>
        </View>
      )}
      {shown.some(e => !e.started) && <>
        <EventCarousel {...selection} onOpen={onSelect} cards={shown.filter(e => !e.started).map(e => ({
          id: e.selection, title: e.title, image: { uri: e.host.image },
          subtitle: [formatEventTime(e.startsAt), e.place, badge(e)].filter(Boolean).join(" · "),
        }))} />
      </>}
      {shown.filter(e => e.started).map((e) => {
        const tag = badge(e);
        return (
          <Pressable key={e.id} accessibilityRole="button"
            accessibilityLabel={uiText("{{v1}}, {{v2}}{{v3}}, düzenleyen {{v4}}{{v5}}", [e.title, formatEventTime(e.startsAt), e.place ? ", " + e.place : "", e.host.name, tag ? ", " + tag : ""])}
            onPress={() => onSelect(e.selection)}>
            {({ pressed }) => (
              <View style={[s.row, pressed && s.pressed, e.started && s.muted]}>
                <Image source={{ uri: e.host.image }} style={s.thumb} accessible={false} />
                <View style={s.rowText}>
                  <Text style={s.name} numberOfLines={1}>{e.title}</Text>
                  <Text style={s.caption} numberOfLines={1}>
                    {formatEventTime(e.startsAt)}{e.place ? ` · ${e.place}` : ""}
                  </Text>
                </View>
                {tag && <Text style={s.badge}>{tag}</Text>}
                <CaretRight size={16} color={frame.muted} />
              </View>
            )}
          </Pressable>
        );
      })}
      {(shown.length > 0 || live.areaStatus !== "visible") && live.cell && <PillButton label={uiText("Etkinlik oluştur")} icon={Plus} tone="light" style={{ backgroundColor: frame.accent }} onPress={onCreate} />}
      {shown.length > 0 && live.areaStatus !== "visible" && (
        <Pressable accessibilityRole="button" onPress={openNearby} style={s.nearbyLink}>
          <MapPin size={15} color={frame.ink}/><Text style={s.nearbyLabel}>{uiText("Bölge ayarları")}</Text><CaretRight size={14} color={frame.muted}/>
        </Pressable>
      )}
    </>
  );
}

function badge(e: LiveEvent) {
  if (e.mine) return uiText("Senin");
  if (e.attending) return uiText("Katılıyorsun");
  if (e.started) return uiText("Başladı");
  return null;
}

function CreateEvent({ live, onClose, onCreated }: {
  live: LiveEvents; onClose: () => void; onCreated: (selection: string | null) => void;
}) {
  useUiLanguage();
  const create = useCreateLiveEvent(live.cell);
  return (
    <LiveEventForm areaLabel={live.areaLabel} busy={create.busy} error={create.error} onClose={onClose}
      onSubmit={async (draft) => {
        const result = await create.create(draft);
        if (result !== undefined) onCreated(result);
      }} />
  );
}

function LiveEventDetails({ event, onClose, onReported, onCancelled }: {
  event: LiveEvent; onClose: () => void; onReported: () => void; onCancelled: () => void;
}) {
  useUiLanguage();
  const scroll = useRef<ScrollView>(null);
  const [tear, setTear] = useState(0);
  function confirmTicket() {
    scroll.current?.scrollToEnd({ animated: false });
    setTear(value => value + 1);
  }
  const owner = useAccount((a) => a.userId);
  const action = useLiveEventAction(event);
  const [dialog, setDialog] = useState<"report" | "cancel">();
  const activity = DISCOVERY_ACTIVITIES.find((a) => a.id === event.activity)?.label;
  const joinBusy = action.busy === "attend" || action.busy === "withdraw";

  return (
    <TicketScreen onClose={onClose}>
      <ScrollView ref={scroll} style={{ flex: 1 }} bounces={false} contentContainerStyle={{ flexGrow: 1 }}>
        <EventTicket title={event.title} cover={{ uri: event.host.image }}
          kind={[uiText("Etkinlik"), activity].filter(Boolean).join(" · ")}
          when={formatEventTime(event.startsAt) + (event.started ? " " + uiText("· başladı") : "")}
          where={(event.place ?? uiText("Buluşma yeri belirtilmedi")) + " " + uiText("· yaklaşık bölge")}
          joined={event.attending} tear={tear}>
          <View style={s.detailBody}>
            <View style={s.meta}>
              <Users size={15} color={frame.muted} />
              <Text style={s.caption}>{event.attendees}{" " + uiText("kişi katılıyor")}</Text>
            </View>
            <View style={s.host}>
              <Image source={{ uri: event.host.image }} style={s.hostPhoto} accessible={false} />
              <View style={s.rowText}>
                <Text style={s.name}>{event.mine ? uiText("Sen") : event.host.name}</Text>
                <Text style={s.caption}>{event.mine ? uiText("Bu etkinliği sen düzenliyorsun") : uiText("Ev sahibi")}</Text>
              </View>
            </View>
            {event.mine && !event.started && (
              <Pressable accessibilityRole="button" style={s.link} onPress={async () => {
                const url = createURL("events/invite", { queryParams: { event: event.id } });
                const message = uiText("{{v1}} etkinliğine gelir misin? {{v2}}", [event.title, formatEventTime(event.startsAt)]);
                try {
                  await Share.share({ message: message + "\n" + url });
                } catch {
                  Alert.alert(uiText("Davet paylaşılamadı. Tekrar dene."));
                }
              }}>
                <Text style={s.linkLabel}>{uiText("Arkadaşını davet et")}</Text>
              </Pressable>
            )}
            {!event.mine && (
              <Text style={s.caption}>
                {event.chatPeer ? uiText("Ev sahibiyle mevcut sohbetinden yazabilirsin.") : uiText(EVENT_CHAT_RULE)}
              </Text>
            )}
            {action.error && <Text accessibilityRole="alert" style={s.error}>{action.error}</Text>}
            {!event.mine && !event.attending && !event.started && <Text style={s.caption}>{uiText("Katıldığında ev sahibi takma adını ortak planınızda görür.")}</Text>}
            {(event.attending || (event.mine && event.attendees > 0)) && (
              <Pressable accessibilityRole="button" accessibilityLabel={uiText("Bu etkinliğin planını Planlarım’da gör")}
                onPress={() => openPlans(event.id)} style={s.link}>
                <Text style={s.linkLabel}>{uiText("Planlarım’da gör")}</Text>
              </Pressable>
            )}
          </View>
        </EventTicket>
      </ScrollView>
      <View style={s.actions}>
        {event.mine ? (
          <ActionButton label={uiText("Etkinliği iptal et")} icon={Prohibit} tone="report" primary
            busy={action.busy === "cancel"} onPress={() => { action.reset(); setDialog("cancel"); }} />
        ) : (
          <>
            <ActionButton
              label={event.attending ? uiText("Katılımı kaldır") : event.started ? uiText("Başladı") : uiText("Katıl")}
              icon={event.attending ? Check : CalendarPlus} tone={event.attending ? "joined" : "join"} primary
              // Leaving is always possible; joining only before the start.
              disabled={(!event.attending && event.started) || (!!action.busy && !joinBusy)}
              busy={joinBusy}
              onPress={async () => {
                const joining = !event.attending;
                if (await action.run(joining ? "attend" : "withdraw") && joining) confirmTicket();
              }} />
            {event.chatPeer && (
              <ActionButton label={uiText("Mesaj")} icon={ChatCircleDots} tone="message"
                onPress={() => {
                  // Only into the chat that already exists, as the same account.
                  if (event.chatPeer && owner && useAccount.getState().userId === owner) openThread(event.chatPeer);
                }} />
            )}
            <ActionButton label={uiText("Şikâyet")} icon={Flag} tone="report" disabled={!!action.busy}
              onPress={() => { action.reset(); setDialog("report"); }} />
          </>
        )}
      </View>
      {dialog === "report" && (
        <ReportDialog event={event} busy={action.busy === "report"} error={action.error}
          onClose={() => setDialog(undefined)}
          onSubmit={async (reason) => { if (await action.run("report", reason)) onReported(); }} />
      )}
      {dialog === "cancel" && (
        <ConfirmCancel event={event} busy={action.busy === "cancel"} error={action.error}
          onClose={() => setDialog(undefined)}
          onConfirm={async () => { if (await action.run("cancel")) onCancelled(); }} />
      )}
    </TicketScreen>
  );
}

const actionColors = { join: frame.accentInk, joined: frame.success, message: frame.ink, report: "#922C20" };

function ActionButton({ label, icon: ActionIcon, tone, primary, busy, disabled, onPress }: {
  label: string; icon: Icon; tone: keyof typeof actionColors; primary?: boolean;
  busy?: boolean; disabled?: boolean; onPress: () => void;
}) {
  useUiLanguage();
  const color = actionColors[tone];
  return (
    <View style={primary ? s.primarySlot : s.secondarySlot}>
      <Pressable accessibilityRole="button" accessibilityLabel={label}
        accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy} onPress={onPress}
        style={({ pressed }) => [s.actionButton, s[tone], (pressed || disabled) && s.pressed]}>
        {busy ? <DotLoader color={color} size={16} /> : (
          <>
            <ActionIcon size={22} color={color} weight={primary ? "fill" : "bold"} />
            <Text style={[s.actionLabel, { color }]}>{label}</Text>
          </>
        )}
      </Pressable>
    </View>
  );
}

function Dialog({ title, subtitle, busy, onClose, children }: {
  title: string; subtitle: string; busy: boolean; onClose: () => void; children: ReactNode;
}) {
  useUiLanguage();
  const { bottom } = useSafeAreaInsets();
  const close = () => { if (!busy) onClose(); };
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <View style={s.modal}>
        <Pressable accessible={false} onPress={close} style={StyleSheet.absoluteFill} />
        <View accessibilityViewIsModal style={[s.dialog, { marginBottom: bottom + 12 }]}>
          <View style={s.headerRow}>
            <View style={s.rowText}>
              <Text accessibilityRole="header" style={s.title}>{title}</Text>
              <Text style={s.caption} numberOfLines={2}>{subtitle}</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel={uiText("Pencereyi kapat")} disabled={busy}
              style={s.iconButton} onPress={close}>
              <X size={18} weight="bold" color={frame.ink} />
            </Pressable>
          </View>
          {children}
        </View>
      </View>
    </Modal>
  );
}

function ReportDialog({ event, busy, error, onClose, onSubmit }: {
  event: LiveEvent; busy: boolean; error: string | null; onClose: () => void; onSubmit: (r: EventReportReason) => void;
}) {
  useUiLanguage();
  const [reason, setReason] = useState<EventReportReason>();
  return (
    <Dialog title={uiText("Etkinliği şikâyet et")} subtitle={event.title} busy={busy} onClose={onClose}>
      <Text style={s.caption}>{uiText("Şikâyetin incelemeye gider ve ev sahibi kimin şikâyet ettiğini görmez. Şikâyet ettiğinde ev sahibini engellersin: aranızda arkadaşlık varsa kaldırılır, katılımın biter ve etkinlik senden gizlenir.")}</Text>
      <View style={s.reasons}>
        {EVENT_REPORT_REASONS.map((r) => (
          <Pressable key={r.id} accessibilityRole="radio" accessibilityState={{ checked: reason === r.id }}
            disabled={busy} onPress={() => setReason(r.id)} style={[s.reason, reason === r.id && s.reasonSelected]}>
            <Text style={s.reasonLabel}>{r.label}</Text>
            {reason === r.id && <Check size={15} color={frame.ink} weight="bold" />}
          </Pressable>
        ))}
      </View>
      {error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <PillButton label={uiText("Şikâyet et ve engelle")} tone="danger" icon={Flag} disabled={!reason} loading={busy}
        onPress={() => { if (reason) onSubmit(reason); }} />
    </Dialog>
  );
}

function ConfirmCancel({ event, busy, error, onClose, onConfirm }: {
  event: LiveEvent; busy: boolean; error: string | null; onClose: () => void; onConfirm: () => void;
}) {
  useUiLanguage();
  return (
    <Dialog title={uiText("Etkinliği iptal et")} subtitle={event.title} busy={busy} onClose={onClose}>
      <Text style={s.detail}>{uiText("Etkinlik herkesin listesinden kalkar ve yeni katılım alınmaz. Bu işlem geri alınamaz.")}</Text>
      {error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
      <PillButton label={uiText("İptal et")} tone="danger" icon={Prohibit} loading={busy} onPress={onConfirm} />
      <PillButton label={uiText("Vazgeç")} tone="light" disabled={busy} onPress={onClose} />
    </Dialog>
  );
}

const s = StyleSheet.create({
  overlay: { position: "absolute", left: 12, right: 12, alignItems: "center" },
  sheet: { width: "100%", maxWidth: 520, backgroundColor: frame.paper, borderRadius: 24, boxShadow: "0px 6px 22px rgba(0,0,0,0.28)" },
  contents: { padding: 13, gap: 8 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { color: frame.ink, fontSize: 19, fontWeight: "700", letterSpacing: -0.45 },
  caption: { color: frame.muted, fontSize: 13, lineHeight: 17 },
  notice: { color: frame.success, fontSize: 13, fontWeight: "600" },
  iconButton: { width: 44, height: 44, borderRadius: 22, backgroundColor: frame.paperRaised, alignItems: "center", justifyContent: "center" },
  loading: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 },
  regionLine: { flexDirection: "row", alignItems: "center", gap: 6 },
  regionLabel: { flexShrink: 1, fontSize: 16, color: frame.ink, fontWeight: "700", letterSpacing: -0.4 },
  emptyCard: { flexDirection: "row", alignItems: "center", backgroundColor: frame.canvasRaised, borderRadius: 18, paddingVertical: 15, paddingHorizontal: 12, gap: 10 },
  art: { width: 72, height: 82, alignItems: "center", justifyContent: "center" },
  backTicket: { position: "absolute", width: 48, height: 62, borderRadius: 9, backgroundColor: "#68784C", transform: [{ rotate: "-19deg" }, { translateX: -6 }] },
  frontTicket: { width: 48, height: 65, borderRadius: 9, backgroundColor: frame.accent, alignItems: "center", justifyContent: "space-evenly", transform: [{ rotate: "12deg" }] },
  stubLine: { width: 32, borderColor: frame.accentDeep, borderStyle: "dashed", borderTopWidth: 1 },
  emptyCopy: { flex: 1, alignItems: "flex-start", gap: 7 },
  emptyTitle: { fontWeight: "800", fontSize: 22, letterSpacing: -0.8, color: frame.onCanvas },
  emptyButton: { minHeight: 44, borderRadius: 22, backgroundColor: frame.accent, paddingHorizontal: 14, flexDirection: "row", alignItems: "center", gap: 6 },
  emptyAction: { color: frame.accentInk, fontSize: 14, fontWeight: "700" },
  nearbyLink: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", minHeight: 44 },
  nearbyLabel: { color: frame.ink, fontSize: 14, fontWeight: "600" },
  link: { minHeight: 32, justifyContent: "center", alignSelf: "flex-start" },
  linkLabel: { color: frame.ink, fontSize: 14, fontWeight: "700", textDecorationLine: "underline" },
  row: { minHeight: 54, flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingVertical: 6,
    borderRadius: 14, gap: 9, backgroundColor: frame.paperRaised },
  pressed: { opacity: 0.7 },
  muted: { opacity: 0.6 },
  thumb: { width: 38, height: 34, borderRadius: 9, backgroundColor: frame.canvasRaised },
  rowText: { flex: 1 },
  name: { color: frame.ink, fontSize: 15, fontWeight: "700" },
  badge: { fontSize: 11, fontWeight: "800", color: frame.accentInk, backgroundColor: frame.accent, borderRadius: 8,
    paddingHorizontal: 7, paddingVertical: 3, overflow: "hidden" },
  detailSheet: { borderRadius: 26, overflow: "hidden" },
  detailContents: { paddingBottom: 10 },
  cover: { width: "100%", height: 110, backgroundColor: frame.canvasRaised },
  detailBody: { paddingHorizontal: 20, paddingVertical: 10, gap: 6 },
  eventTitle: { color: frame.ink, fontSize: 23, fontWeight: "800", letterSpacing: -0.65 },
  meta: { flexDirection: "row", alignItems: "center", gap: 6 },
  detail: { color: frame.ink, fontSize: 14, lineHeight: 19 },
  host: { flexDirection: "row", alignItems: "center", gap: 10, padding: 9, backgroundColor: frame.paperRaised, borderRadius: 14 },
  hostPhoto: { width: 46, height: 42, borderRadius: 11, backgroundColor: frame.canvasRaised },
  close: { position: "absolute", top: 9, right: 9, width: 44, height: 44, borderRadius: 22, backgroundColor: frame.paper,
    alignItems: "center", justifyContent: "center" },
  actions: { flexDirection: "row", gap: 8, paddingHorizontal: 12, paddingTop: 10, paddingBottom: 12, borderTopWidth: 0 },
  primarySlot: { flex: 1.25 },
  secondarySlot: { flex: 1 },
  actionButton: { minHeight: 62, paddingVertical: 7, paddingHorizontal: 6, borderRadius: 15, alignItems: "center",
    justifyContent: "center", gap: 3, borderWidth: 1, borderBottomWidth: 4 },
  join: { backgroundColor: frame.accent, borderColor: "#88A742", borderBottomColor: "#6A852E" },
  joined: { backgroundColor: frame.successSoft, borderColor: "#A0B7A5", borderBottomColor: "#72937A" },
  message: { backgroundColor: frame.paperRaised, borderColor: "#AAA9A5", borderBottomColor: "#84827E" },
  report: { backgroundColor: frame.dangerSoft, borderColor: "#D79E95", borderBottomColor: "#B66F63" },
  actionLabel: { fontSize: 13, fontWeight: "800", textAlign: "center" },
  modal: { flex: 1, backgroundColor: "rgba(0,0,0,0.57)", justifyContent: "flex-end", alignItems: "center", paddingHorizontal: 12 },
  dialog: { width: "100%", maxWidth: 520, borderRadius: 25, backgroundColor: frame.paper, padding: 15, gap: 10 },
  reasons: { gap: 5 },
  reason: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 44, borderRadius: 12,
    paddingHorizontal: 11, backgroundColor: frame.paperRaised },
  reasonSelected: { backgroundColor: frame.accent },
  reasonLabel: { color: frame.ink, fontSize: 14, fontWeight: "600" },
  error: { color: frame.danger, fontSize: 13 },
});
