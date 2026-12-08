// Photo-forward Keşfet card with a full-bleed photo or pixel frame.
import { useTranslation } from "react-i18next";
import { LinearGradient } from "expo-linear-gradient";
import { ChatCircle, Heart, MapPin, MapTrifold } from "phosphor-react-native";
import { memo, useEffect, type ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import type { SharedFrame } from "@/src/discovery/frames";
import { frame as ui } from "@/src/ui/frame";
import { haptic, PressScale, springs } from "@/src/ui/motion";
import { formatDistance } from "./feed";
import { GlassButton } from "./GlassButton";
import { samplePeople } from "./people";
import { useLikeStore } from "./useLikeStore";

type Props = {
  frame: SharedFrame;
  distanceKm: number;
  width: number;
  /** Omitted when there is no question card to answer in the current list. */
  onReply?: () => void;
  onShowOnMap: () => void;
};

/**
 * The card image. Motion frames get a slow, seamless push-in and drift loop
 * (a client-side preview of the Pro motion loop; Reduce Motion turns it off).
 */
function FrameImage({
  uri,
  motion,
  accessibilityLabel,
}: {
  uri: string;
  motion: boolean;
  accessibilityLabel: string;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    if (!motion) {
      t.value = 0;
      return;
    }
    t.value = withRepeat(
      withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
  }, [motion, t]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { scale: 1 + t.value * 0.07 },
      { translateX: (t.value - 0.5) * 10 },
      { translateY: -t.value * 6 },
    ],
  }));
  return (
    <Animated.Image
      source={{ uri }}
      style={[StyleSheet.absoluteFill, style]}
      resizeMode="cover"
      accessibilityIgnoresInvertColors
      accessibilityLabel={accessibilityLabel}
    />
  );
}

function FeedCardBase({ frame, distanceKm, width, onReply, onShowOnMap }: Props) {
  const { t, i18n } = useTranslation("crush");
  const person = frame.sample ? samplePeople[frame.id] : undefined;
  const liked = useLikeStore((s) => Boolean(s.liked[frame.id]));
  const toggle = useLikeStore((s) => s.toggle);
  const reduced = useReducedMotion();
  const pop = useSharedValue(1);
  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  const height = Math.round(Math.min(width * 1.3, 560));
  const name = frame.own ? t("you") : frame.name;

  const onLike = () => {
    const on = toggle(frame.id);
    if (on) {
      haptic("light");
      if (!reduced) {
        pop.value = withSequence(
          withSpring(1.28, springs.snappy),
          withSpring(1, springs.gentle),
        );
      }
    }
  };

  const chips = frame.own
    ? frame.motion
      ? [t("yourFrame"), t("animated")]
      : [t("yourFrame")]
    : (person?.interests ?? []).slice(0, 3).map(key => t(key));
  const visibleChips = frame.openToMeeting ? [t("openToMeeting"), ...chips] : chips;

  return (
    <View
      style={[s.card, { height }]}
      accessible={false}
    >
      <FrameImage
        uri={frame.image}
        motion={Boolean(frame.motion) && !reduced}
        accessibilityLabel={
          frame.own
            ? frame.format === "photo" ? t("yourPhoto") : t("yourPixel")
            : t("theirPixel", { name: frame.name })
        }
      />
      <LinearGradient
        pointerEvents="none"
        colors={["rgba(8,9,12,0)", "rgba(8,9,12,0.55)", "rgba(8,9,12,0.94)"]}
        locations={[0.3, 0.58, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View style={s.bottom}>
        <View style={s.info}>
          <Text style={s.name} numberOfLines={1} accessibilityRole="header">
            {name}
            {person ? <Text style={s.age}>{`  ${person.age}`}</Text> : null}
          </Text>
          <View style={s.location}>
            <MapPin size={15} weight="fill" color={ui.onCanvasMuted} />
            <Text style={s.locationText} numberOfLines={1}>
              {/* No distance claims: own posts carry no location and pilot
                  people are fictional, so "x km" from the user would be untrue. */}
              {frame.own
                ? (frame.area === "Konum eklenmedi" ? t("noLocation") : frame.area)
                : frame.sample
                  ? `${frame.area} · Kadıköy · ${t("sample")}`
                  : `${frame.area} · ${formatDistance(distanceKm, i18n.language)}`}
            </Text>
          </View>
          {visibleChips.length ? (
            <View style={s.chips}>
              {visibleChips.map((c) => (
                <View key={c} style={s.chip}>
                  <Text style={s.chipText}>{c}</Text>
                </View>
              ))}
            </View>
          ) : null}
          {frame.activity ? (
            <Text style={s.caption} numberOfLines={3}>
              {person ? t(person.id + "Caption", { defaultValue: frame.activity }) : frame.activity}
            </Text>
          ) : null}
        </View>

        <View style={s.actions}>
          <PressScale
            onPress={onShowOnMap}
            accessibilityLabel={t("nameOnMap", { name })}
            style={s.mapPill}
          >
            <MapTrifold size={18} color="white" />
            <Text style={s.mapPillText}>{t("onMap")}</Text>
          </PressScale>
          <View style={s.round}>
            {onReply && !frame.own ? (
              <GlassButton
                icon={ChatCircle}
                label={t("dailyQuestion")}
                onPress={onReply}
              />
            ) : null}
            {!frame.own ? (
              <GlassButton
                label={t(liked ? "unlike" : "like")}
                active={liked}
                accessibilityState={{ selected: liked }}
                onPress={onLike}
              >
                <Animated.View style={popStyle}>
                  <Heart
                    size={22}
                    weight={liked ? "fill" : "regular"}
                    color={liked ? ui.accentInk : "white"}
                  />
                </Animated.View>
              </GlassButton>
            ) : null}
          </View>
        </View>
      </View>
    </View>
  );
}

export const FeedCard = memo(FeedCardBase);

/** Two of these stand in for cards during the first 400 ms. */
export function FeedCardSkeleton({ width, children }: { width: number; children: ReactNode }) {
  return (
    <View style={[s.card, s.skeleton, { height: Math.round(Math.min(width * 1.3, 560)) }]}>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    borderRadius: ui.radiusPaper,
    overflow: "hidden",
    backgroundColor: ui.canvasRaised,
    justifyContent: "flex-end",
  },
  skeleton: { padding: 20, gap: 10 },
  bottom: { padding: 20, gap: 16 },
  info: { gap: 8 },
  name: {
    color: "white",
    fontSize: 32,
    fontWeight: "800",
    letterSpacing: -0.6,
  },
  age: { fontWeight: "300", color: "rgba(255,255,255,0.86)" },
  location: { flexDirection: "row", alignItems: "center", gap: 5 },
  locationText: { color: "#D5D6D9", fontSize: 15, fontWeight: "500" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2 },
  chip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: ui.radiusPill,
    backgroundColor: "rgba(20,22,26,0.62)",
    borderWidth: 1,
    borderColor: ui.glassLine,
  },
  chipText: { color: "white", fontSize: 13, fontWeight: "600" },
  caption: { color: "#ECECEE", fontSize: 16, lineHeight: 22 },
  actions: { flexDirection: "row", alignItems: "center", gap: 10 },
  mapPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 52,
    paddingHorizontal: 18,
    borderRadius: ui.radiusPill,
    backgroundColor: ui.glassButton,
    borderWidth: 1,
    borderColor: ui.glassLine,
  },
  mapPillText: { color: "white", fontSize: 15, fontWeight: "700" },
  round: { flex: 1, flexDirection: "row", justifyContent: "flex-end", gap: 10 },
});
