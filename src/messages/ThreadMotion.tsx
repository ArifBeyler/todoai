import { router } from "expo-router";
import {
  createContext,
  useEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react";
import { Pressable, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { frame } from "@/src/ui/frame";

export const dmCurve = Easing.bezier(0.22, 1, 0.36, 1);
export const leaveThread = () =>
  router.canGoBack() ? router.back() : router.replace("/(tabs)/messages");
export const ChatBack = createContext(leaveThread);

export function ThreadLink({
  peer,
  notice,
  ...props
}: ComponentProps<typeof Pressable> & { peer: string; notice?: boolean }) {
  const anchor = useRef<View>(null);
  return (
    <Pressable
      {...props}
      ref={anchor}
      collapsable={false}
      onPress={() => {
        anchor.current?.measureInWindow((x, y, w, h) => {
          router.push({
            pathname: "/messages/[id]",
            params: {
              id: peer,
              dmOrigin: [x, y, w, h].join(","),
              ...(notice && { notice: "1" }),
            },
          });
        });
      }}
    />
  );
}

export function ThreadMotion({
  origin,
  notice,
  children,
}: {
  origin?: string;
  notice: boolean;
  children: ReactNode;
}) {
  const { width, height } = useWindowDimensions();
  const values = origin?.split(",").map(Number);
  const valid =
    values?.length === 4 &&
    values.every(Number.isFinite) &&
    values[2] > 0 &&
    values[3] > 0;
  const [x, y, w, h] = valid ? values : [0, 16, width, height];
  const progress = useSharedValue(0);
  const leaving = useRef(false);
  useEffect(() => {
    progress.value = withTiming(1, {
      duration: notice ? 390 : 300,
      easing: dmCurve,
    });
  }, [progress, notice]);
  const outer = useAnimatedStyle(() => {
    const t = 1 - progress.value;
    return {
      left: notice ? x * t : 0,
      top: notice ? y * t : 0,
      width: notice ? width + (w - width) * t : width,
      height: notice ? height + (h - height) * t : height,
      opacity: notice ? 1 : progress.value,
      borderRadius: t * (notice ? 16 : 28),
      transform: [
        { translateY: notice ? 0 : (valid ? y + h / 2 - height / 2 : 16) * t },
        { scaleX: valid && !notice ? 1 - 0.06 * t : 1 },
        { scaleY: valid && !notice ? 1 - 0.7 * t : 1 },
      ],
    };
  });
  const inner = useAnimatedStyle(() => ({
    left: notice ? -x * (1 - progress.value) : 0,
    top: notice ? -y * (1 - progress.value) : 0,
  }));
  const back = () => {
    if (leaving.current) return;
    leaving.current = true;
    progress.value = withTiming(
      0,
      { duration: 220, easing: dmCurve },
      (done) => {
        if (done) runOnJS(leaveThread)();
      },
    );
  };
  return (
    <ChatBack.Provider value={back}>
      <View
        style={{ flex: 1, backgroundColor: frame.canvas, overflow: "hidden" }}
      >
        <Animated.View
          style={[{ position: "absolute", overflow: "hidden" }, outer]}
        >
          <Animated.View style={[{ width, height }, inner]}>
            {children}
          </Animated.View>
        </Animated.View>
      </View>
    </ChatBack.Provider>
  );
}
