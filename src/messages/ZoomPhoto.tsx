import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Image,
  Modal,
  Pressable,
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
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { uiText } from "@/src/i18n/uiCopy";
import { dmCurve } from "./ThreadMotion";

type Rect = { x: number; y: number; width: number; height: number };

export function ZoomPhoto({
  source,
  aspect,
  radius,
  label,
  children,
}: {
  source: ImageSourcePropType;
  aspect: number;
  radius: number;
  label: string;
  children: ReactNode;
}) {
  const anchor = useRef<View>(null);
  const [origin, setOrigin] = useState<Rect | null>(null);
  return (
    <>
      <Pressable
        accessibilityRole="imagebutton"
        accessibilityLabel={label}
        ref={anchor}
        collapsable={false}
        onPress={() =>
          anchor.current?.measureInWindow((x, y, width, height) => {
            if (width && height) setOrigin({ x, y, width, height });
          })
        }
      >
        {children}
      </Pressable>
      {origin && (
        <PhotoDialog
          source={source}
          origin={origin}
          aspect={aspect}
          radius={radius}
          done={() => setOrigin(null)}
        />
      )}
    </>
  );
}

function PhotoDialog({
  source,
  origin,
  aspect,
  radius,
  done,
}: {
  source: ImageSourcePropType;
  origin: Rect;
  aspect: number;
  radius: number;
  done: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [ratio, setRatio] = useState(aspect);
  const w = Math.min(width, height * ratio),
    h = w / ratio;
  const progress = useSharedValue(0);
  const closing = useRef(false);
  useEffect(() => {
    progress.value = withTiming(1, { duration: 310, easing: dmCurve });
  }, [progress]);
  const close = () => {
    if (closing.current) return;
    closing.current = true;
    progress.value = withTiming(
      0,
      { duration: 310, easing: dmCurve },
      (finished) => {
        if (finished) runOnJS(done)();
      },
    );
  };
  const backdrop = useAnimatedStyle(() => ({ opacity: progress.value }));
  const photo = useAnimatedStyle(() => {
    const t = progress.value;
    return {
      left: origin.x + ((width - w) / 2 - origin.x) * t,
      top: origin.y + ((height - h) / 2 - origin.y) * t,
      width: origin.width + (w - origin.width) * t,
      height: origin.height + (h - origin.height) * t,
      borderRadius: radius * (1 - t),
    };
  });
  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={close}
    >
      <Pressable
        style={{ flex: 1 }}
        accessibilityRole="button"
        accessibilityLabel={uiText("Kapat")}
        onPress={close}
      >
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "#090909" },
            backdrop,
          ]}
        />
        <Animated.View
          style={[{ position: "absolute", overflow: "hidden" }, photo]}
        >
          <Image
            source={source}
            resizeMode="cover"
            style={StyleSheet.absoluteFill}
            onLoad={({ nativeEvent }) => {
              const image = nativeEvent.source;
              if (image?.width && image.height)
                setRatio(image.width / image.height);
            }}
          />
        </Animated.View>
        <Animated.View
          style={[
            {
              position: "absolute",
              top: insets.top + 12,
              right: 16,
              borderRadius: 20,
              backgroundColor: "#303030",
              paddingHorizontal: 12,
            },
            backdrop,
          ]}
        >
          <Text style={{ fontSize: 30, color: "white" }}>×</Text>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}
