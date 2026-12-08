import { useEffect, useRef, useState } from "react";
import { AppState, Image, Pressable, ScrollView, StyleSheet, Text, View, type ImageSourcePropType } from "react-native";
import { useReducedMotion } from "react-native-reanimated";
import { frame } from "@/src/ui/frame";

export type EventCard = { id: string; title: string; subtitle: string; image: ImageSourcePropType };
export type CarouselSelection = { highlighted?: string; onHighlight: (id: string) => void };

export function EventCarousel({ cards, highlighted, onHighlight, onOpen }: CarouselSelection & {
  cards: EventCard[]; onOpen: (id: string) => void;
}) {
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  const programTarget = useRef<number | null>(null);
  const [width, setWidth] = useState(0);
  const [touched, setTouched] = useState(false);
  const [foreground, setForeground] = useState(AppState.currentState !== "background");
  const reduced = useReducedMotion();
  const index = Math.max(0, cards.findIndex(card => card.id === highlighted));
  const next = cards[(index + 1) % cards.length]?.id;
  const stride = Math.max(1, width - 34);
  useEffect(() => {
    const sub = AppState.addEventListener("change", state => setForeground(state === "active"));
    return () => sub.remove();
  }, []);
  useEffect(() => {
    const x = index * stride;
    if (width && Math.round(offset.current / stride) !== index) {
      programTarget.current = x;
      scroll.current?.scrollTo({ x, animated: !reduced });
    }
  }, [width, index, stride, reduced]);
  useEffect(() => {
    if (!width || reduced || touched || !foreground || cards.length < 2) return;
    const timer = setTimeout(() => onHighlight(next), 5000);
    return () => clearTimeout(timer);
  }, [width, reduced, touched, foreground, cards.length, next, onHighlight]);

  return <View onLayout={e => setWidth(e.nativeEvent.layout.width)}>
    <ScrollView ref={scroll} horizontal showsHorizontalScrollIndicator={false}
      snapToInterval={stride} decelerationRate="fast" disableIntervalMomentum
      onTouchStart={() => { programTarget.current = null; setTouched(true); }}
      onScrollBeginDrag={() => { programTarget.current = null; setTouched(true); }}
      onScroll={e => {
        offset.current = e.nativeEvent.contentOffset.x;
        if (programTarget.current !== null) {
          if (Math.abs(offset.current - programTarget.current) < 2) programTarget.current = null;
          return;
        }
        const card = cards[Math.round(e.nativeEvent.contentOffset.x / stride)];
        if (card && card.id !== highlighted) { setTouched(true); onHighlight(card.id); }
      }} scrollEventThrottle={16}
      contentContainerStyle={{ gap: 10, paddingRight: 44 }}>
      {cards.map(card => <Pressable key={card.id} accessibilityRole="button"
        accessibilityState={{ selected: highlighted === card.id }} onPress={() => onOpen(card.id)}
        style={[s.card, { width: Math.max(1, stride - 10) }, card.id === highlighted && s.active]}>
        <Image source={card.image} style={s.image} accessible={false} />
        <View style={s.copy}>
          <Text style={s.title} numberOfLines={2}>{card.title}</Text>
          <Text style={s.meta} numberOfLines={2}>{card.subtitle}</Text>
        </View>
      </Pressable>)}
    </ScrollView>
  </View>;
}

const s = StyleSheet.create({
  card: { minHeight: 112, borderRadius: 16, overflow: "hidden", flexDirection: "row",
    alignItems: "center", backgroundColor: frame.paperRaised, borderWidth: 2, borderColor: "transparent" },
  active: { borderColor: frame.accent },
  image: { width: "44%", height: "100%", backgroundColor: frame.paper },
  copy: { flex: 1, padding: 10, gap: 5 },
  title: { color: frame.ink, fontSize: 18, fontWeight: "700", letterSpacing: -0.5 },
  meta: { color: frame.muted, fontSize: 12 },
});
