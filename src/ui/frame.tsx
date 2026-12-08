import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// DayFrame screen kit. Every screen uses the language of the home screen (Günlüğüm):
// a near-black canvas, light "paper" cards with large radii, dark pill buttons and
// muted inset surfaces. Use these instead of the older tokens in ./tokens.
import { router } from "expo-router";
import { ArrowLeft, CaretRight, type Icon } from "phosphor-react-native";
import type { ReactNode } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { BreathingDots, DotLoader } from "@/src/pixel/DotLoader";

export const frame = {
  canvas: "#0D0F13",
  canvasRaised: "#1B1D21",
  canvasButton: "#2A2C31",
  paper: "#EEEDEC",
  paperRaised: "#FAFAF9",
  inset: "#DBDBDA",
  insetSoft: "#E4E3E1",
  ink: "#15171A",
  inkSoft: "#45474A",
  muted: "#626367",
  faint: "#9A9B9E",
  onCanvas: "#FAFAFA",
  onCanvasMuted: "#A9ABAF",
  line: "rgba(0,0,0,0.07)",
  lineOnCanvas: "rgba(255,255,255,0.12)",
  success: "#365C48",
  successSoft: "#E2EFE6",
  danger: "#B5402F",
  dangerSoft: "#F6E3DF",
  /** Lime accent: active tab, live markers, premium highlights. */
  accent: "#C6F36B",
  accentDeep: "#4E6B1C",
  accentInk: "#18210A",
  /** Frosted glass on top of photos and the canvas (navbar, floating buttons). */
  glass: "rgba(38,40,44,0.58)",
  glassButton: "rgba(255,255,255,0.14)",
  glassLine: "rgba(255,255,255,0.16)",
  radiusPaper: 34,
  radiusInner: 22,
  radiusPill: 999,
} as const;

/** Bottom padding that clears the floating tab bar. */
export const TAB_SCROLL_PADDING = 130;

type ScreenProps = {
  title: string;
  /** Show a back button (stack screens). Tab screens leave it off. */
  back?: boolean | (() => void);
  right?: ReactNode;
  children: ReactNode;
  /** Use a plain View instead of a ScrollView (lists, chat). */
  scroll?: boolean;
  /** Extra bottom padding, e.g. TAB_SCROLL_PADDING on tab screens. */
  bottomPadding?: number;
  contentStyle?: StyleProp<ViewStyle>;
};

export function FrameScreen({
  title,
  back,
  right,
  children,
  scroll = true,
  bottomPadding,
  contentStyle,
}: ScreenProps) {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  const header = (
    <FrameHeader title={title} back={back} right={right} top={insets.top} />
  );
  const pad = bottomPadding ?? insets.bottom + 24;
  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      {scroll ? (
        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[{ paddingBottom: pad }, contentStyle]}
        >
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1 }, contentStyle]}>
          {header}
          {children}
        </View>
      )}
    </View>
  );
}

export function FrameHeader({
  title,
  back,
  right,
  top,
}: {
  title: string;
  back?: boolean | (() => void);
  right?: ReactNode;
  top: number;
}) {
  useUiLanguage();
  return (
    <View style={[s.header, { marginTop: top + 8 }]}>
      {back ? (
        <IconButton
          icon={ArrowLeft}
          label={uiText("Geri")}
          onPress={() =>
            typeof back === "function"
              ? back()
              : router.canGoBack()
                ? router.back()
                : router.replace("/(tabs)/home")
          }
        />
      ) : null}
      <Text
        accessibilityRole="header"
        numberOfLines={1}
        style={[s.title, back ? s.titleWithBack : null]}
      >
        {title}
      </Text>
      <View style={s.headerRight}>{right}</View>
    </View>
  );
}

/** Round dark button used on the canvas (back, close, header actions). */
export function IconButton({
  icon: I,
  label,
  onPress,
  tone = "canvas",
  loading = false,
}: {
  icon: Icon;
  label: string;
  loading?: boolean;
  onPress: () => void;
  tone?: "canvas" | "paper";
}) {
  useUiLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={loading}
      accessibilityState={{ busy: loading, disabled: loading }}
      hitSlop={6}
      onPress={onPress}
    >
      <View style={[s.iconButton, tone === "paper" && s.iconButtonPaper]}>
        {loading ? <DotLoader size={18} color={tone === "paper" ? frame.ink : "white"} />
          : <I size={20} color={tone === "paper" ? frame.ink : "white"} />}
      </View>
    </Pressable>
  );
}

/** The big light card. Stack several with a 5pt gap like the home screen. */
export function Paper({
  children,
  style,
  title,
  trailing,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  title?: string;
  trailing?: ReactNode;
}) {
  useUiLanguage();
  return (
    <View style={[s.paper, style]}>
      {title ? (
        <View style={s.paperHeader}>
          <Text style={s.paperTitle}>{title}</Text>
          {trailing}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** Small caption above a group, on paper. */
export function Caption({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  useUiLanguage();
  return <Text style={[s.caption, style]}>{children}</Text>;
}

/** Raised rounded group that holds rows inside a Paper. */
export function Inset({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  useUiLanguage();
  return <View style={[s.inset, style]}>{children}</View>;
}

export function Row({
  icon: I,
  label,
  detail,
  onPress,
  last,
  trailing,
  destructive,
  accessibilityLabel,
}: {
  icon?: Icon;
  label: string;
  detail?: string;
  onPress?: () => void;
  last?: boolean;
  trailing?: ReactNode;
  destructive?: boolean;
  /** Overrides the spoken label (defaults to `label`). */
  accessibilityLabel?: string;
}) {
  useUiLanguage();
  const content = (
    <View style={[s.row, !last && s.rowLine]}>
      {I ? (
        <View style={s.rowIcon}>
          <I size={18} color={destructive ? frame.danger : frame.inkSoft} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[s.rowLabel, destructive && { color: frame.danger }]}>
          {label}
        </Text>
        {detail ? <Text style={s.rowDetail}>{detail}</Text> : null}
      </View>
      {trailing ??
        (onPress ? <CaretRight size={15} color={frame.faint} /> : null)}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View style={pressed ? { opacity: 0.6 } : null}>{content}</View>
      )}
    </Pressable>
  );
}

// Pressable styles live on inner Views: NativeWind's Pressable wrapper drops
// function-form `style` on iOS.
export function PillButton({
  label,
  onPress,
  icon: I,
  tone = "dark",
  disabled,
  loading,
  style,
}: {
  label: string;
  onPress: () => void;
  icon?: Icon;
  tone?: "dark" | "light" | "success" | "danger";
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  useUiLanguage();
  const fg =
    tone === "dark"
      ? "white"
      : tone === "success"
        ? frame.success
        : tone === "danger"
          ? frame.danger
          : frame.ink;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled, busy: !!loading }}
      disabled={disabled || loading}
      onPress={onPress}
    >
      {({ pressed }) => (
        <View
          style={[
            s.pill,
            tone === "light" && s.pillLight,
            tone === "success" && s.pillSuccess,
            tone === "danger" && s.pillDanger,
            (disabled || pressed) && { opacity: disabled ? 0.45 : 0.85 },
            style,
          ]}
        >
          {loading ? (
            <>
              <DotLoader color={fg} size={16} />
              <Text style={[s.pillText, { color: fg }]}>{label}</Text>
            </>
          ) : (
            <>
              {I ? <I size={18} color={fg} weight="bold" /> : null}
              <Text style={[s.pillText, { color: fg }]}>{label}</Text>
            </>
          )}
        </View>
      )}
    </Pressable>
  );
}

/** Dark capsule chip, the "Harita" button on home. */
export function CanvasChip({
  label,
  icon: I,
  onPress,
}: {
  label: string;
  icon?: Icon;
  onPress: () => void;
}) {
  useUiLanguage();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
    >
      <View style={s.chip}>
        {I ? <I size={16} color="white" weight="bold" /> : null}
        <Text style={s.chipText}>{label}</Text>
      </View>
    </Pressable>
  );
}

/** Row of stat capsules, like the one under the home frame. */
export function StatStrip({
  items,
}: {
  items: { icon: Icon; label: string; value: string | number }[];
}) {
  useUiLanguage();
  return (
    <View style={s.stats}>
      {items.map(({ icon: I, label, value }) => (
        <View key={label} style={s.stat}>
          <I size={15} color="#515357" />
          <Text style={s.statText} numberOfLines={1}>
            {value} {label}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** Big number tile used on stats screens. */
export function Metric({
  value,
  label,
  style,
}: {
  value: string | number;
  label: string;
  style?: StyleProp<ViewStyle>;
}) {
  useUiLanguage();
  return (
    <View style={[s.metric, style]}>
      <Text style={s.metricValue}>{value}</Text>
      <Text style={s.metricLabel}>{label}</Text>
    </View>
  );
}

export function EmptyNote({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  useUiLanguage();
  return (
    <View style={s.empty}>
      <BreathingDots color={frame.ink} size={38} style={{ marginBottom: 6 }} />
      <Text style={s.emptyTitle}>{title}</Text>
      {body ? <Text style={s.emptyBody}>{body}</Text> : null}
      {action ? <View style={{ marginTop: 8 }}>{action}</View> : null}
    </View>
  );
}

export const frameText = StyleSheet.create({
  display: {
    fontSize: 22,
    letterSpacing: -0.65,
    fontWeight: "600",
    color: frame.ink,
  },
  body: { fontSize: 15, lineHeight: 21, color: frame.inkSoft },
  muted: { fontSize: 14, color: frame.muted },
  onCanvas: { fontSize: 15, color: frame.onCanvasMuted },
});

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  header: {
    marginHorizontal: 14,
    marginBottom: 14,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  title: {
    flex: 1,
    fontSize: 23,
    fontWeight: "500",
    letterSpacing: -0.6,
    color: frame.onCanvas,
  },
  titleWithBack: { fontSize: 20 },
  headerRight: { flexDirection: "row", gap: 8, alignItems: "center" },
  iconButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: frame.canvasButton,
    borderWidth: 1,
    borderColor: frame.lineOnCanvas,
    alignItems: "center",
    justifyContent: "center",
  },
  iconButtonPaper: {
    backgroundColor: frame.inset,
    borderColor: frame.line,
  },
  paper: {
    backgroundColor: frame.paper,
    marginHorizontal: 6,
    marginBottom: 5,
    borderRadius: frame.radiusPaper,
    padding: 18,
  },
  paperHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  paperTitle: {
    fontSize: 22,
    fontWeight: "600",
    color: frame.ink,
    letterSpacing: -0.6,
  },
  caption: {
    fontSize: 13,
    fontWeight: "600",
    color: frame.muted,
    marginBottom: 8,
    marginLeft: 4,
  },
  inset: {
    backgroundColor: frame.paperRaised,
    borderRadius: frame.radiusInner,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: frame.line,
  },
  row: {
    minHeight: 54,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
  },
  rowLine: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(0,0,0,0.12)",
  },
  rowIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: frame.insetSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: { fontSize: 15, fontWeight: "600", color: frame.ink },
  rowDetail: { fontSize: 13, color: frame.muted, marginTop: 2 },
  pill: {
    minHeight: 50,
    borderRadius: frame.radiusPill,
    backgroundColor: "#191A1C",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 20,
  },
  pillLight: {
    backgroundColor: frame.paperRaised,
    borderWidth: 1,
    borderColor: frame.line,
  },
  pillSuccess: { backgroundColor: frame.successSoft },
  pillDanger: { backgroundColor: frame.dangerSoft },
  pillText: { fontSize: 15, fontWeight: "700" },
  chip: {
    height: 44,
    paddingHorizontal: 16,
    borderRadius: 22,
    backgroundColor: "#292B2F",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  chipText: { color: "white", fontSize: 15, fontWeight: "600" },
  stats: {
    minHeight: 44,
    borderRadius: 23,
    backgroundColor: frame.inset,
    flexDirection: "row",
    alignItems: "center",
  },
  stat: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingHorizontal: 4,
  },
  statText: {
    fontSize: 11,
    color: "#45474A",
    fontWeight: "500",
    flexShrink: 1,
  },
  metric: {
    flex: 1,
    backgroundColor: frame.paperRaised,
    borderRadius: frame.radiusInner,
    borderWidth: 1,
    borderColor: frame.line,
    padding: 14,
    gap: 2,
  },
  metricValue: {
    fontSize: 28,
    fontWeight: "600",
    letterSpacing: -0.8,
    color: frame.ink,
    fontVariant: ["tabular-nums"],
  },
  metricLabel: { fontSize: 13, color: frame.muted },
  empty: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.08)",
    borderStyle: "dashed",
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: "center",
    gap: 4,
    backgroundColor: "#EDEDEB",
  },
  emptyTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: frame.ink,
    textAlign: "center",
  },
  emptyBody: { fontSize: 14, color: frame.muted, textAlign: "center" },
});
