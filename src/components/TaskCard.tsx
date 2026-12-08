import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useEffect, type ReactNode } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Check, Clock } from "phosphor-react-native";
import { CATEGORY_ICON_MAP, DEFAULT_ICON_ENTRY } from "@/src/constants/todoIcons";
import { resolveTodoIcon } from "@/src/utils/resolveTodoIcon";
import type { TodoItemModel } from "@state/useTodoStore";
import { frame } from "@/src/ui/frame";

const RECURRENCE_LABEL: Record<string, string> = {
  get daily() { return uiText("Her gün"); },
  get weekly() { return uiText("Her hafta"); },
  get weekend() { return uiText("Hafta sonu"); },
  get weekdays() { return uiText("Hafta içi"); },
};

// Overshoots a touch so the check "lands"; Reduce Motion jumps straight to the end.
const checkSpring = { stiffness: 380, damping: 18, mass: 0.7, reduceMotion: ReduceMotion.System };
const uncheckTiming = { duration: 140, reduceMotion: ReduceMotion.System };

type TaskCardProps = {
  title: string;
  category: string;
  color?: string;
  manualIcon?: TodoItemModel["manualIcon"];
  isCompleted: boolean;
  dueTime?: string;
  recurrence?: string;
  /** A task shared with someone: two overlapping pixel faces and "<name> ile". */
  companion?: { name: string; avatarUri: string; selfAvatarUri: string };
  /** Overrides the default "opens details" hint. */
  pressHint?: string;
  leading?: ReactNode;
  progressLabel?: string;
  /** Commits immediately; the list owns any reordering. */
  onToggle?: () => void;
  onPress: () => void;
};

/**
 * One task as its own rounded paper box. The status change is committed by the
 * caller right away; this component only animates the check from the new prop,
 * so nothing is lost if the row moves, scrolls away or is tapped again quickly.
 */
export const TaskCard = ({
  title,
  category,
  color,
  manualIcon,
  isCompleted,
  dueTime,
  recurrence,
  companion,
  pressHint,
  leading,
  progressLabel,
  onToggle,
  onPress,
}: TaskCardProps) => {
  useUiLanguage();
  const categoryEntry = CATEGORY_ICON_MAP[category] ?? DEFAULT_ICON_ENTRY;
  const resolved = resolveTodoIcon(title, category, manualIcon);
  const iconBackground = color ?? `${resolved.color}1F`;
  const ResolvedIcon = resolved.Icon;
  const recurrenceLabel = recurrence ? RECURRENCE_LABEL[recurrence] : undefined;

  // Starts at the current state so mounting (or re-mounting after scrolling)
  // never replays the animation.
  const progress = useSharedValue(isCompleted ? 1 : 0);
  useEffect(() => {
    progress.value = isCompleted ? withSpring(1, checkSpring) : withTiming(0, uncheckTiming);
  }, [isCompleted, progress]);

  const fill = useAnimatedStyle(() => ({
    opacity: Math.min(1, progress.value * 1.6),
    transform: [{ scale: 0.55 + 0.45 * progress.value }],
  }));
  const tick = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.4 + 0.6 * progress.value }, { rotate: `${(1 - progress.value) * -18}deg` }],
  }));

  const withLabel = companion ? uiText("{{v1}} ile", [companion.name]) : undefined;
  const meta = [withLabel, dueTime, categoryEntry.label, recurrenceLabel].filter(Boolean).join(", ");

  return (
    <View style={[styles.card, isCompleted && styles.cardDone]}>
      <Pressable
        style={styles.main}
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${title}${isCompleted ? uiText(", tamamlandı") : ""}. ${meta}${progressLabel ? ". " + progressLabel : ""}`}
        accessibilityHint={pressHint ?? uiText("Görev ayrıntılarını açar")}
      >
        {({ pressed }) => (
          <View style={[styles.mainInner, pressed && { opacity: 0.6 }]}>
            {leading ?? <View style={[styles.iconArea, { backgroundColor: iconBackground }, isCompleted && styles.iconDone]}>
              <ResolvedIcon size={20} color={color ? frame.ink : resolved.color} weight="duotone" />
            </View>}
            <View style={styles.body}>
              <Text style={[styles.title, isCompleted && styles.titleDone]} numberOfLines={2}>
                {title}
              </Text>
              <View style={styles.metaRow}>
                {companion ? (
                  <>
                    <View style={[styles.faces, isCompleted && styles.iconDone]}>
                      <Image source={{ uri: companion.selfAvatarUri }} style={styles.face} />
                      <Image source={{ uri: companion.avatarUri }} style={[styles.face, styles.faceOverlap]} />
                    </View>
                    <Text style={styles.withText}>{withLabel}</Text>
                    <Text style={styles.dot}>·</Text>
                  </>
                ) : null}
                {dueTime ? (
                  <>
                    <Clock size={13} color={frame.muted} />
                    <Text style={styles.metaText}>{dueTime}</Text>
                    <Text style={styles.dot}>·</Text>
                  </>
                ) : null}
                <Text style={styles.metaText}>{categoryEntry.label}</Text>
                {recurrenceLabel ? (
                  <View style={styles.recurrenceBadge}>
                    <Text style={styles.recurrenceBadgeText}>{recurrenceLabel}</Text>
                  </View>
                ) : null}
              </View>
              {progressLabel && <Text style={styles.withText}>{progressLabel}</Text>}
            </View>
          </View>
        )}
      </Pressable>
      <Pressable
        onPress={onToggle}
        disabled={!onToggle}
        hitSlop={8}
        style={styles.checkArea}
        accessibilityRole="checkbox"
        accessibilityLabel={!onToggle ? title : isCompleted ? uiText("{{v1}} görevini geri al", [title]) : uiText("{{v1}} görevini tamamla", [title])}
        accessibilityState={{ checked: isCompleted, disabled: !onToggle }}
      >
        <View style={styles.checkSlot}>
          <View style={[styles.ring, isCompleted && styles.ringDone]} />
          <Animated.View pointerEvents="none" style={[styles.fill, fill]}>
            <Animated.View style={tick}>
              <Check size={17} weight="bold" color={frame.accent} />
            </Animated.View>
          </Animated.View>
        </View>
      </Pressable>
    </View>
  );
};

const CHECK = 30;

const styles = StyleSheet.create({
  card: {
    minHeight: 72,
    borderRadius: frame.radiusInner,
    backgroundColor: frame.paper,
    flexDirection: "row",
    alignItems: "center",
    paddingLeft: 14,
  },
  // insetSoft keeps muted meta text above 4.5:1 while reading as "settled".
  cardDone: { backgroundColor: frame.insetSoft },
  main: { flex: 1, alignSelf: "stretch" },
  mainInner: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 14 },
  iconArea: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  iconDone: { opacity: 0.55 },
  body: { flex: 1, gap: 4 },
  title: {
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: -0.2,
    color: frame.ink,
  },
  titleDone: {
    textDecorationLine: "line-through",
    color: frame.inkSoft,
    fontWeight: "500",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    flexWrap: "wrap",
  },
  metaText: { fontSize: 13, color: frame.muted },
  faces: { flexDirection: "row", marginRight: 1 },
  face: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: frame.paper,
    backgroundColor: frame.inset,
  },
  faceOverlap: { marginLeft: -7 },
  withText: { fontSize: 13, color: frame.ink, fontWeight: "600" },
  dot: { fontSize: 13, color: frame.faint },
  recurrenceBadge: {
    borderRadius: frame.radiusPill,
    backgroundColor: frame.insetSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginLeft: 2,
  },
  recurrenceBadgeText: { fontSize: 11, fontWeight: "600", color: frame.inkSoft },
  checkArea: {
    width: 60,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
  },
  checkSlot: { width: CHECK, height: CHECK, alignItems: "center", justifyContent: "center" },
  ring: {
    position: "absolute",
    width: CHECK,
    height: CHECK,
    borderRadius: CHECK / 2,
    borderWidth: 2,
    borderColor: frame.muted,
  },
  ringDone: { borderColor: frame.ink },
  fill: {
    width: CHECK,
    height: CHECK,
    borderRadius: CHECK / 2,
    backgroundColor: frame.ink,
    alignItems: "center",
    justifyContent: "center",
  },
});
