import { ChatBack, ThreadMotion } from "@/src/messages/ThreadMotion";
import { ZoomPhoto } from "@/src/messages/ZoomPhoto";
import { messageEnter, sheetEnter, sheetExit } from "@/src/ui/dmMotion";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { DirectChat } from "@/src/messages/DirectChat";
import { backendEnabled } from "@/src/services/supabase";
import { useLocalSearchParams } from "expo-router";
import {
  ArrowLeft,
  ArrowUp,
  Camera,
  Check,
  Checks,
  Heart,
  ImageSquare,
  LockSimple,
  MapPin,
  Plus,
  X,
} from "phosphor-react-native";
import { useContext, useEffect, useRef, useState } from "react";
import {
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  clock,
  timeLabel,
  useChat,
  type ChatPhoto,
  type Message,
} from "@/src/messages/conversations";
import {
  chatPhotoUri,
  keepPartnerPhoto,
  pickChatPhoto,
  pixelChatPhoto,
  type Picked,
} from "@/src/messages/chatPhoto";
import { PermissionError } from "@/src/pixel/convert";
import { DotLoader } from "@/src/pixel/DotLoader";
import { PhotoPixelate } from "@/src/pixel/PhotoPixelate";
import { EmptyNote, frame, IconButton, PillButton } from "@/src/ui/frame";
import { haptic } from "@/src/ui/motion";

/** Messages closer than this from the same person read as one group. */
const GROUP_MS = 3 * 60_000;

function Dot({ delay }: { delay: number }) {
  useUiLanguage();
  const v: SharedValue<number> = useSharedValue(0.3);
  useEffect(() => {
    v.value = withDelay(
      delay,
      withRepeat(withSequence(withTiming(1, { duration: 320 }), withTiming(0.3, { duration: 320 })), -1),
    );
  }, [v, delay]);
  const style = useAnimatedStyle(() => ({
    opacity: v.value,
    transform: [{ translateY: (1 - v.value) * 2 }],
  }));
  return <Animated.View style={[s.dot, style]} />;
}

function PhotoBubble({ photo, mine }: { photo: ChatPhoto; mine: boolean }) {
  useUiLanguage();
  return (
    <ZoomPhoto source={{uri:chatPhotoUri(photo)}} aspect={photo.aspect} radius={22}
      label={photo.kind === "real" ? uiText("Fotoğraf, büyütmek için dokun") : uiText("Piksel kare, büyütmek için dokun")}
    >
      <Image
        source={{ uri: chatPhotoUri(photo) }}
        style={[
          s.photo,
          { aspectRatio: Math.min(Math.max(photo.aspect, 0.6), 1.6) },
          mine ? s.photoMine : s.photoTheirs,
        ]}
        resizeMode="cover"
      />
      <View style={s.photoTag}>
        {photo.kind === "real" ? (
          <LockSimple size={11} color="white" weight="fill" />
        ) : (
          <Text style={s.photoTagText}>👾</Text>
        )}
        <Text style={s.photoTagText}>{photo.kind === "real" ? uiText("Yalnızca ikiniz") : uiText("Piksel")}</Text>
      </View>
    </ZoomPhoto>
  );
}

export default function ChatScreen() {
  useUiLanguage();
  const { id, dmOrigin, notice } = useLocalSearchParams<{ id: string; dmOrigin?: string; notice?: string }>();
  return <ThreadMotion key={id} origin={dmOrigin} notice={notice === "1"}>
    {backendEnabled ? <DirectChat peer={id ?? ""} /> : <PilotChat id={id ?? ""} />}
  </ThreadMotion>;
}

function PilotChat({ id }: { id: string }) {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  const { person, messages, typing, send } = useChat(id ?? "");
  const [text, setText] = useState("");
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [tray, setTray] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [asPixel, setAsPixel] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A pixel frame being made: the photo pixelates in its own bubble, then sends.
  const [pending, setPending] = useState<{ source: string; image?: string } | null>(null);
  const pendingSend = useRef<{ photo: ChatPhoto; text: string } | null>(null);
  const scroller = useRef<ScrollView>(null);
  const partner = !!person?.partner;

  // Leaving mid-animation still sends a frame that is already made.
  useEffect(
    () => () => {
      const ready = pendingSend.current;
      if (ready && id) send(id, ready);
    },
    [id, send],
  );

  useEffect(() => {
    const t = setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [messages.length, typing, !!pending]);

  // The keyboard shrinks the thread; keep the latest message above it.
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const show = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", () => {
      setKeyboardOpen(true);
      setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 60);
    });
    const hide = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () =>
      setKeyboardOpen(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const goBack = useContext(ChatBack);

  if (!person) {
    return (
      <View style={[s.screen, { paddingTop: insets.top + 60, padding: 16 }]}>
        <EmptyNote
          title={uiText("Sohbet bulunamadı")}
          action={<PillButton label={uiText("Mesajlara dön")} onPress={goBack} />}
        />
      </View>
    );
  }

  const choose = async (source: "camera" | "gallery") => {
    setTray(false);
    setError(null);
    try {
      const p = await pickChatPhoto(source);
      if (p) {
        setPicked(p);
        // Only your partner can get the real photo; everyone else gets pixel art.
        setAsPixel(!partner);
      }
    } catch (e) {
      setError(
        e instanceof PermissionError
          ? uiText("Kamera izni gerekli. Ayarlar’dan açabilirsin.")
          : uiText("Fotoğraf açılamadı."),
      );
    }
  };

  const canSend = (!!text.trim() || !!picked) && !pending;
  const submit = async () => {
    if (!canSend || busy) return;
    setError(null);
    if (picked && (asPixel || !partner)) {
      const p = picked;
      const note = text;
      setPicked(null);
      setText("");
      setPending({ source: p.uri });
      try {
        const photo = await pixelChatPhoto(p);
        pendingSend.current = { photo, text: note };
        setPending({ source: p.uri, image: photo.uri });
      } catch {
        setPending(null);
        setPicked(p);
        setText(note);
        setError(uiText("Fotoğraf hazırlanamadı. Tekrar dene."));
      }
      return;
    }
    let photo: ChatPhoto | undefined;
    if (picked) {
      setBusy(true);
      try {
        photo = asPixel || !partner ? await pixelChatPhoto(picked) : await keepPartnerPhoto(picked);
      } catch {
        setBusy(false);
        setError(uiText("Fotoğraf hazırlanamadı. Tekrar dene."));
        return;
      }
      setBusy(false);
    }
    send(person.id, { text, photo });
    haptic("light");
    setText("");
    setPicked(null);
  };

  const sendPending = () => {
    const ready = pendingSend.current;
    pendingSend.current = null;
    if (ready) {
      send(person.id, ready);
      haptic("light");
    }
    setPending(null);
  };

  // Receipt under your newest message.
  const lastMine = [...messages].reverse().find((m) => m.from === "me");
  const lastIndex = messages.length - 1;

  const renderMessage = (m: Message, i: number, all: Message[]) => {
    const mine = m.from === "me";
    const prev = all[i - 1];
    const next = all[i + 1];
    const showTime = !prev || timeLabel(prev.at) !== timeLabel(m.at);
    const joinsPrev =
      !!prev && !showTime && prev.from === m.from && Date.parse(m.at) - Date.parse(prev.at) < GROUP_MS;
    const joinsNext =
      !!next && next.from === m.from && Date.parse(next.at) - Date.parse(m.at) < GROUP_MS;
    const corner = mine
      ? { borderTopRightRadius: joinsPrev ? 8 : 22, borderBottomRightRadius: joinsNext ? 8 : 22 }
      : { borderTopLeftRadius: joinsPrev ? 8 : 22, borderBottomLeftRadius: joinsNext ? 8 : 22 };
    return (
      <Animated.View
        key={m.id}
        entering={i === lastIndex ? messageEnter : undefined}
        style={{ marginTop: joinsPrev ? 2 : 8 }}
      >
        {showTime ? <Text style={s.system}>{timeLabel(m.at)}</Text> : null}
        <View style={[s.side, mine ? s.sideMine : s.sideTheirs]}>
          {m.photo ? (
            <PhotoBubble photo={m.photo} mine={mine} />
          ) : null}
          {m.text ? (
            <View style={[s.bubble, mine ? s.mine : s.theirs, corner, m.photo && { marginTop: 4 }]}>
              <Text style={[s.bubbleText, mine && s.mineText]}>{m.text}</Text>
            </View>
          ) : null}
          {mine && m.id === lastMine?.id && i === lastIndex ? (
            <Animated.View
              key={m.seenAt ? "seen" : "sent"}
              entering={FadeIn.duration(200)}
              style={s.receipt}
              accessibilityLiveRegion="polite"
            >
              {m.seenAt ? (
                <Checks size={13} color={frame.accent} weight="bold" />
              ) : (
                <Check size={13} color={frame.onCanvasMuted} weight="bold" />
              )}
              <Text style={[s.receiptText, m.seenAt && { color: frame.onCanvas }]}>
                {m.seenAt ? uiText("Görüldü {{v1}}", [clock(m.seenAt)]) : uiText("Gönderildi")}
              </Text>
            </Animated.View>
          ) : null}
        </View>
      </Animated.View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={s.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar style="light" />
      <View style={[s.header, { paddingTop: insets.top + 8 }]}>
        <IconButton icon={ArrowLeft} label={uiText("Geri")} onPress={goBack} />
        <ZoomPhoto source={person.image} aspect={1} radius={14} label={person.name + " · " + uiText("Fotoğraf, büyütmek için dokun")}>
          <Image source={person.image} style={s.headerAvatar} />
          {partner ? <View style={s.online} /> : null}
        </ZoomPhoto>
        <View style={{ flex: 1 }}>
          <View style={s.nameRow}>
            <Text style={s.headerName} accessibilityRole="header">
              {person.name}
            </Text>
            {partner ? <Heart size={14} weight="fill" color={frame.accent} /> : null}
          </View>
          <Text style={[s.headerSub, typing && { color: frame.accent }]} accessibilityLiveRegion="polite">
            {typing ? uiText("yazıyor…") : partner ? uiText("Partnerin · çevrimiçi") : person.sub}
          </Text>
        </View>
      </View>

      <ScrollView
        ref={scroller}
        style={{ flex: 1 }}
        contentContainerStyle={s.thread}
        keyboardDismissMode="interactive"
        onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: true })}
        showsVerticalScrollIndicator={false}
      >
        {person.frame ? (
          // Their latest frame opens the conversation, like a shared photo
          <View style={s.frameCard}>
            <ZoomPhoto source={person.image} aspect={1.37} radius={24} label={uiText("Fotoğraf, büyütmek için dokun")}>
              <Image source={person.image} style={s.frameImage} resizeMode="cover" />
            </ZoomPhoto>
            <View pointerEvents="none" style={s.frameLocation}>
              <MapPin size={13} color="white" />
              <Text style={s.frameLocationText}>{person.frame.area}</Text>
            </View>
            <Text style={s.frameTitle}>{person.frame.activity}</Text>
          </View>
        ) : (
          <View style={s.privateNote}>
            <LockSimple size={14} color={frame.onCanvasMuted} weight="fill" />
            <Text style={s.privateText}>{uiText("Gerçek fotoğraflarınız yalnızca bu sohbette kalır. Keşfet’te herkes piksel karenizi görür.")}</Text>
          </View>
        )}

        {messages.map(renderMessage)}

        {pending ? (
          <Animated.View entering={FadeInDown.duration(220)} style={[s.side, s.sideMine, { marginTop: 8 }]}>
            <PhotoPixelate
              source={pending.source}
              image={pending.image}
              label={uiText("Piksele çevriliyor")}
              aspectRatio={1}
              style={[s.photo, s.photoMine]}
              onRevealed={sendPending}
            />
          </Animated.View>
        ) : null}

        {typing ? (
          <Animated.View
            entering={FadeInDown.duration(200)}
            style={[s.bubble, s.theirs, s.typing]}
            accessibilityLabel={uiText("{{v1}} yazıyor", [person.name])}
          >
            <View style={s.dots}>
              <Dot delay={0} />
              <Dot delay={160} />
              <Dot delay={320} />
            </View>
          </Animated.View>
        ) : null}
      </ScrollView>

      {picked ? (
        <Animated.View entering={FadeInDown.duration(200)} style={s.preview}>
          <Image source={{ uri: picked.uri }} style={s.previewImage} />
          <View style={{ flex: 1, gap: 8 }}>
            {partner ? (
              <View style={s.segment} accessibilityRole="radiogroup">
                {(
                  [
                    { pixel: false, label: uiText("Gerçek fotoğraf") },
                    { pixel: true, label: uiText("Piksel kare") },
                  ] as const
                ).map((o) => {
                  const on = asPixel === o.pixel;
                  return (
                    <Pressable
                      key={o.label}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      onPress={() => setAsPixel(o.pixel)}
                      style={[s.segmentItem, on && s.segmentOn]}
                    >
                      <Text style={[s.segmentText, on && s.segmentTextOn]}>{o.label}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
            <Text style={s.previewNote}>
              {partner
                ? asPixel
                  ? uiText("Karakterinle çizilmiş piksel kare gider.")
                  : uiText("Yalnızca {{v1}} görür. Başka yerde paylaşılmaz.", [person.name])
                : uiText("Gerçek fotoğraf yalnızca partnerine gider. Burada piksel karen paylaşılır.")}
            </Text>
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiText("Fotoğrafı kaldır")}
            onPress={() => setPicked(null)}
            hitSlop={8}
            style={s.previewClose}
          >
            <X size={14} color={frame.onCanvas} weight="bold" />
          </Pressable>
        </Animated.View>
      ) : null}

      {tray ? (
        <Animated.View entering={sheetEnter} exiting={sheetExit} style={s.tray}>
          <Pressable accessibilityRole="button" onPress={() => choose("camera")} style={s.trayItem}>
            <Camera size={20} color={frame.onCanvas} />
            <Text style={s.trayText}>{uiText("Fotoğraf çek")}</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => choose("gallery")} style={s.trayItem}>
            <ImageSquare size={20} color={frame.onCanvas} />
            <Text style={s.trayText}>{uiText("Galeriden seç")}</Text>
          </Pressable>
        </Animated.View>
      ) : null}

      {error ? <Text style={[s.system, { color: "#E8907F" }]}>{error}</Text> : null}

      <View style={[s.composer, { paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 10) }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={partner ? uiText("Fotoğraf gönder") : uiText("Piksel kare gönder")}
          accessibilityState={{ expanded: tray }}
          onPress={() => setTray((v) => !v)}
          style={[s.attach, tray && s.attachOn]}
        >
          <Plus size={20} color={tray ? frame.accentInk : frame.onCanvas} weight="bold" />
        </Pressable>
        <View style={s.inputWrap}>
          <TextInput
            value={text}
            onChangeText={setText}
            onFocus={() => setTray(false)}
            placeholder={picked ? uiText("Bir not ekle…") : uiText("{{v1}}’e yaz…", [person.name])}
            placeholderTextColor={frame.faint}
            style={s.input}
            multiline
            maxLength={500}
            accessibilityLabel={uiText("Mesaj")}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={uiText("Gönder")}
            accessibilityState={{ disabled: !canSend || busy, busy }}
            disabled={!canSend || busy}
            onPress={submit}
          >
            <View style={[s.send, !canSend && { opacity: 0.35 }]}>
              {busy ? (
                <DotLoader color="white" size={16} />
              ) : (
                <ArrowUp size={18} color="white" weight="bold" />
              )}
            </View>
          </Pressable>
        </View>
      </View>


    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 14,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: frame.lineOnCanvas,
  },
  headerAvatar: { width: 40, height: 40, borderRadius: 14, backgroundColor: "#202329" },
  online: {
    position: "absolute",
    right: -2,
    bottom: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: frame.accent,
    borderWidth: 2,
    borderColor: frame.canvas,
  },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  headerName: { color: frame.onCanvas, fontSize: 18, fontWeight: "700", letterSpacing: -0.4 },
  headerSub: { color: frame.onCanvasMuted, fontSize: 13 },
  thread: { paddingHorizontal: 12, paddingTop: 6, paddingBottom: 16 },
  frameCard: {
    alignSelf: "center",
    width: "78%",
    backgroundColor: frame.paper,
    borderRadius: 28,
    padding: 4,
    paddingBottom: 12,
    marginVertical: 10,
  },
  frameImage: { width: "100%", aspectRatio: 1.37, borderRadius: 24, backgroundColor: "#C2D2C5" },
  frameLocation: {
    position: "absolute",
    top: 12,
    left: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(18,20,22,.85)",
    borderRadius: 14,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  frameLocationText: { color: "white", fontSize: 12, fontWeight: "600" },
  frameTitle: {
    marginTop: 10,
    textAlign: "center",
    fontSize: 16,
    fontWeight: "600",
    color: frame.ink,
    letterSpacing: -0.3,
    paddingHorizontal: 10,
  },
  privateNote: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    alignSelf: "center",
    maxWidth: 320,
    marginVertical: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 16,
    backgroundColor: frame.canvasRaised,
  },
  privateText: { flex: 1, color: frame.onCanvasMuted, fontSize: 12.5, lineHeight: 17 },
  system: {
    alignSelf: "center",
    color: "#7C7F84",
    fontSize: 12,
    fontWeight: "600",
    marginVertical: 6,
  },
  side: { maxWidth: "78%" },
  sideMine: { alignSelf: "flex-end", alignItems: "flex-end" },
  sideTheirs: { alignSelf: "flex-start", alignItems: "flex-start" },
  bubble: { paddingHorizontal: 14, paddingVertical: 10, borderRadius: 22 },
  theirs: { backgroundColor: "#24262B" },
  mine: { backgroundColor: frame.paper },
  bubbleText: { color: frame.onCanvas, fontSize: 16, lineHeight: 21 },
  mineText: { color: frame.ink },
  photo: { width: 230, borderRadius: 22, backgroundColor: "#202329" },
  photoMine: { borderBottomRightRadius: 8 },
  photoTheirs: { borderBottomLeftRadius: 8 },
  photoTag: {
    position: "absolute",
    left: 10,
    bottom: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    height: 22,
    borderRadius: 11,
    backgroundColor: "rgba(18,20,22,0.7)",
  },
  photoTagText: { color: "white", fontSize: 11, fontWeight: "700" },
  receipt: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 4, marginRight: 4 },
  receiptText: { color: frame.onCanvasMuted, fontSize: 11.5, fontWeight: "600" },
  typing: { alignSelf: "flex-start", marginTop: 8, paddingVertical: 14 },
  dots: { flexDirection: "row", gap: 5 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: frame.onCanvasMuted },
  preview: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 10,
    marginBottom: 6,
    padding: 8,
    borderRadius: 20,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
  },
  previewImage: { width: 56, height: 72, borderRadius: 12, backgroundColor: "#202329" },
  previewNote: { color: frame.onCanvasMuted, fontSize: 12, lineHeight: 16 },
  previewClose: {
    alignSelf: "flex-start",
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.1)",
    alignItems: "center",
    justifyContent: "center",
  },
  segment: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  segmentItem: { flex: 1, height: 30, borderRadius: 11, alignItems: "center", justifyContent: "center" },
  segmentOn: { backgroundColor: frame.paper },
  segmentText: { color: frame.onCanvasMuted, fontSize: 12.5, fontWeight: "600" },
  segmentTextOn: { color: frame.ink },
  tray: { flexDirection: "row", gap: 8, marginHorizontal: 10, marginBottom: 6 },
  trayItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: 16,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
  },
  trayText: { color: frame.onCanvas, fontSize: 14, fontWeight: "600" },
  composer: { flexDirection: "row", alignItems: "flex-end", gap: 8, paddingHorizontal: 10, paddingTop: 8 },
  attach: {
    width: 44,
    height: 44,
    marginBottom: 4,
    borderRadius: 22,
    backgroundColor: frame.canvasRaised,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
    alignItems: "center",
    justifyContent: "center",
  },
  attachOn: { backgroundColor: frame.accent, borderColor: frame.accent },
  inputWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    backgroundColor: frame.paper,
    borderRadius: 26,
    padding: 6,
    paddingLeft: 16,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    fontSize: 16,
    color: frame.ink,
    paddingTop: 10,
    paddingBottom: 10,
  },
  send: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#191A1C",
    alignItems: "center",
    justifyContent: "center",
  },
});
