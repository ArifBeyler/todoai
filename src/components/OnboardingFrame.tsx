// Onboarding shell in the DayFrame screen language: near-black canvas, a thin
// progress capsule row (like the frame dots in JournalGallery), content on
// paper cards and a CTA pinned to the bottom safe area.
// Used only by app/(onboarding)/* and src/components/OnboardingSlide.tsx.
import type { Icon } from "phosphor-react-native";
import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { frame } from "@/src/ui/frame";

/** 4pt capsules, the active one 14pt wide. `tone` picks canvas or paper colors. */
export function ProgressDots({
  count,
  index,
  tone = "canvas",
  style,
}: {
  count: number;
  index: number;
  tone?: "canvas" | "paper";
  style?: StyleProp<ViewStyle>;
}) {
  const idle = tone === "canvas" ? "rgba(255,255,255,0.22)" : "#BDBBB9";
  const active = tone === "canvas" ? frame.onCanvas : "#767779";
  return (
    <View
      style={[s.dots, style]}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`Adım ${index + 1} / ${count}`}
    >
      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={[
            s.dot,
            { backgroundColor: i === index ? active : idle },
            i === index && s.dotActive,
          ]}
        />
      ))}
    </View>
  );
}

/** Big white heading + muted line, sitting directly on the canvas. */
export function CanvasHeading({
  title,
  body,
  align = "left",
}: {
  title: string;
  body?: string;
  align?: "left" | "center";
}) {
  return (
    <View style={[s.heading, align === "center" && { alignItems: "center" }]}>
      <Text
        accessibilityRole="header"
        style={[s.headingTitle, align === "center" && s.center]}
      >
        {title}
      </Text>
      {body ? (
        <Text style={[s.headingBody, align === "center" && s.center]}>
          {body}
        </Text>
      ) : null}
    </View>
  );
}

/** Quiet text action on the canvas (skip, secondary choice). 44pt tall. */
export function CanvasLink({
  label,
  onPress,
  icon: I,
  disabled,
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  icon?: Icon;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
    >
      {({ pressed }) => (
        <View
          style={[
            s.link,
            (pressed || disabled) && { opacity: disabled ? 0.45 : 0.6 },
          ]}
        >
          {I ? <I size={16} color={frame.onCanvasMuted} /> : null}
          <Text style={s.linkText}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

/**
 * Full onboarding screen: optional top bar, scrolling body, pinned footer.
 * `keyboard` wraps everything in a KeyboardAvoidingView (text input screens).
 */
export function OnboardingScreen({
  top,
  children,
  footer,
  keyboard,
  centered,
}: {
  top?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  keyboard?: boolean;
  /** Vertically center the body when it is shorter than the screen. */
  centered?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const body = (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <StatusBar style="light" />
      <View style={s.column}>
        {top ? <View style={s.top}>{top}</View> : null}
        <ScrollView
          style={{ flex: 1 }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            s.body,
            centered && { justifyContent: "center" },
          ]}
        >
          {children}
        </ScrollView>
        {footer ? (
          <View
            style={[s.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}
          >
            {footer}
          </View>
        ) : null}
      </View>
    </View>
  );
  if (!keyboard) return body;
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: frame.canvas }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      {body}
    </KeyboardAvoidingView>
  );
}

/** Light raised text-field surface used on paper. Apply to a TextInput. */
export const fieldStyle = StyleSheet.create({
  input: {
    minHeight: 54,
    backgroundColor: frame.paperRaised,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: frame.line,
    paddingHorizontal: 16,
    fontSize: 16,
    color: frame.ink,
  },
}).input;

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  column: { flex: 1, width: "100%", maxWidth: 520, alignSelf: "center" },
  top: {
    minHeight: 52,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  body: { flexGrow: 1, paddingTop: 8, paddingBottom: 16, gap: 5 },
  footer: { paddingHorizontal: 14, paddingTop: 10, gap: 4 },
  dots: { flexDirection: "row", gap: 3, alignItems: "center" },
  dot: { width: 4, height: 4, borderRadius: 2 },
  dotActive: { width: 14 },
  heading: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 18, gap: 8 },
  headingTitle: {
    fontSize: 32,
    lineHeight: 36,
    fontWeight: "600",
    letterSpacing: -1,
    color: frame.onCanvas,
  },
  headingBody: { fontSize: 16, lineHeight: 22, color: frame.onCanvasMuted },
  center: { textAlign: "center" },
  link: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: 12,
  },
  linkText: { color: frame.onCanvasMuted, fontSize: 15, fontWeight: "600" },
});
