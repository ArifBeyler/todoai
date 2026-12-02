import { router, useLocalSearchParams } from "expo-router";
import { ArrowLeft, ArrowUp, MapPin } from "phosphor-react-native";
import { useEffect, useRef, useState } from "react";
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
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { timeLabel, useConversation } from "@/src/messages/conversations";
import { EmptyNote, frame, IconButton, PillButton } from "@/src/ui/frame";

export default function ChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { person, query, send } = useConversation(id ?? "");
  const [text, setText] = useState("");
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const scroller = useRef<ScrollView>(null);
  const count = query.data?.messages.length ?? 0;

  useEffect(() => {
    const t = setTimeout(() => scroller.current?.scrollToEnd({ animated: true }), 50);
    return () => clearTimeout(t);
  }, [count]);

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

  const goBack = () =>
    router.canGoBack() ? router.back() : router.replace("/(tabs)/messages");

  if (!person) {
    return (
      <View style={[s.screen, { paddingTop: insets.top + 60, padding: 16 }]}>
        <EmptyNote
          title="Sohbet bulunamadı"
          action={<PillButton label="Mesajlara dön" onPress={goBack} />}
        />
      </View>
    );
  }

  const submit = () => {
    if (!text.trim() || send.isPending) return;
    send.mutate(text);
    setText("");
  };

  return (
    <KeyboardAvoidingView
      style={s.screen}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <StatusBar style="light" />
      <View style={[s.header, { paddingTop: insets.top + 8 }]}>
        <IconButton icon={ArrowLeft} label="Geri" onPress={goBack} />
        <Image source={{ uri: person.image }} style={s.headerAvatar} />
        <View style={{ flex: 1 }}>
          <Text style={s.headerName} accessibilityRole="header">
            {person.name}
          </Text>
          <Text style={s.headerSub}>{person.area} · Kadıköy</Text>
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
        {/* Their latest frame opens the conversation, like a shared photo */}
        <View style={s.frameCard}>
          <Image source={{ uri: person.image }} style={s.frameImage} resizeMode="cover" />
          <View style={s.frameLocation}>
            <MapPin size={13} color="white" />
            <Text style={s.frameLocationText}>{person.area}</Text>
          </View>
          <Text style={s.frameTitle}>{person.activity}</Text>
        </View>

        {query.isError ? (
          <Text style={s.system}>Mesajlar yüklenemedi.</Text>
        ) : null}
        {query.data?.messages.map((m, i, all) => {
          const mine = m.from === "me";
          const prev = all[i - 1];
          const showTime = !prev || timeLabel(prev.at) !== timeLabel(m.at);
          return (
            <View key={m.id}>
              {showTime ? <Text style={s.system}>{timeLabel(m.at)}</Text> : null}
              <View style={[s.bubble, mine ? s.mine : s.theirs]}>
                <Text style={[s.bubbleText, mine && s.mineText]}>{m.text}</Text>
              </View>
            </View>
          );
        })}
        {send.isError ? (
          <Text style={[s.system, { color: "#E8907F" }]}>
            Mesaj gönderilemedi. Tekrar dene.
          </Text>
        ) : null}
      </ScrollView>

      <View style={[s.composer, { paddingBottom: keyboardOpen ? 8 : Math.max(insets.bottom, 10) }]}>
        <View style={s.inputWrap}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder={person.name + "’e yaz…"}
            placeholderTextColor={frame.faint}
            style={s.input}
            multiline
            maxLength={500}
            accessibilityLabel="Mesaj"
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Gönder"
            accessibilityState={{ disabled: !text.trim() }}
            disabled={!text.trim()}
            onPress={submit}
          >
            <View style={[s.send, !text.trim() && { opacity: 0.35 }]}>
              <ArrowUp size={18} color="white" weight="bold" />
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
  },
  headerAvatar: { width: 40, height: 40, borderRadius: 14, backgroundColor: "#202329" },
  headerName: { color: frame.onCanvas, fontSize: 18, fontWeight: "700", letterSpacing: -0.4 },
  headerSub: { color: frame.onCanvasMuted, fontSize: 13 },
  thread: { paddingHorizontal: 12, paddingBottom: 16, gap: 6 },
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
  system: {
    alignSelf: "center",
    color: "#7C7F84",
    fontSize: 12,
    fontWeight: "600",
    marginVertical: 6,
  },
  bubble: {
    maxWidth: "78%",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 22,
  },
  theirs: { alignSelf: "flex-start", backgroundColor: "#24262B", borderBottomLeftRadius: 8 },
  mine: { alignSelf: "flex-end", backgroundColor: frame.paper, borderBottomRightRadius: 8 },
  bubbleText: { color: frame.onCanvas, fontSize: 16, lineHeight: 21 },
  mineText: { color: frame.ink },
  composer: { paddingHorizontal: 10, paddingTop: 8 },
  inputWrap: {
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
