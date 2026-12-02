// Share composer: story (24 hours, friends strip) or Keşfet post.
// Sources: a completed todo's scene, a gallery photo or a camera shot.
// Photos are converted to pixel art first; only `PixelArt` can be posted.
import { router, useLocalSearchParams } from "expo-router";
import {
  Camera,
  CheckSquare,
  Images,
  Lock,
  ShieldCheck,
  Sparkle,
  type Icon,
} from "phosphor-react-native";
import { useMemo, useState } from "react";
import {
  Linking,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSessionStore } from "@state/useSessionStore";
import { useTodoStore } from "@state/useTodoStore";
import {
  pickPhoto,
  PermissionError,
  sceneArt,
  toPixelArt,
  type PixelArt,
} from "@/src/pixel/convert";
import { PhotoPixelate } from "@/src/pixel/PhotoPixelate";
import { defaultAvatar, sceneFor } from "@/src/pixel/scene";
import {
  useStoryStore,
  type PostKind,
  type PostSource,
} from "@/src/stories/useStoryStore";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { fieldStyle } from "@/src/components/OnboardingFrame";
import { frame, FrameScreen, Paper, PillButton } from "@/src/ui/frame";
import { usePremium } from "@/src/premium/usePremium";

const DESTINATIONS = [
  { key: "story", label: "Hikâye · 24 saat" },
  { key: "explore", label: "Keşfet" },
];

const SOURCES: { key: PostSource; label: string; icon: Icon }[] = [
  { key: "todo", label: "Görevlerimden", icon: CheckSquare },
  { key: "gallery", label: "Galeri", icon: Images },
  { key: "camera", label: "Kamera", icon: Camera },
];

export default function NewStoryScreen() {
  const params = useLocalSearchParams<{ kind?: PostKind }>();
  const avatar = useSessionStore((s) => s.pixelAvatar) ?? defaultAvatar;
  const todos = useTodoStore((s) => s.todos);
  const addPost = useStoryStore((s) => s.addPost);

  const [kind, setKind] = useState<PostKind>(
    params.kind === "explore" ? "explore" : "story",
  );
  const [source, setSource] = useState<PostSource>("todo");
  const [image, setImage] = useState<PixelArt>();
  const [working, setWorking] = useState(false);
  /** The picked photo, only for the on-device pixelating animation. */
  const [photo, setPhoto] = useState<string>();
  const [caption, setCaption] = useState("");
  const [todoId, setTodoId] = useState<string>();
  const [error, setError] = useState<{ text: string; settings?: boolean }>();
  const [motion, setMotion] = useState(false);
  const premium = usePremium();
  const motionLeft = premium.remaining("motionPhoto");

  function toggleMotion(next: boolean) {
    if (!premium.isPremium) {
      router.push("/paywall");
      return;
    }
    if (next && motionLeft <= 0) {
      setError({ text: "Bugünkü hareketli kare hakkın doldu. Yarın yenilenir." });
      return;
    }
    setMotion(next);
  }

  const done = useMemo(
    () =>
      todos
        .filter((t) => t.isCompleted)
        .sort((a, b) =>
          (b.completedAt ?? b.createdAt).localeCompare(
            a.completedAt ?? a.createdAt,
          ),
        )
        .slice(0, 6),
    [todos],
  );

  function chooseTodo(id: string, title: string) {
    setError(undefined);
    setTodoId(id);
    setPhoto(undefined);
    setImage(sceneArt(sceneFor(title), avatar));
    setCaption((c) => c || title);
  }

  async function choosePhoto(from: "gallery" | "camera") {
    setError(undefined);
    try {
      const uri = await pickPhoto(from);
      if (!uri) return;
      setImage(undefined);
      setPhoto(uri);
      setWorking(true);
      const result = await toPixelArt(uri, sceneFor(caption));
      setImage(result.image);
    } catch (e) {
      setError(
        e instanceof PermissionError
          ? { text: "Kamera izni kapalı. Ayarlardan açabilirsin.", settings: true }
          : { text: "Bu fotoğrafı çeviremedim. Başka bir fotoğraf dene." },
      );
    } finally {
      setWorking(false);
    }
  }

  function pickSource(next: PostSource) {
    setSource(next);
    setImage(undefined);
    setTodoId(undefined);
    setError(undefined);
    if (next !== "todo") void choosePhoto(next);
  }

  function share() {
    if (!image) return;
    const animate = motion && premium.consume("motionPhoto");
    addPost({
      kind,
      source,
      image,
      caption: caption.trim() || "Bugünün karesi",
      ...(animate ? { motion: true } : null),
    });
    router.back();
  }

  return (
    <FrameScreen title="Paylaş" back>
      <View style={s.section}>
        <SegmentedControl
          segments={DESTINATIONS}
          activeKey={kind}
          onSelect={(k) => setKind(k as PostKind)}
        />
      </View>

      <View style={s.sources}>
        {SOURCES.map(({ key, label, icon: I }) => {
          const on = source === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={label}
              onPress={() => pickSource(key)}
              style={s.sourceCell}
            >
              <View style={[s.source, on && s.sourceOn]}>
                <I
                  size={22}
                  color={on ? frame.ink : frame.onCanvas}
                  weight={on ? "fill" : "regular"}
                />
                <Text style={[s.sourceText, on && s.sourceTextOn]}>{label}</Text>
              </View>
            </Pressable>
          );
        })}
      </View>

      <Paper style={s.card}>
        {image || working ? (
          <PhotoPixelate
            source={source === "todo" ? undefined : photo}
            image={image}
            label={
              image ? "Paylaşılacak piksel kare" : "Fotoğraf piksellere çevriliyor"
            }
          />
        ) : (
          <View style={s.empty}>
            <Text style={s.emptyText}>
              {source === "todo"
                ? done.length
                  ? "Aşağıdan tamamladığın bir görevi seç."
                  : "Henüz tamamlanan görev yok. Galeriden ya da kameradan bir kare ekleyebilirsin."
                : "Fotoğraf seçilmedi."}
            </Text>
            {source !== "todo" ? (
              <PillButton
                label={source === "camera" ? "Kamerayı aç" : "Galeriyi aç"}
                onPress={() => choosePhoto(source)}
              />
            ) : null}
          </View>
        )}

        {source === "todo" && done.length ? (
          <View style={s.todos}>
            {done.map((t) => {
              const on = t.id === todoId;
              return (
                <Pressable
                  key={t.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: on }}
                  onPress={() => chooseTodo(t.id, t.title)}
                >
                  <View style={[s.todo, on && s.todoOn]}>
                    <Text
                      style={[s.todoText, on && s.todoTextOn]}
                      numberOfLines={1}
                    >
                      {t.title}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        <TextInput
          value={caption}
          onChangeText={setCaption}
          placeholder="Bir şey yaz… (ör. Sahilde yürüdüm)"
          placeholderTextColor={frame.faint}
          maxLength={80}
          style={[fieldStyle, s.caption]}
          accessibilityLabel="Açıklama"
        />

        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: motion }}
          accessibilityLabel="Hareketli kare, Pro"
          onPress={() => toggleMotion(!motion)}
        >
          <View style={s.motionRow}>
            <View style={s.motionIcon}>
              <Sparkle size={18} color={frame.accentInk} weight="fill" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.motionTitle}>Hareketli kare</Text>
              <Text style={s.motionSub}>
                {premium.isPremium
                  ? `Kısa, döngülü piksel hareket · bugün ${Math.max(motionLeft, 0)} hak`
                  : "Pro ile karen birkaç saniyelik döngüye dönüşür"}
              </Text>
            </View>
            {premium.isPremium ? (
              <Switch
                value={motion}
                onValueChange={toggleMotion}
                trackColor={{ true: frame.accentDeep, false: frame.line }}
                thumbColor={motion ? frame.accent : "#FFFFFF"}
              />
            ) : (
              <View style={s.proChip}>
                <Lock size={12} color={frame.accentInk} weight="bold" />
                <Text style={s.proChipText}>PRO</Text>
              </View>
            )}
          </View>
        </Pressable>

        {error ? (
          <View style={s.error} accessibilityRole="alert">
            <Text style={s.errorText}>{error.text}</Text>
            {error.settings ? (
              <PillButton
                tone="danger"
                label="Ayarları aç"
                onPress={() => Linking.openSettings()}
              />
            ) : null}
          </View>
        ) : null}
      </Paper>

      <View style={s.privacy}>
        <ShieldCheck size={18} color={frame.onCanvas} weight="fill" />
        <Text style={s.privacyText}>
          Fotoğrafının kendisi asla paylaşılmaz.{" "}
          {kind === "story" ? "Arkadaşların" : "Keşfet’teki herkes"} sadece
          piksel hâlini görür.
        </Text>
      </View>

      <View style={s.footer}>
        <PillButton
          tone="light"
          label={kind === "story" ? "Hikâyende paylaş" : "Keşfet’te paylaş"}
          disabled={!image || working}
          onPress={share}
        />
      </View>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  section: { paddingHorizontal: 12, marginBottom: 12 },
  sources: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  sourceCell: { flex: 1 },
  source: {
    minHeight: 76,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: frame.canvasRaised,
  },
  sourceOn: { backgroundColor: frame.paper },
  sourceText: { color: frame.onCanvasMuted, fontSize: 13, fontWeight: "600" },
  sourceTextOn: { color: frame.ink },
  card: { marginHorizontal: 6, padding: 6, paddingBottom: 12, gap: 10 },
  empty: {
    aspectRatio: 1.37,
    borderRadius: 28,
    backgroundColor: frame.inset,
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
    gap: 14,
  },
  emptyText: {
    color: frame.muted,
    fontSize: 15,
    lineHeight: 21,
    textAlign: "center",
  },
  todos: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: 4,
  },
  todo: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
    maxWidth: 220,
  },
  todoOn: { backgroundColor: frame.ink },
  todoText: { color: frame.inkSoft, fontSize: 14, fontWeight: "600" },
  todoTextOn: { color: "white" },
  caption: { marginHorizontal: 4 },
  motionRow: {
    marginHorizontal: 4,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 20,
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
  },
  motionIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: frame.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  motionTitle: { color: frame.ink, fontSize: 15, fontWeight: "700" },
  motionSub: { color: frame.muted, fontSize: 12, lineHeight: 16, marginTop: 2 },
  proChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: frame.accent,
  },
  proChipText: { color: frame.accentInk, fontSize: 11, fontWeight: "800", letterSpacing: 0.6 },
  error: {
    marginHorizontal: 4,
    padding: 12,
    gap: 10,
    borderRadius: 16,
    backgroundColor: frame.dangerSoft,
  },
  errorText: { color: frame.danger, fontSize: 14, textAlign: "center" },
  privacy: {
    flexDirection: "row",
    gap: 10,
    marginHorizontal: 12,
    marginTop: 12,
    padding: 14,
    borderRadius: 20,
    backgroundColor: frame.canvasRaised,
  },
  privacyText: {
    flex: 1,
    color: frame.onCanvasMuted,
    fontSize: 13,
    lineHeight: 19,
  },
  footer: { paddingHorizontal: 12, marginTop: 14 },
});
