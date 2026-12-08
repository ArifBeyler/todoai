import { useAccount } from "@/src/social/account";
import { invitePreview } from "@/src/messages/gameInvites";
import { EventPlanTicket } from "@/src/notifications/EventPlanTicket";
import { IntroControls } from "@/src/social/IntroControls";
import { ThreadLink } from "@/src/messages/ThreadMotion";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { router } from "expo-router";
import {
  ArrowsClockwise,
  ChatCircleText,
  Handshake,
  GearSix,
  Heart,
  Sparkle,
  UserPlus,
  type Icon,
} from "phosphor-react-native";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from "react-native";
import { defaultAvatar, renderScene, sceneFor } from "@/src/pixel/scene";
import { useSessionStore } from "@state/useSessionStore";
import {
  agoLabel,
  useNotifications,
  type AppNotification,
  type NotificationKind,
} from "@/src/notifications/notifications";
import { EmptyNote, IconButton, FrameScreen, Paper, PillButton, frame } from "@/src/ui/frame";

const KIND: Record<Exclude<NotificationKind, "event_plan">, { icon: Icon; color: string }> = {
  friend_request: { icon: UserPlus, color: "#3E6FB8" },
  request_accepted: { icon: Handshake, color: frame.success },
  like: { icon: Heart, color: "#D2453A" },
  comment: { icon: ChatCircleText, color: "#8A5F35" },
  message: { icon: ChatCircleText, color: "#15171A" },
  frame_ready: { icon: Sparkle, color: "#C8961E" },
};

export default function NotificationsScreen() {
  const owner = useAccount(s => s.userId);
  return <Feed key={owner ?? "guest"} />;
}

function Feed() {
  useUiLanguage();
  const n = useNotifications();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try { await n.refresh(); }
    finally { setRefreshing(false); }
  };
  const avatar = useSessionStore((s) => s.pixelAvatar) ?? defaultAvatar;
  // Keep this visit's "new" highlight even after everything is marked read.
  const [fresh, setFresh] = useState<Set<string>>();
  const marked = useRef(new Set<string>());
  useEffect(() => {
    if (n.loading) return;
    const incoming = [...n.unreadIds].filter(id => !marked.current.has(id));
    if (!incoming.length) return;
    incoming.forEach(id => marked.current.add(id));
    setFresh(new Set(marked.current));
    n.markAllRead();
  }, [n.loading, n]);

  const ownImage = useMemo(() => {
    const cache = new Map<string, string>();
    return (title?: string) => {
      const scene = title ? sceneFor(title) : "walk";
      if (!cache.has(scene)) cache.set(scene, renderScene(scene, avatar));
      return cache.get(scene)!;
    };
  }, [avatar]);

  const isNew = (item: AppNotification) =>
    fresh ? fresh.has(item.id) : n.unreadIds.has(item.id);
  const recent = n.items.filter(isNew);
  const earlier = n.items.filter((i) => !isNew(i));

  const row = (item: AppNotification, last: boolean) => (
    <NotificationRow
      key={item.id}
      live={n.live}
      item={item}
      last={last}
      unread={isNew(item)}
      answer={n.answers[item.id]}
      ownImage={ownImage}
      onAnswer={(value) => n.answer(item.id, value)}
    />
  );

  return (
    <FrameScreen title={uiText("Bildirimler")} back right={
      <>
        <IconButton icon={ArrowsClockwise} label={uiText("Yenile")} loading={refreshing} onPress={refresh} />
        <IconButton icon={GearSix} label={uiText("Bildirim tercihleri")} onPress={() => router.push("/notification-settings")} />
      </>
    }>
      {n.loading && <ActivityIndicator accessibilityLabel={uiText("Bildirimler yükleniyor")} color={frame.onCanvas} />}
      {n.eventNoticesFailed && !n.failed && (
        <Text accessibilityRole="alert" style={{ color: frame.onCanvasMuted }}>{uiText("Etkinlik bildirimleri yüklenemedi. Yenilemeyi dene.")}</Text>
      )}
      {n.failed && (
        <Paper>
          <EmptyNote
            title={uiText("Bildirimler yüklenemedi")}
            action={<PillButton label={uiText("Tekrar dene")} onPress={refresh} loading={refreshing} />}
          />
        </Paper>
      )}
      {n.items.length === 0 && !n.loading && !n.failed && !n.eventNoticesFailed ? (
        <Paper>
          <EmptyNote
            title={uiText("Henüz bildirim yok")}
            body={uiText("Arkadaşlık istekleri, beğeniler ve yeni karelerin burada görünür.")}
          />
        </Paper>
      ) : (
        <>
          {recent.length ? (
            <Paper title={uiText("Yeni")}>
              <View style={s.list}>
                {recent.map((i, k) => row(i, k === recent.length - 1))}
              </View>
            </Paper>
          ) : null}
          {earlier.length ? (
            <Paper title={recent.length ? uiText("Önceki") : undefined}>
              <View style={s.list}>
                {earlier.map((i, k) => row(i, k === earlier.length - 1))}
              </View>
            </Paper>
          ) : null}
        </>
      )}
    </FrameScreen>
  );
}

function Bold({ children }: { children: ReactNode }) {
  useUiLanguage();
  return <Text style={s.bold}>{children}</Text>;
}

function NotificationRow({
  item,
  live,
  last,
  unread,
  answer,
  ownImage,
  onAnswer,
}: {
  item: AppNotification;
  live: boolean;
  last: boolean;
  unread: boolean;
  answer?: "accepted" | "declined";
  ownImage: (title?: string) => string;
  onAnswer: (value: "accepted" | "declined") => void;
}) {
  useUiLanguage();
  if (item.kind === "event_plan") return item.eventPlan ? <EventPlanTicket plan={item.eventPlan} at={item.at} unread={unread} /> : null;
  const { icon: KindIcon, color } = KIND[item.kind];
  const name = item.person?.name ?? "";
  const personId = item.person?.id;
  const frameName = item.task ? `“${item.task.title}”` : "karakter";

  let body: ReactNode;
  let onPress: (() => void) | undefined;
  let actions: ReactNode = null;

  switch (item.kind) {
    case "friend_request":
      if (live && personId) {
        body = <><Bold>{name}</Bold>{" " + uiText("sana arkadaşlık isteği gönderdi.")}</>;
        actions = <IntroControls name={name} target={{kind:"relationship", id:personId}}
          primary={{action:"accept", label:uiText("Kabul et")}} secondary={{action:"decline", label:uiText("Reddet")}} />;
      } else if (answer === "accepted") {
        body = <><Bold>{name}</Bold>{" " + uiText("ile artık arkadaşsınız.")}</>;
        actions = (
          <SmallButton label={uiText("Mesaj gönder")} onPress={() => router.push(`/messages/${personId}`)} />
        );
      } else {
        body = <><Bold>{name}</Bold>{" " + uiText("sana arkadaşlık isteği gönderdi.")}</>;
        actions = (
          <>
            <SmallButton label={uiText("Kabul et")} onPress={() => onAnswer("accepted")} />
            <SmallButton label={uiText("Sil")} light onPress={() => onAnswer("declined")} />
          </>
        );
      }
      break;
    case "request_accepted":
      body = <><Bold>{name}</Bold>{" " + uiText("arkadaşlık isteğini kabul etti.")}</>;
      onPress = () => router.push(`/messages/${personId}`);
      break;
    case "like":
      body = <><Bold>{name}</Bold> {frameName}{" " + uiText("kareni beğendi.")}</>;
      break;
    case "comment":
      body = <><Bold>{name}</Bold>{" " + uiText("karene yorum yaptı:") + " "}{item.text}</>;
      break;
    case "message":
      body = <><Bold>{name}</Bold>: {invitePreview(item.text ?? "")}</>;
      break;
    case "frame_ready":
      body = <>{uiText("Yeni karen hazır:") + " "}<Bold>{item.task?.title}</Bold></>;
      break;
  }

  const showsOwnFrame =
    item.kind === "like" || item.kind === "comment" || item.kind === "frame_ready";
  if (showsOwnFrame && item.task) {
    const taskId = item.task.id;
    onPress = () => router.push(`/todo/${taskId}`);
  }

  const content = (
    <View style={[s.row, !last && s.rowLine]}>
      {unread ? <View style={s.dot} /> : null}
      <View>
        <Image
          source={{ uri: item.person ? item.person.image : ownImage(item.task?.title) }}
          style={s.avatar}
        />
        <View style={[s.kind, { backgroundColor: color }]}>
          <KindIcon size={11} color="white" weight="fill" />
        </View>
      </View>
      <View style={s.main}>
        <Text style={s.text}>
          {body}
        </Text>
        <Text style={s.time}>{agoLabel(item.at)}</Text>
        {actions ? <View style={s.actions}>{actions}</View> : null}
      </View>
      {showsOwnFrame && item.person ? (
        <Image source={{ uri: ownImage(item.task?.title) }} style={s.thumb} />
      ) : null}
    </View>
  );

  if (item.kind === "message" && personId) return <ThreadLink notice peer={personId} accessibilityRole="button">{content}</ThreadLink>;
  if (!onPress) return content;
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {({ pressed }) => <View style={pressed ? { opacity: 0.6 } : null}>{content}</View>}
    </Pressable>
  );
}

function SmallButton({
  label,
  onPress,
  light,
}: {
  label: string;
  onPress: () => void;
  light?: boolean;
}) {
  useUiLanguage();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4}>
      {({ pressed }) => (
        <View style={[s.small, light && s.smallLight, pressed && { opacity: 0.7 }]}>
          <Text style={[s.smallText, light && { color: frame.ink }]}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const s = StyleSheet.create({
  list: {
    backgroundColor: frame.paperRaised,
    borderRadius: frame.radiusInner,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 12,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  rowLine: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.12)",
  },
  dot: {
    position: "absolute",
    left: -8,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#E0A92B",
  },
  avatar: { width: 46, height: 46, borderRadius: 16, backgroundColor: "#C2D2C5" },
  kind: {
    position: "absolute",
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: frame.paperRaised,
    alignItems: "center",
    justifyContent: "center",
  },
  main: { flex: 1, gap: 4 },
  text: { fontSize: 14, lineHeight: 19, color: frame.inkSoft },
  bold: { fontWeight: "700", color: frame.ink },
  time: { fontSize: 12, color: frame.faint },
  thumb: { width: 44, height: 44, borderRadius: 12, backgroundColor: "#C2D2C5" },
  actions: { flexDirection: "row", gap: 8, marginTop: 4 },
  small: {
    minHeight: 34,
    paddingHorizontal: 14,
    borderRadius: 17,
    backgroundColor: "#191A1C",
    alignItems: "center",
    justifyContent: "center",
  },
  smallLight: { backgroundColor: frame.insetSoft },
  smallText: { color: "white", fontSize: 13, fontWeight: "700" },
});
