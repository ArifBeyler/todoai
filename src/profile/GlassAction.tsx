// Frosted-glass pieces for the profile hero: round action buttons and small
// chips. iOS gets a real blur; other platforms use the translucent fill alone.
import { GlassBlur } from "@/src/ui/GlassBlur";
import type { Icon } from "phosphor-react-native";
import type { ReactNode } from "react";
import { Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { frame } from "@/src/ui/frame";
import { PressScale } from "@/src/ui/motion";

function Glass({ style, children }: { style: StyleProp<ViewStyle>; children: ReactNode }) {
  return (
    <View style={[s.glassBase, style]}>
      {Platform.OS === "ios" ? (
        <GlassBlur intensity={28} />
      ) : null}
      {children}
    </View>
  );
}

export function GlassCircle({
  icon: I,
  label,
  onPress,
  size = 60,
  primary,
  showLabel,
}: {
  icon: Icon;
  label: string;
  onPress: () => void;
  size?: number;
  primary?: boolean;
  showLabel?: boolean;
}) {
  const circle = { width: size, height: size, borderRadius: size / 2 };
  return (
    <View style={s.action}>
      <PressScale onPress={onPress} accessibilityLabel={label} scale={0.9} hitSlop={6}>
        {primary ? (
          <View style={[s.primary, circle]}>
            <I size={size * 0.4} color={frame.accentInk} weight="bold" />
          </View>
        ) : (
          <Glass style={[s.round, circle]}>
            <I size={size * 0.36} color="white" weight="bold" />
          </Glass>
        )}
      </PressScale>
      {showLabel ? (
        <Text style={s.actionLabel} numberOfLines={1} importantForAccessibility="no">
          {label}
        </Text>
      ) : null}
    </View>
  );
}

export function GlassChip({
  icon: I,
  label,
  tone = "glass",
  onPress,
}: {
  icon?: Icon;
  label: string;
  tone?: "glass" | "accent";
  onPress?: () => void;
}) {
  const fg = tone === "accent" ? frame.accentInk : "white";
  const body =
    tone === "accent" ? (
      <View style={[s.chip, s.chipAccent]}>
        {I ? <I size={13} color={fg} weight="fill" /> : null}
        <Text style={[s.chipText, { color: fg }]}>{label}</Text>
      </View>
    ) : (
      <Glass style={s.chip}>
        {I ? <I size={13} color={fg} weight="fill" /> : null}
        <Text style={[s.chipText, { color: fg }]}>{label}</Text>
      </Glass>
    );
  if (!onPress) return body;
  return (
    <PressScale onPress={onPress} accessibilityLabel={label} scale={0.94}>
      {body}
    </PressScale>
  );
}

const s = StyleSheet.create({
  glassBase: {
    overflow: "hidden",
    backgroundColor: frame.glassButton,
    borderWidth: 1,
    borderColor: frame.glassLine,
  },
  round: { alignItems: "center", justifyContent: "center" },
  primary: {
    backgroundColor: frame.accent,
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 8px 24px rgba(198,243,107,0.28)",
  },
  action: { alignItems: "center", gap: 7, minWidth: 72 },
  actionLabel: { color: "rgba(255,255,255,0.82)", fontSize: 12, fontWeight: "600" },
  chip: {
    height: 30,
    paddingHorizontal: 12,
    borderRadius: 15,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  chipAccent: { backgroundColor: frame.accent },
  chipText: { fontSize: 13, fontWeight: "600", letterSpacing: -0.1 },
});
