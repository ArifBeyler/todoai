import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { Plus } from "phosphor-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Image, Platform, StyleSheet, Text, View, type FlatList } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AvatarButton, GlassButton } from "@/src/components/HeaderButtons";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { TaskCard } from "@/src/components/TaskCard";
import { useTodoStore, type TodoItemModel } from "@state/useTodoStore";
import { frame, TAB_SCROLL_PADDING } from "@/src/ui/frame";
import { enterAt, haptic, layoutSpring, PressScale } from "@/src/ui/motion";
import { useSessionStore } from "@state/useSessionStore";
import { defaultAvatar } from "@/src/pixel/scene";
import { LockedFrameTile } from "@/src/together/LockedFrameTile";
import { PendingInvites } from "@/src/together/PendingInvites";
import { pixelPortrait, useTaskInvites, type SentInvite, type SharedTask } from "@/src/together/taskInvites";

type FilterKey = "all" | "open" | "repeat" | "done";

const filters: { key: FilterKey; label: string }[] = [
  { key: "all", get label() { return uiText("Tümü"); } },
  { key: "open", get label() { return uiText("Açık"); } },
  { key: "repeat", get label() { return uiText("Tekrar"); } },
  { key: "done", get label() { return uiText("Bitenler"); } },
];

const EMPTY_FILTER_TEXT: Record<FilterKey, string> = {
  all: "",
  get open() { return uiText("Açık görev kalmadı."); },
  get repeat() { return uiText("Tekrarlayan görev yok."); },
  get done() { return uiText("Henüz tamamlanan görev yok."); },
};

// Every create action goes to the manual form (route owned by the create flow).
const addTask = () => router.push("/todo/create" as Href);

const banner = require("../../assets/images/tasks/planner-desk.jpg");

type Item = { kind: "task"; todo: TodoItemModel } | { kind: "shared"; task: SharedTask };
type Row = Item | { kind: "divider"; count: number };

const DIVIDER_KEY = "__completed-divider";

/**
 * Active tasks first in store order (newest first), then completed tasks in the
 * order they were finished, so a just-checked task lands at the very bottom and
 * an un-checked one returns to its original slot. Both orders are stable.
 * Accepted shared tasks (newest acceptance first) lead the active group.
 */
function orderItems(todos: TodoItemModel[], shared: SharedTask[]) {
  const items: Item[] = [
    ...shared.map(task => ({ kind: "shared", task }) as Item),
    ...todos.map(todo => ({ kind: "task", todo }) as Item),
  ];
  const active: Item[] = [];
  const done: { item: Item; index: number }[] = [];
  items.forEach((item, index) => {
    if (itemOf(item).isCompleted) done.push({ item, index });
    else active.push(item);
  });
  done.sort((a, b) => (itemOf(a.item).completedAt ?? "").localeCompare(itemOf(b.item).completedAt ?? "") || a.index - b.index);
  return { active, done: done.map(d => d.item) };
}

const itemOf = (i: Item) => (i.kind === "task" ? i.todo : i.task);
const isRepeating = (i: Item) => i.kind === "task" && i.todo.recurrence !== "once";

export default function TasksScreen() {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  const todos = useTodoStore(s => s.todos);
  const toggle = useTodoStore(s => s.toggleTodo);
  const error = useTodoStore(s => s.generationError);
  const clearError = useTodoStore(s => s.clearGenerationError);
  // "Tümü" is the default: completed tasks stay visible at the bottom.
  const [filter, setFilter] = useState<FilterKey>("all");
  const list = useRef<FlatList<Row>>(null);
  const { show, shared: sharedParam } = useLocalSearchParams<{ show?: string; shared?: string }>();
  // Task invitations: the signed-in account's persisted shared tasks, or the
  // in-memory sample flow with EXPO_PUBLIC_TASK_INVITE_PREVIEW=1 (never stored).
  const [animateTaskOrder, setAnimateTaskOrder] = useState(true);
  const selfAvatar = useSessionStore(st => st.pixelAvatar) ?? defaultAvatar;
  const invites = useTaskInvites(selfAvatar);
  const { finishPeerPreview } = invites;
  const selfUri = useMemo(() => pixelPortrait(selfAvatar), [selfAvatar]);
  const [openShared, setOpenShared] = useState<string | null>(null);
  const [scrollTo, setScrollTo] = useState<string | null>(null);

  // Home's "Görevlerim" link (show=open): open tasks are already at the top of
  // the default list, so reset to it and scroll up instead of hiding completed.
  useEffect(() => {
    if (show !== "open") return;
    setFilter("all");
    list.current?.scrollToOffset({ offset: 0, animated: false });
    router.setParams({ show: undefined });
  }, [show]);

  // Journal's shared frame (shared=<task id>): open that row with its joint
  // frame in the default list once the account's rows have it.
  const sharedHere = !!sharedParam && invites.shared.some(t => t.id === sharedParam);
  useEffect(() => {
    if (!sharedParam) return;
    if (!sharedHere) {
      // Rows still loading: wait. Loaded without it (other account, unfriended): drop the param.
      if (!invites.loading) router.setParams({ shared: undefined });
      return;
    }
    setFilter("all");
    setOpenShared(sharedParam);
    setScrollTo(sharedParam);
    router.setParams({ shared: undefined });
  }, [sharedParam, sharedHere, invites.loading]);

  const { active, done } = useMemo(() => orderItems(todos, invites.shared), [todos, invites.shared]);
  const completed = done.length;
  const open = active.length;
  const total = completed + open;

  const rows = useMemo<Row[]>(() => {
    if (filter === "open") return active;
    if (filter === "done") return done;
    const keep = (i: Item) => filter !== "repeat" || isRepeating(i);
    const a = active.filter(keep);
    const d = done.filter(keep);
    return [...a, ...(d.length ? [{ kind: "divider", count: d.length } as Row] : []), ...d];
  }, [filter, active, done]);

  // Bring the row opened from the journal into view.
  useEffect(() => {
    if (!scrollTo) return;
    const index = rows.findIndex(r => r.kind === "shared" && r.task.id === scrollTo);
    setScrollTo(null);
    if (index < 0) return;
    const id = requestAnimationFrame(() =>
      list.current?.scrollToIndex({ index, animated: true, viewPosition: 0.2 }));
    return () => cancelAnimationFrame(id);
  }, [scrollTo, rows]);

  const { pending, accept, decline, toggleShared, busy } = invites;

  // Feedback only after the change is saved; a failed write leaves the row as
  // it was and the screen shows the error notice instead.
  const onAccept = useCallback(async (id: string) => {
    const invite = pending.find(i => i.id === id);
    if (!invite || busy.has(id)) return;
    haptic("select");
    if (!(await accept(id))) {
      AccessibilityInfo.announceForAccessibility(uiText("Davet kabul edilemedi"));
      return;
    }
    setAnimateTaskOrder(true);
    // Keep the new row visible where it lands (it is open and not repeating).
    setFilter(f => (f === "open" ? f : "all"));
    haptic("success");
    AccessibilityInfo.announceForAccessibility(uiText("{{v1}}, {{v2}} ile görevlerine eklendi", [invite.title, invite.from.name]));
  }, [pending, accept, busy]);

  const onDecline = useCallback(async (id: string) => {
    const invite = pending.find(i => i.id === id);
    if (!invite || busy.has(id)) return;
    if (!(await decline(id))) {
      AccessibilityInfo.announceForAccessibility(uiText("Davet yanıtlanamadı"));
      return;
    }
    setAnimateTaskOrder(true);
    AccessibilityInfo.announceForAccessibility(uiText("{{v1}} davetini yok saydın", [invite.from.name]));
  }, [pending, decline, busy]);

  const onToggleShared = useCallback(async (task: SharedTask) => {
    if (busy.has(task.id)) return;
    const title = task.invite.title;
    haptic("select");
    if (!(await toggleShared(task.id))) {
      AccessibilityInfo.announceForAccessibility(uiText("{{v1}} kaydedilemedi", [title]));
      return;
    }
    setAnimateTaskOrder(true);
    const nowDone = !task.isCompleted;
    // Finishing second opens the row so the joint frame is in view once it arrives.
    if (nowDone && task.peerDone) setOpenShared(task.id);
    AccessibilityInfo.announceForAccessibility(!nowDone ? uiText("{{v1}} tekrar açık", [title]) : task.peerDone ? uiText("İkiniz de tamamladınız") : uiText("{{v1}} tamamlandı", [title]));
    if (nowDone) haptic("success");
  }, [toggleShared, busy]);

  const onToggle = useCallback((id: string) => {
    // Commit right away; read the live state so a stale render can't mislabel the haptic.
    const task = useTodoStore.getState().todos.find(t => t.id === id);
    if (!task) return;
    const wasDone = task.isCompleted;
    setAnimateTaskOrder(true);
    toggle(id);
    AccessibilityInfo.announceForAccessibility(wasDone ? uiText("{{v1}} tekrar açık", [task.title]) : uiText("{{v1}} tamamlandı", [task.title]));
    haptic(wasDone ? "select" : "success");
  }, [toggle]);

  const renderItem = useCallback(({ item }: { item: Row }) => {
    if (item.kind === "divider") {
      return (
        <View style={s.divider} accessibilityRole="header">
          <Text style={s.dividerText}>{uiText("Tamamlananlar ·") + " "}{item.count}</Text>
          <View style={s.dividerLine} />
        </View>
      );
    }
    if (item.kind === "shared") {
      const task = item.task;
      const { invite } = task;
      const peer = invite.from.name;
      const expanded = openShared === task.id;
      const saving = invites.busy.has(task.id);
      // The frame comes from the server's immutable spec; once it exists it stays.
      const ready = !!task.frameUri;
      const count = ready ? 2 : Number(task.isCompleted) + Number(task.peerDone);
      const progressLabel = saving ? uiText("Kaydediliyor…")
        : ready ? uiText("2/2 · Ortak kareniz hazır")
        : count === 2 ? uiText("2/2 · Ortak kare hazırlanıyor")
        : task.isCompleted ? uiText("1/2 · {{v1}} bekleniyor", [peer])
        : task.peerDone ? uiText("1/2 · {{v1}} bitirdi, sıra sende", [peer]) : uiText("0/2 tamamladı");
      return (
        <Animated.View entering={enterAt(0)} style={s.row}>
          <TaskCard
            leading={<View style={s.sharedTile}><LockedFrameTile count={count} ready={ready} /></View>}
            progressLabel={progressLabel}
            title={invite.title}
            category={invite.category}
            isCompleted={task.isCompleted}
            dueTime={invite.dateLabel ?? invite.when}
            companion={{ name: peer, avatarUri: pixelPortrait(invite.from.avatar), selfAvatarUri: selfUri }}
            pressHint={expanded ? uiText("Ayrıntıları gizler") : uiText("Ayrıntıları gösterir")}
            onToggle={ready || saving ? undefined : () => void onToggleShared(task)}
            onPress={() => setOpenShared(id => (id === task.id ? null : task.id))}
          />
          {expanded && (
            <Animated.View
              entering={enterAt(0)}
              style={s.sharedDetail}
            >
              {ready && <Image source={{ uri: task.frameUri }} accessibilityLabel={uiText("{{v1}} ile ortak karen", [peer])} style={s.jointImage} resizeMode="contain" />}
              <Text style={s.sharedDetailHead}>{task.role === "sender" ? uiText("{{v1}} davetini kabul etti", [peer]) : uiText("{{v1}} davet etti", [peer])}</Text>
              <Text style={s.sharedDetailBody}>{[invite.dateLabel ?? invite.when, invite.durationLabel, invite.place].filter(Boolean).join(" · ")}</Text>
              {invite.note ? <Text style={s.sharedDetailNote}>“{invite.note}”</Text> : null}
              {!ready && <Text style={s.sharedDetailNote}>
                {task.peerDone ? uiText("{{v1}} kendi tarafını bitirdi.", [peer]) : uiText("{{v1}} henüz bitirmedi.", [peer])}{" " + uiText("İkiniz de bitirince ortak kareniz açılır.")}</Text>}
              {!task.peerDone && invites.preview && <PressScale
                accessibilityLabel={uiText("Önizleme: {{v1}} tamamlasın", [peer])}
                onPress={() => {
                  finishPeerPreview(task.id);
                  AccessibilityInfo.announceForAccessibility(task.isCompleted ? uiText("Ortak kareniz hazır") : uiText("Sıra sende"));
                }}
                style={s.previewPeer}>
                <Text style={s.sharedDetailBody}>{uiText("Önizleme ·") + " "}{peer}{" " + uiText("tamamlasın")}</Text>
              </PressScale>}
            </Animated.View>
          )}
        </Animated.View>
      );
    }
    const t = item.todo;
    return (
      <View style={s.row}>
        <TaskCard
          title={t.title}
          category={t.category}
          color={t.color}
          manualIcon={t.manualIcon}
          isCompleted={t.isCompleted}
          recurrence={t.recurrence}
          onToggle={() => onToggle(t.id)}
          onPress={() => router.push(`/todo/${t.id}`)}
        />
      </View>
    );
  }, [onToggle, onToggleShared, openShared, selfUri, invites.preview, invites.busy, finishPeerPreview]);

  const empty = total === 0;
  const heading = empty ? uiText("Görev listen boş") : open === 0 ? uiText("Liste tamamlandı") : uiText("{{v1}} açık görev", [open]);
  const caption = empty
    ? uiText("Tamamladığın her görev günlüğünde bir kareye dönüşür.")
    : uiText("{{v1}} görevden {{v2}} tanesi tamamlandı.", [total, completed]);

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      <Animated.FlatList
        ref={list}
        testID="tasks-list"
        data={rows}
        extraData={animateTaskOrder}
        keyExtractor={row => (row.kind === "task" ? row.todo.id : row.kind === "shared" ? row.task.id : DIVIDER_KEY)}
        renderItem={renderItem}
        // Native: rows glide to their new slot when a task is checked or undone.
        // layoutSpring honours Reduce Motion (ReduceMotion.System).
        itemLayoutAnimation={animateTaskOrder && Platform.OS !== "web" ? layoutSpring : undefined}
        initialNumToRender={16}
        // Row not laid out yet (long list): jump near it instead of throwing.
        onScrollToIndexFailed={info =>
          list.current?.scrollToOffset({ offset: info.averageItemLength * info.index, animated: true })}
        removeClippedSubviews={false}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: TAB_SCROLL_PADDING }}
        ListHeaderComponent={<>
          <View style={s.header}>
            <View style={s.headingGroup}><AvatarButton /><Text accessibilityRole="header" style={s.pageTitle}>{uiText("Görevler")}</Text></View>
            <GlassButton icon={Plus} label={uiText("Yeni görev ekle")} tone="accent" onPress={addTask} />
          </View>
          <View style={s.banner}>
            <Image source={banner} accessible={false} style={[StyleSheet.absoluteFill, { width: "100%", height: "100%" }]} resizeMode="cover" />
            <LinearGradient
              colors={["rgba(12,15,17,0)", "rgba(12,15,17,0.55)", "rgba(12,15,17,0.94)"]}
              locations={[0.15, 0.55, 1]}
              style={StyleSheet.absoluteFill}
            />
            <View style={s.bannerContent}>
              <Text style={s.bannerTitle} numberOfLines={1}>{heading}</Text>
              <Text style={s.bannerBody} numberOfLines={2}>{caption}</Text>
              {!empty && (
                <View accessible accessibilityRole="progressbar" accessibilityLabel={uiText("Tamamlanan görevler")}
                  accessibilityValue={{ min: 0, max: total, now: completed }} style={s.progress}>
                  <View style={[s.progressFill, { width: `${completed * 100 / total}%` }]} />
                </View>
              )}
            </View>
          </View>
          <PendingInvites
            invites={invites.pending}
            preview={invites.preview}
            canReplay={invites.canReplay}
            onDisclosurePress={() => setAnimateTaskOrder(false)}
            onAccept={id => void onAccept(id)}
            onDecline={id => void onDecline(id)}
            onReplay={invites.replay}
          />
          <SentInvites invites={invites.sent} />
          {invites.loadError && <PressScale accessibilityLabel={invites.loadError} onPress={invites.refresh} style={s.notice}><Text style={s.noticeText}>{invites.loadError}</Text></PressScale>}
          {invites.error && <PressScale accessibilityLabel={invites.error + uiText(". Uyarıyı kapat")} onPress={invites.clearError} style={s.notice}><Text style={s.noticeText}>{invites.error}</Text></PressScale>}
          {error && <PressScale accessibilityLabel={error + uiText(". Uyarıyı kapat")} onPress={clearError} style={s.notice}><Text style={s.noticeText}>{error}</Text></PressScale>}
          {empty ? (
            <PressScale accessibilityLabel={uiText("İlk görevini ekle")} onPress={addTask} style={s.emptyCard} scale={0.97}>
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={s.emptyTitle}>{uiText("İlk görevini ekle")}</Text>
                <Text style={s.emptyBody}>{uiText("Bitirdiğin an sahnene eklenir.")}</Text>
              </View>
              <View style={s.emptyButton}>
                <Plus size={16} weight="bold" color={frame.accent} />
                <Text style={s.emptyButtonText}>{uiText("Ekle")}</Text>
              </View>
            </PressScale>
          ) : (
            <View style={s.listHead}>
              <SegmentedControl segments={filters} activeKey={filter} onSelect={k => setFilter(k as FilterKey)} />
            </View>
          )}
        </>}
        ListEmptyComponent={!empty ? <Text style={s.filterEmpty}>{EMPTY_FILTER_TEXT[filter]}</Text> : null}
      />
    </View>
  );
}

/**
 * Invites you sent that the other person has not accepted. Accepted ones move
 * into the task list for both of you; only they can answer or finish their side.
 */
function SentInvites({ invites }: { invites: SentInvite[] }) {
  useUiLanguage();
  if (!invites.length) return null;
  return (
    <View style={s.sentWrap}>
      <Text accessibilityRole="header" style={s.sentTitle}>{uiText("Gönderdiğin davetler") + " "}<Text style={s.sentCount}>· {invites.length}</Text>
      </Text>
      {invites.map(inv => {
        const waiting = inv.status === "pending";
        const status = waiting ? uiText("Gönderildi · {{v1}} yanıt bekleniyor", [inv.to.name]) : uiText("{{v1}} kabul etmedi", [inv.to.name]);
        const meta = [inv.when, inv.place].filter(Boolean).join(" · ");
        return (
          <View key={inv.id} accessible accessibilityLabel={`${inv.title}. ${meta}. ${status}`} style={[s.sentCard, !waiting && s.sentCardDeclined]}>
            <View style={s.sentTile}><LockedFrameTile count={0} /></View>
            <View style={s.sentBody}>
              <Text style={s.sentName} numberOfLines={2}>{inv.title}</Text>
              <Text style={s.sentMeta} numberOfLines={2}>{meta}</Text>
              <View style={s.sentStatusRow}>
                <Image source={{ uri: pixelPortrait(inv.to.avatar) }} accessible={false} style={s.sentFace} />
                <Text style={[s.sentStatus, !waiting && s.sentStatusDeclined]} numberOfLines={2}>{status}</Text>
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  sentWrap: { marginHorizontal: 8, marginTop: 18, gap: 10 },
  sentTitle: { color: frame.onCanvas, fontSize: 18, fontWeight: "700", letterSpacing: -0.4, paddingHorizontal: 6 },
  sentCount: { color: frame.onCanvasMuted, fontWeight: "600" },
  sentCard: {
    flexDirection: "row", alignItems: "flex-start", gap: 12, padding: 10,
    borderRadius: frame.radiusInner, backgroundColor: frame.paper,
  },
  sentCardDeclined: { backgroundColor: frame.insetSoft },
  sentTile: { width: 52, height: 64, borderRadius: 12, overflow: "hidden" },
  sentBody: { flex: 1, gap: 3, minWidth: 0 },
  sentName: { color: frame.ink, fontSize: 16, fontWeight: "700", letterSpacing: -0.3 },
  sentMeta: { color: frame.muted, fontSize: 13.5, fontWeight: "500" },
  sentStatusRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 2 },
  sentFace: { width: 20, height: 20, borderRadius: 10, backgroundColor: frame.inset },
  sentStatus: { flex: 1, color: frame.ink, fontSize: 13, fontWeight: "600" },
  sentStatusDeclined: { color: frame.inkSoft },
  screen: { flex: 1, backgroundColor: frame.canvas },
  header: { marginHorizontal: 14, marginBottom: 14, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  headingGroup: { flexDirection: "row", alignItems: "center", gap: 10 },
  pageTitle: { color: frame.onCanvas, fontSize: 23, fontWeight: "500", letterSpacing: -0.6 },
  // Wide landscape strip, same size whether the list is empty or full.
  banner: {
    marginHorizontal: 8, borderRadius: frame.radiusPaper, overflow: "hidden",
    aspectRatio: 2, maxHeight: 220, backgroundColor: frame.canvasRaised, justifyContent: "flex-end",
  },
  bannerContent: { gap: 4, paddingHorizontal: 22, paddingBottom: 20 },
  bannerTitle: { color: "white", fontSize: 28, fontWeight: "700", letterSpacing: -1 },
  bannerBody: { color: "#F2F2EC", fontSize: 14, lineHeight: 19 },
  progress: { backgroundColor: "rgba(255,255,255,0.28)", height: 5, marginTop: 8, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: "100%", backgroundColor: frame.accent, borderRadius: 3 },
  listHead: { marginHorizontal: 8, marginTop: 14, marginBottom: 10 },
  row: { marginHorizontal: 8, marginBottom: 8 },
  sharedTile: { width: 58, height: 72, borderRadius: 12, overflow: "hidden" },
  jointImage: { width: "100%", aspectRatio: 112 / 80, borderRadius: 12 },
  previewPeer: { minHeight: 44, justifyContent: "center", alignItems: "center", backgroundColor: frame.insetSoft, borderRadius: 15 },
  sharedDetail: {
    marginTop: 4, paddingHorizontal: 16, paddingVertical: 12, gap: 3,
    borderRadius: frame.radiusInner, backgroundColor: frame.successSoft,
  },
  sharedDetailHead: { color: frame.success, fontSize: 13, fontWeight: "700" },
  sharedDetailBody: { color: frame.ink, fontSize: 14, fontWeight: "600" },
  sharedDetailNote: { color: frame.inkSoft, fontSize: 13.5, lineHeight: 18 },
  divider: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 14, marginTop: 14, marginBottom: 10 },
  dividerText: { color: frame.onCanvasMuted, fontSize: 13, fontWeight: "600" },
  dividerLine: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: frame.lineOnCanvas },
  emptyCard: {
    marginHorizontal: 8, marginTop: 8, paddingVertical: 16, paddingLeft: 20, paddingRight: 14,
    flexDirection: "row", alignItems: "center", gap: 12, borderRadius: frame.radiusInner, backgroundColor: frame.paper,
  },
  emptyTitle: { color: frame.ink, fontSize: 18, fontWeight: "600", letterSpacing: -0.4 },
  emptyBody: { color: frame.inkSoft, fontSize: 14 },
  emptyButton: {
    flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 16,
    borderRadius: frame.radiusPill, backgroundColor: frame.ink,
  },
  emptyButtonText: { color: frame.accent, fontSize: 15, fontWeight: "700" },
  filterEmpty: { color: frame.onCanvasMuted, fontSize: 15, textAlign: "center", marginHorizontal: 24, marginTop: 16 },
  notice: { marginHorizontal: 8, marginTop: 8, padding: 14, borderRadius: 18, backgroundColor: frame.dangerSoft },
  noticeText: { color: frame.danger, fontSize: 14 },
});
