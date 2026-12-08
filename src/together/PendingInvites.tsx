import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// "Davetler" on Görevler: the first pending invitation in full, the rest behind
// an expand toggle. Renders nothing when there is nothing pending, except the
// preview's replay row once every sample invite has been handled.
//
// The extra invites live in one clipped accordion: their column is laid out
// absolutely (so it always has its natural height, measured via onLayout) and
// the clip's height is `measured × progress`. One timing value drives both the
// height and the caret, so open/close are symmetric and a mid-flight reversal
// just retargets from wherever it is. No springs, no exit ghosts.
import { ArrowCounterClockwise, CaretDown } from "phosphor-react-native";
import { useEffect, useState } from "react";
import { Platform, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { frame } from "@/src/ui/frame";
import { enterAt, haptic, PressScale } from "@/src/ui/motion";
import { TaskInviteCard } from "./TaskInviteCard";
import type { TaskInvite } from "./taskInvites";

type Props = {
  invites: TaskInvite[];
  preview: boolean;
  canReplay: boolean;
  onAccept: (id: string) => void;
  onDecline: (id: string) => void;
  onReplay: () => void;
  /** Lets list rows follow the changing header height directly. */
  onDisclosurePress?: () => void;
};

const GAP = 10;
const OPEN_MS = 135;
const CLOSE_MS = 100;
const EASE = Easing.out(Easing.quad);

function PreviewBadge() {
  useUiLanguage();
  return (
    <View style={s.badge} accessible accessibilityLabel={uiText("Önizleme: örnek davetler, kimseye gönderilmez")}>
      <Text style={s.badgeText}>{uiText("Önizleme")}</Text>
    </View>
  );
}

export function PendingInvites({ invites, preview, canReplay, onAccept, onDecline, onReplay, onDisclosurePress }: Props) {
  useUiLanguage();
  const [expanded, setExpanded] = useState(false);
  const reduced = useReducedMotion();
  const progress = useSharedValue(0);
  const contentH = useSharedValue(0);
  const rest = invites.length - 1;

  useEffect(() => {
    if (rest <= 0) setExpanded(false);
  }, [rest]);

  useEffect(() => {
    const target = expanded ? 1 : 0;
    if (reduced) {
      progress.value = target;
      return;
    }
    // Constant speed: a reversal mid-flight takes only the remaining share of
    // the duration, so it turns around smoothly instead of restarting.
    const remaining = Math.abs(target - progress.value);
    progress.value = withTiming(target, {
      duration: Math.max(1, Math.round((expanded ? OPEN_MS : CLOSE_MS) * remaining)),
      easing: EASE,
      reduceMotion: ReduceMotion.System,
    });
  }, [expanded, reduced, progress]);

  const onMeasure = (e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    if (h === contentH.value) return;
    // Content changing while open (an invite answered, text reflow) eases to the
    // new height; while closed or on first measure it just records it.
    if (contentH.value > 0 && progress.value > 0 && !reduced) {
      contentH.value = withTiming(h, { duration: OPEN_MS, easing: EASE, reduceMotion: ReduceMotion.System });
    } else {
      contentH.value = h;
    }
  };

  const clipStyle = useAnimatedStyle(() => ({ height: contentH.value * progress.value }));
  const caretStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${progress.value * 180}deg` }] }));

  if (!invites.length) {
    if (!preview || !canReplay) return null;
    return (
      <Animated.View entering={enterAt(0)} style={s.replayRow}>
        <PreviewBadge />
        <Text style={s.replayText} numberOfLines={1}>{uiText("Tüm davetler yanıtlandı")}</Text>
        <PressScale accessibilityLabel={uiText("Önizleme davetlerini yeniden göster")} onPress={onReplay} style={s.replayButton}>
          <ArrowCounterClockwise size={14} weight="bold" color={frame.accent} />
          <Text style={s.replayButtonText}>{uiText("Yeniden oynat")}</Text>
        </PressScale>
      </Animated.View>
    );
  }

  const [first, ...extras] = invites;
  const hidden = !expanded;

  return (
    <View style={s.wrap}>
      <View style={s.head}>
        <Text accessibilityRole="header" style={s.title}>{uiText("Gelen davetler") + " "}<Text style={s.count}>· {invites.length}</Text>
        </Text>
        {preview ? <PreviewBadge /> : null}
      </View>

      <Animated.View key={first.id} entering={enterAt(0)} style={s.first}>
        <TaskInviteCard
          invite={first}
          onAccept={() => onAccept(first.id)}
          onDecline={() => onDecline(first.id)}
        />
      </Animated.View>

      {rest > 0 ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={expanded ? uiText("Diğer davetleri gizle") : uiText("{{v1}} davet daha göster", [rest])}
            accessibilityState={{ expanded }}
            aria-expanded={expanded}
            onPress={() => {
              haptic("select");
              onDisclosurePress?.();
              setExpanded(v => !v);
            }}
            style={s.more}
          >
            <Text style={s.moreText}>{expanded ? uiText("Daha az göster") : uiText("{{v1}} davet daha", [rest])}</Text>
            <Animated.View style={caretStyle}>
              <CaretDown size={14} weight="bold" color={frame.onCanvasMuted} />
            </Animated.View>
          </Pressable>
          <Animated.View
            style={[s.clip, clipStyle]}
            pointerEvents={hidden ? "none" : "auto"}
            accessibilityElementsHidden={hidden}
            importantForAccessibility={hidden ? "no-hide-descendants" : "auto"}
            aria-hidden={hidden}
          >
            <View style={s.extras} onLayout={onMeasure}>
              {extras.map(invite => (
                <TaskInviteCard
                  key={invite.id}
                  invite={invite}
                  onAccept={() => onAccept(invite.id)}
                  onDecline={() => onDecline(invite.id)}
                />
              ))}
            </View>
          </Animated.View>

        </>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  // No flex gap: the closed accordion must contribute exactly 0px.
  wrap: {
    marginHorizontal: 8, marginTop: 18,
    // Web: keep the browser's scroll anchoring from nudging the page as the clip resizes.
    ...(Platform.OS === "web" ? ({ overflowAnchor: "none" } as object) : null),
  },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 6 },
  first: { marginTop: GAP },
  clip: { overflow: "hidden" },
  // Absolute so its height is always the natural content height, independent of the clip.
  extras: { position: "absolute", top: 0, left: 0, right: 0, paddingTop: GAP, gap: GAP },
  title: { color: frame.onCanvas, fontSize: 18, fontWeight: "700", letterSpacing: -0.4 },
  count: { color: frame.onCanvasMuted, fontWeight: "600" },
  badge: {
    height: 24, paddingHorizontal: 10, borderRadius: frame.radiusPill, justifyContent: "center",
    backgroundColor: "rgba(198,243,107,0.14)", borderWidth: 1, borderColor: "rgba(198,243,107,0.4)",
  },
  badgeText: { color: frame.accent, fontSize: 11.5, fontWeight: "700", letterSpacing: 0.3 },
  more: {
    marginTop: GAP,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: 44,
    borderRadius: frame.radiusPill, backgroundColor: frame.canvasRaised,
    borderWidth: 1, borderColor: frame.lineOnCanvas,
  },
  moreText: { color: frame.onCanvas, fontSize: 14, fontWeight: "600" },
  replayRow: {
    marginHorizontal: 8, marginTop: 14, minHeight: 52, paddingLeft: 12, paddingRight: 6,
    flexDirection: "row", alignItems: "center", gap: 10,
    borderRadius: frame.radiusPill, backgroundColor: frame.canvasRaised,
    borderWidth: 1, borderColor: frame.lineOnCanvas,
  },
  replayText: { flex: 1, color: frame.onCanvasMuted, fontSize: 13.5, fontWeight: "500" },
  replayButton: {
    flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14,
    borderRadius: frame.radiusPill, backgroundColor: frame.canvasButton,
  },
  replayButtonText: { color: frame.onCanvas, fontSize: 13.5, fontWeight: "700" },
});
