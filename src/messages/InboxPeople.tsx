import { useEffect, useRef, useState } from "react";
import { CaretDown, NotePencil } from "phosphor-react-native";
import {
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ImageSourcePropType,
} from "react-native";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { uiText } from "@/src/i18n/uiCopy";
import { frame } from "@/src/ui/frame";
import { openThread } from "./direct";
import { dmCurve, ThreadLink } from "./ThreadMotion";

type Person = { id: string; name: string; image: ImageSourcePropType };
export function InboxPeople({ people }: { people: Person[] }) {
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const [width, setWidth] = useState(0);
  const progress = useSharedValue(0);
  const peers = people.slice(0, 4);
  const toggle = () => {
    setOpen(!open);
    progress.value = withTiming(open ? 0 : 1, {
      duration: 300,
      easing: dmCurve,
    });
  };
  const strip = useAnimatedStyle(() => ({ height: progress.value * 86 }));
  if (!people.length) return null;
  return (
    <View
      style={s.tools}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
    >
      <View style={s.bar}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={uiText("Çevrem")}
          aria-expanded={open}
          accessibilityState={{ expanded: open }}
          onPress={toggle}
          style={s.stack}
        >
          {peers.slice(0, 3).map((p, i) => (
            <Image
              key={p.id}
              source={p.image}
              style={[s.mini, { marginLeft: i ? -12 : 0 }]}
            />
          ))}
          <CaretDown
            size={16}
            color={frame.onCanvas}
            style={{ transform: [{ rotate: open ? "180deg" : "0deg" }] }}
          />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={uiText("Yeni mesaj")}
          onPress={() => setPicker(true)}
          style={s.compose}
        >
          <NotePencil size={19} color={frame.onCanvas} />
          <Text style={s.label}>{uiText("Yeni mesaj")}</Text>
        </Pressable>
      </View>
      <Animated.View
        pointerEvents={open ? "auto" : "none"}
        accessibilityElementsHidden={!open}
        importantForAccessibility={open ? "auto" : "no-hide-descendants"}
        style={[s.strip, strip]}
      >
        {peers.map((p, i) => (
          <Avatar
            key={p.id}
            person={p}
            index={i}
            cellWidth={width / peers.length}
            progress={progress}
            open={open}
          />
        ))}
      </Animated.View>
      {picker && (
        <RecipientSheet
          people={people}
          dismiss={(id) => {
            setPicker(false);
            if (id) openThread(id);
          }}
        />
      )}
    </View>
  );
}

function Avatar({
  person,
  index,
  cellWidth,
  progress,
  open,
}: {
  person: Person;
  index: number;
  cellWidth: number;
  progress: SharedValue<number>;
  open: boolean;
}) {
  const motion = useAnimatedStyle(() => {
    const t = 1 - progress.value;
    return {
      opacity: progress.value,
      transform: [
        { translateX: (20 + index * 12 - cellWidth * (index + 0.5)) * t },
        { translateY: -57 * t },
        { scale: 1 - 0.64 * t },
      ],
    };
  });
  return (
    <Animated.View style={[{ width: cellWidth }, motion]}>
      <ThreadLink
        peer={person.id}
        disabled={!open}
        accessibilityRole="button"
        accessibilityLabel={person.name + " " + uiText("ile sohbeti aç")}
        style={s.person}
      >
        <Image source={person.image} style={s.avatar} />
        <Text numberOfLines={1} style={s.label}>
          {person.name}
        </Text>
      </ThreadLink>
    </Animated.View>
  );
}

function RecipientSheet({
  people,
  dismiss,
}: {
  people: Person[];
  dismiss: (id?: string) => void;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const progress = useSharedValue(0);
  const drag = useSharedValue(0);
  const closing = useRef(false);
  useEffect(() => {
    progress.value = withTiming(1, { duration: 370, easing: dmCurve });
  }, [progress]);
  const close = (id?: string) => {
    if (closing.current) return;
    closing.current = true;
    progress.value = withTiming(
      0,
      { duration: 240, easing: dmCurve },
      (done) => {
        if (done) runOnJS(dismiss)(id);
      },
    );
  };
  const grip = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderMove: (_, g) => {
      drag.value = Math.max(0, g.dy);
    },
    onPanResponderRelease: (_, g) => {
      if (g.dy > 55) close();
      else drag.value = withTiming(0);
    },
    onPanResponderTerminate: () => {
      drag.value = withTiming(0);
    },
  });
  const shade = useAnimatedStyle(() => ({ opacity: progress.value * 0.55 }));
  const sheet = useAnimatedStyle(() => ({
    transform: [
      { translateY: (1 - progress.value) * height * 0.8 + drag.value },
    ],
  }));
  return (
    <Modal
      visible
      transparent
      animationType="none"
      onRequestClose={() => close()}
    >
      <View style={{ flex: 1, justifyContent: "flex-end" }}>
        <Animated.View
          style={[StyleSheet.absoluteFill, { backgroundColor: "black" }, shade]}
        />
        <Pressable
          style={StyleSheet.absoluteFill}
          accessibilityLabel={uiText("Kapat")}
          onPress={() => close()}
        />
        <Animated.View
          style={[
            s.sheet,
            { maxHeight: height * 0.8, paddingBottom: insets.bottom + 12 },
            sheet,
          ]}
        >
          <View {...grip.panHandlers} style={s.handleArea}>
            <View style={s.handle} />
          </View>
          <View style={s.bar}>
            <Text style={s.title}>{uiText("Yeni mesaj")}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={uiText("Kapat")}
              onPress={() => close()}
              hitSlop={10}
            >
              <Text style={s.title}>×</Text>
            </Pressable>
          </View>
          <ScrollView>
            {people.map((p) => (
              <Pressable
                key={p.id}
                accessibilityRole="button"
                onPress={() => close(p.id)}
                style={s.row}
              >
                <Image source={p.image} style={s.avatar} />
                <Text style={s.label}>{p.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  tools: { marginHorizontal: 14, marginBottom: 12 },
  bar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stack: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 4,
  },
  mini: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    borderColor: frame.canvas,
  },
  compose: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 44,
    paddingHorizontal: 8,
  },
  label: { fontSize: 14, fontWeight: "600", color: frame.onCanvas },
  strip: { flexDirection: "row" },
  person: { alignItems: "center", paddingTop: 6, gap: 4 },
  avatar: { width: 48, height: 48, borderRadius: 24 },
  sheet: {
    backgroundColor: frame.canvasRaised,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
  },
  handleArea: { alignItems: "center", padding: 12 },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: frame.onCanvasMuted,
  },
  title: { fontSize: 21, color: frame.onCanvas, fontWeight: "700" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    gap: 12,
  },
});
