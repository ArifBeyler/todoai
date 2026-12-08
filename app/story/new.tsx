import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useAccount } from "@/src/social/account";
// Share composer: story (24 hours, friends strip) or Keşfet post.
// Sources: a completed todo's scene, a gallery photo or a camera shot.
// Keşfet accepts regular photos, while stories still use pixel art.
import { router, useLocalSearchParams } from "expo-router";
import {
  Camera,
  Check,
  CheckSquare,
  Images,
  Lock,
  ShieldCheck,
  Sparkle,
  type Icon,
} from "phosphor-react-native";
import { useMemo, useRef, useState } from "react";
import {
  Alert,
  Linking,
  Image,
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
  prepareExplorePhoto,
  prepareMapStoryArt,
  sceneArt,
  toPixelArt,
  type ExplorePhoto,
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
import { pickChatPhoto } from "@/src/messages/chatPhoto";
import { useDraftKey, useSameAccount } from "@/src/onboarding/flow";
import {
  MAP_STORY_ERROR_TEXT,
  newRequestId,
  usePublishMapStory,
} from "@/src/discovery/mapStories";

/** Map mode without completed tasks: the user's own pixel character frame. */
const AVATAR_FRAME = "avatar";

const DESTINATIONS = [
  { key: "story", get label() { return uiText("Hikâye · 24 saat"); } },
  { key: "explore", get label() { return uiText("Keşfet"); } },
];

const SOURCES: { key: PostSource; label: string; icon: Icon }[] = [
  { key: "todo", get label() { return uiText("Görevlerimden"); }, icon: CheckSquare },
  { key: "gallery", get label() { return uiText("Galeri"); }, icon: Images },
  { key: "camera", get label() { return uiText("Kamera"); }, icon: Camera },
];

export default function NewStoryScreen() {
  useUiLanguage();
  const key = useDraftKey();
  return <StoryComposer key={key} />;
}

function StoryComposer() {
  useUiLanguage();
  const params = useLocalSearchParams<{ kind?: PostKind; from?: string }>();
  const avatar = useSessionStore((s) => s.pixelAvatar) ?? defaultAvatar;
  const todos = useTodoStore((s) => s.todos);
  const addPost = useStoryStore((s) => s.addPost);
  const sameAccount = useSameAccount();

  const [kind, setKind] = useState<PostKind>(
    params.kind === "explore" ? "explore" : params.kind === "map" ? "map" : "story",
  );
  const isMap = kind === "map";
  const publishMapStory = usePublishMapStory();
  // One request id per (image, caption): a retry after a network error is
  // idempotent; a changed frame or text is a new post.
  const request = useRef<{ image?: string; caption?: string; id: string }>({ id: newRequestId() });
  const [source, setSource] = useState<PostSource>(
    params.kind === "explore" ? "gallery" : "todo",
  );
  const [image, setImage] = useState<PixelArt>();
  const [sharedPhoto, setSharedPhoto] = useState<ExplorePhoto>();
  const [working, setWorking] = useState(false);
  /** The picked photo, only for the on-device pixelating animation. */
  const [photo, setPhoto] = useState<string>();
  const [caption, setCaption] = useState("");
  const [todoId, setTodoId] = useState<string>();
  const [error, setError] = useState<{ text: string; settings?: boolean }>();
  const [motion, setMotion] = useState(false);
  const [openToMeeting, setOpenToMeeting] = useState(false);
  const isExplorePhoto = kind === "explore" && source !== "todo";
  const premium = usePremium();
  const motionLeft = premium.remaining("motionPhoto");

  function toggleMotion(next: boolean) {
    if (!premium.isPremium) {
      router.push("/paywall");
      return;
    }
    if (next && motionLeft <= 0) {
      setError({ text: uiText("Bugünkü hareketli kare hakkın doldu. Yarın yenilenir.") });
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
    if (working) return;
    setError(undefined);
    setWorking(true);
    try {
      const uri = kind === "explore" ? (await pickChatPhoto(from))?.uri : await pickPhoto(from);
      if (!uri) return;
      setOpenToMeeting(false);
      setImage(undefined);
      setSharedPhoto(undefined);
      if (kind === "explore") {
        setSharedPhoto(await prepareExplorePhoto(uri));
      } else {
        setPhoto(uri);
        const result = await toPixelArt(uri, sceneFor(caption), { photoStyle: useSessionStore.getState().photoStyles[useAccount.getState().userId ?? "local"] });
        setImage(result.image);
      }
    } catch (e) {
      setError(
        e instanceof PermissionError
          ? { text: uiText("Kamera izni kapalı. Ayarlardan açabilirsin."), settings: true }
          : { text: uiText("Fotoğrafı hazırlayamadık. Başka bir fotoğraf dene.") },
      );
    } finally {
      setWorking(false);
    }
  }

  function pickSource(next: PostSource) {
    if (working) return;
    setOpenToMeeting(false);
    setSource(next);
    setImage(undefined);
    setSharedPhoto(undefined);
    setPhoto(undefined);
    setTodoId(undefined);
    setError(undefined);
    if (next !== "todo") void choosePhoto(next);
  }

  function chooseAvatarFrame() {
    setError(undefined);
    setTodoId(AVATAR_FRAME);
    setPhoto(undefined);
    setImage(sceneArt("day", avatar));
    setCaption((c) => c || uiText("Karakterim"));
  }

  async function shareOnMap(text: string) {
    if (!image) return;
    const owner = useAccount.getState().userId;
    setError(undefined);
    setWorking(true);
    try {
      let art: PixelArt;
      try {
        art = await prepareMapStoryArt(image);
      } catch {
        setError({ text: MAP_STORY_ERROR_TEXT.invalid_story });
        return;
      }
      const r = request.current;
      if (r.image !== art || r.caption !== text)
        request.current = { image: art, caption: text, id: newRequestId() };
      const failure = await publishMapStory(owner, art, text, request.current.id);
      if (!sameAccount() || useAccount.getState().userId !== owner) return;
      if (failure) {
        setError({ text: MAP_STORY_ERROR_TEXT[failure] });
        return;
      }
      addPost({ kind: "map", source, image: art, caption: text });
      router.back();
      Alert.alert(uiText("Hikâyen haritada"), uiText("Piksel karen 24 saat boyunca Keşfet’teki Yakındakiler haritasında görünecek."));
    } finally {
      setWorking(false);
    }
  }

  function share() {
    if (!sameAccount() || working) return;
    const text = caption.trim() || uiText("Bugünün karesi");
    if (isMap) {
      void shareOnMap(text);
      return;
    }
    if (kind === "explore" && source !== "todo") {
      if (!sharedPhoto) return;
      addPost({
        kind, source, image: sharedPhoto, format: "photo", caption: text,
        ...(openToMeeting ? { openToMeeting: true } : null),
      });
    } else {
      if (!image) return;
      const animate = motion && premium.consume("motionPhoto");
      addPost({ kind, source, image, caption: text, ...(animate ? { motion: true } : null) });
    }
    if (kind === "explore" && params.from !== "home") router.dismissTo({ pathname: "/(tabs)/explore", params: { view: "feed", panel: "questions" } });
    else router.back();
  }

  return (
    <FrameScreen title={isMap ? uiText("Haritada hikâye") : uiText("Paylaş")} back>
      <View style={s.section}>
        {isMap ? (
          <View style={s.mapMode}>
            <Text style={s.mapModeText}>{uiText("Haritada hikâye · 24 saat")}</Text>
          </View>
        ) : <SegmentedControl
          segments={DESTINATIONS}
          activeKey={kind}
          onSelect={(k) => {
            if (working || k === kind) return;
            setOpenToMeeting(false);
            if (source !== "todo") {
              setPhoto(undefined);
              setImage(undefined);
              setSharedPhoto(undefined);
              setError(undefined);
            }
            setKind(k as PostKind);
          }}
        />}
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
        {isExplorePhoto && (sharedPhoto || working) ? (
          sharedPhoto
            ? <Image source={{ uri: sharedPhoto }} resizeMode="contain" style={s.photoPreview} accessibilityLabel={uiText("Paylaşılacak fotoğraf")} />
            : <View style={s.empty}><Text style={s.emptyText}>{uiText("Fotoğraf hazırlanıyor…")}</Text></View>
        ) : image || working ? (
          <PhotoPixelate
            source={source === "todo" ? undefined : photo}
            image={image}
            label={
              image ? uiText("Paylaşılacak piksel kare") : uiText("Fotoğraf piksellere çevriliyor")
            }
          />
        ) : (
          <View style={s.empty}>
            <Text style={s.emptyText}>
              {source === "todo"
                ? done.length
                  ? uiText("Aşağıdan tamamladığın bir görevi seç.")
                  : isMap
                    ? uiText("Henüz tamamlanan görev yok. Karakterini paylaşabilir ya da galeriden veya kameradan bir kare ekleyebilirsin.")
                    : uiText("Henüz tamamlanan görev yok. Galeriden ya da kameradan bir kare ekleyebilirsin.")
                : uiText("Fotoğraf seçilmedi.")}
            </Text>
            {source !== "todo" ? (
              <PillButton
                label={source === "camera" ? uiText("Kamerayı aç") : uiText("Galeriyi aç")}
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

        {isMap && source === "todo" && !done.length ? (
          <View style={s.todos}>
            <Pressable
              accessibilityRole="radio"
              accessibilityLabel={uiText("Karakterim, kendi piksel karem")}
              accessibilityState={{ checked: todoId === AVATAR_FRAME }}
              onPress={chooseAvatarFrame}
            >
              <View style={[s.todo, todoId === AVATAR_FRAME && s.todoOn]}>
                <Text style={[s.todoText, todoId === AVATAR_FRAME && s.todoTextOn]}>{uiText("Karakterim")}</Text>
              </View>
            </Pressable>
          </View>
        ) : null}

        <TextInput
          value={caption}
          onChangeText={setCaption}
          placeholder={uiText("Bir şey yaz… (ör. Sahilde yürüdüm)")}
          placeholderTextColor={frame.faint}
          maxLength={80}
          style={[fieldStyle, s.caption]}
          accessibilityLabel={uiText("Açıklama")}
        />

        {isExplorePhoto && sharedPhoto && (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={uiText("Tanışmaya açığım")}
            accessibilityHint={uiText("Bu bilgi yalnızca bu paylaşımda görünür")}
            accessibilityState={{ checked: openToMeeting }}
            onPress={() => setOpenToMeeting((current) => !current)}
            style={s.motionRow}
          >
            <View style={[s.meetingCheck, openToMeeting && s.meetingChecked]}>
              {openToMeeting && <Check size={16} weight="bold" color={frame.accentInk} />}
            </View>
            <View style={s.meetingText}>
              <Text style={s.motionTitle}>{uiText("Tanışmaya açığım")}</Text>
              <Text style={s.motionSub}>{uiText("Bu bilgi yalnızca bu paylaşımda görünür.")}</Text>
            </View>
          </Pressable>
        )}

        {!isExplorePhoto && !isMap && <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: motion }}
          accessibilityLabel={uiText("Hareketli kare, Pro")}
          onPress={() => toggleMotion(!motion)}
        >
          <View style={s.motionRow}>
            <View style={s.motionIcon}>
              <Sparkle size={18} color={frame.accentInk} weight="fill" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={s.motionTitle}>{uiText("Hareketli kare")}</Text>
              <Text style={s.motionSub}>
                {premium.isPremium
                  ? uiText("Kısa, döngülü piksel hareket · bugün {{v1}} hak", [Math.max(motionLeft, 0)])
                  : uiText("Pro ile karen birkaç saniyelik döngüye dönüşür")}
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
        </Pressable>}

        {error ? (
          <View style={s.error} accessibilityRole="alert">
            <Text style={s.errorText}>{error.text}</Text>
            {error.settings ? (
              <PillButton
                tone="danger"
                label={uiText("Ayarları aç")}
                onPress={() => Linking.openSettings()}
              />
            ) : null}
          </View>
        ) : null}
      </Paper>

      <View style={s.privacy}>
        <ShieldCheck size={18} color={frame.onCanvas} weight="fill" />
        <Text style={s.privacyText}>
          {isMap
            ? uiText("Yakındakiler’de seni görebilen kişiler bu piksel kareyi 24 saat boyunca haritada görür. Haritada yalnızca yaklaşık bölgen gösterilir.")
            : kind === "story"
            ? uiText("Hikâyede fotoğrafının piksel hâli görünür.")
            : uiText("Bu denemede Keşfet paylaşımın bu cihazda kalır.")}
        </Text>
      </View>

      <View style={s.footer}>
        <PillButton
          tone="light"
          label={
            isMap
              ? working && image ? uiText("Paylaşılıyor…") : uiText("Haritada paylaş")
              : kind === "story" ? uiText("Hikâyende paylaş") : uiText("Keşfet’te paylaş")
          }
          disabled={!(isExplorePhoto ? sharedPhoto : image) || working}
          onPress={share}
        />
      </View>
    </FrameScreen>
  );
}

const s = StyleSheet.create({
  section: { paddingHorizontal: 12, marginBottom: 12 },
  mapMode: {
    minHeight: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.canvasRaised,
  },
  mapModeText: { color: frame.onCanvas, fontSize: 15, fontWeight: "700" },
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
  photoPreview: { aspectRatio: 1.37, borderRadius: 28, backgroundColor: frame.inset },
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
  meetingCheck: {
    width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, borderColor: frame.muted,
    alignItems: "center", justifyContent: "center",
  },
  meetingChecked: { backgroundColor: frame.accent, borderColor: frame.accentDeep },
  meetingText: { flex: 1 },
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
