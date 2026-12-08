import { CaretLeft, CaretRight, UserPlus } from "phosphor-react-native";
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FlatList,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { TAB_BAR_HEIGHT } from "@/src/components/CustomTabBar";
import { showSamples, useDiscoverFrames } from "@/src/discovery/frames";
import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { frame } from "@/src/ui/frame";
import { ChoiceQuestion } from "./ChoiceQuestion";
import { FeedCard } from "./FeedCard";
import { distanceKm, type FeedItem } from "./feed";
import { useCrushPreferences } from "./crushPreferences";
import { preferencePrompts } from "./questions";

export function ExploreDeck({
  showFrame,
}: {
  showFrame: (id: string) => void;
}) {
  useUiLanguage();
  const frames = useDiscoverFrames();
  const { prefs, real } = useCrushPreferences();
  const items = useMemo(() => {
    const photos: FeedItem[] = frames.map(frame => ({
      type: "frame", key: "f-" + frame.id, frame, distanceKm: distanceKm(frame),
    }));
    const deck: FeedItem[] = [];
    let photo = 0;
    preferencePrompts.forEach((prompt, i) => {
      deck.push({ type: "question", key: "q-" + prompt.id, prompt, slot: i });
      if (i % 3 === 1 && photo < photos.length) deck.push(photos[photo++]);
    });
    return deck.concat(photos.slice(photo));
  }, [frames]);
  const first = items.findIndex(
    (item) =>
      item.type === "question" &&
      prefs.data?.answers[item.prompt.id] === undefined,
  );
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const list = useRef<FlatList<FeedItem>>(null);
  const current = useRef(0);
  const initialized = useRef(false);
  const touched = useRef(false);
  const reduced = useReducedMotion();
  const { bottom } = useSafeAreaInsets();
  function move(i: number, animated = !reduced) {
    touched.current = true;
    if (i < 0 || i >= items.length || !width) return;
    Keyboard.dismiss();
    current.current = i;
    setIndex(i);
    list.current?.scrollToOffset({ offset: i * width, animated });
  }
  useEffect(() => {
    if (!width || initialized.current || (real && prefs.isPending)) return;
    initialized.current = true;
    if (!touched.current) move(Math.max(0, first), false);
  }, [width, real, prefs.isPending, first]);
  const position = Math.min(index, items.length - 1);
  const active = items[position];
  return (
    <View
      style={[s.deck, { marginBottom: bottom + TAB_BAR_HEIGHT + 12 }]}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      <View style={s.toolbar}>
        <Text style={s.heading}>
          {uiText(
            active?.type === "frame" ? "Paylaşılan kare" : "Soru kartları",
          )}
        </Text>
        {!showSamples && !frames.some((f) => !f.own) && (
          <Pressable
            style={s.button}
            accessibilityRole="button"
            accessibilityLabel={uiText("Arkadaşını davet et")}
            onPress={() => router.push("/invite")}
          >
            <UserPlus size={20} color={frame.onCanvas} />
          </Pressable>
        )}
      </View>
      {width > 0 && (
        <FlatList
          key={width}
          ref={list}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          style={s.list}
          keyboardShouldPersistTaps="handled"
          data={items}
          keyExtractor={(item) => item.key}
          initialScrollIndex={position}
          initialNumToRender={2}
          windowSize={3}
          getItemLayout={(_, i) => ({
            length: width,
            offset: width * i,
            index: i,
          })}
          onScrollBeginDrag={() => {
            touched.current = true;
            Keyboard.dismiss();
          }}
          onMomentumScrollEnd={(e) => {
            const i = Math.max(
              0,
              Math.min(
                items.length - 1,
                Math.round(e.nativeEvent.contentOffset.x / width),
              ),
            );
            current.current = i;
            setIndex(i);
          }}
          renderItem={({ item, index: i }) => {
            const advance = () => {
              if (current.current === i) move(i + 1);
            };
            return (
              <ScrollView
                style={{ width }}
                contentContainerStyle={s.page}
                keyboardShouldPersistTaps="handled"
                automaticallyAdjustKeyboardInsets
                accessibilityElementsHidden={i !== position}
                importantForAccessibility={
                  i === position ? "auto" : "no-hide-descendants"
                }
              >
                {item.type === "question" ? (
                  <ChoiceQuestion prompt={item.prompt} onAnswered={advance} />
                ) : (
                  <FeedCard
                    frame={item.frame}
                    distanceKm={item.distanceKm}
                    width={width - 32}
                    onShowOnMap={() => showFrame(item.frame.id)}
                    onReply={() => {
                      const next = items.findIndex(
                        (it, j) => j > i && it.type === "question",
                      );
                      move(next < 0 ? Math.max(0, first) : next);
                    }}
                  />
                )}
              </ScrollView>
            );
          }}
        />
      )}
      <View style={s.nav}>
        <Pressable
          accessibilityLabel={uiText("Önceki kart")}
          accessibilityRole="button"
          disabled={!position}
          style={[s.button, !position && s.disabled]}
          onPress={() => move(position - 1)}
        >
          <CaretLeft size={18} color="white" />
        </Pressable>
        <Text style={s.count}>
          {position + 1} / {items.length}
        </Text>
        <Pressable
          accessibilityLabel={uiText("Sonraki kart")}
          accessibilityRole="button"
          disabled={position === items.length - 1}
          style={[s.button, position === items.length - 1 && s.disabled]}
          onPress={() => move(position + 1)}
        >
          <CaretRight size={18} color="white" />
        </Pressable>
      </View>
    </View>
  );
}
const s = StyleSheet.create({
  deck: { flex: 1, width: "100%", maxWidth: 640, alignSelf: "center" },
  toolbar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
    paddingHorizontal: 18,
  },
  heading: { fontSize: 18, fontWeight: "700", color: frame.onCanvas },
  list: { flex: 1 },
  page: { paddingHorizontal: 16, paddingVertical: 6 },
  nav: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 18,
    paddingVertical: 4,
  },
  count: {
    color: frame.onCanvasMuted,
    fontSize: 14,
    fontVariant: ["tabular-nums"],
  },
  button: {
    height: 44,
    width: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.canvasRaised,
  },
  disabled: { opacity: 0.35 },
});
