import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Purpose previews for the optional permission steps on the sky stage:
//  - NearbyPreview: an illustrated map tile where a pin drops into a ~10 km
//    ring, showing that only a rounded area (never the exact point) is used.
//  - NotificationPreview: the actual banners the permission enables (a task
//    reminder and, when offered, a message alert).
// Art is hidden from screen readers; each preview exposes one summary label.
// Motion is transform/opacity only and honours Reduce Motion.
import { useIsFocused } from "@react-navigation/native";
import { Bell, ChatCircleDots, MapPin } from "phosphor-react-native";
import { useEffect } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import Svg, { Circle, Path, Rect } from "react-native-svg";
import { APP_NAME } from "@/src/brand";
import { frame } from "@/src/ui/frame";
import { enterAt } from "@/src/ui/motion";
import { Enter } from "./Enter";
import { sky } from "./SkyStage";

/* ─────────── nearby ─────────── */

function MapArt() {
  useUiLanguage();
  return (
    <Svg width="100%" height="100%" viewBox="0 0 320 170" preserveAspectRatio="xMidYMid slice">
      <Rect x="0" y="0" width="320" height="170" fill="#EEF5E6" />
      <Path d="M210 0 C 200 40, 236 64, 226 100 S 252 150, 320 158 L320 0 Z" fill="#CFE6FA" />
      <Rect x="34" y="104" width="46" height="34" rx="10" fill="#D5EBC9" />
      <Rect x="128" y="18" width="38" height="28" rx="9" fill="#D5EBC9" />
      <Path d="M0 62 L210 50" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" />
      <Path d="M0 122 L226 112" stroke="#FFFFFF" strokeWidth="5" strokeLinecap="round" />
      <Path d="M96 0 L110 170" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
      <Path d="M176 0 C 170 60, 186 110, 172 170" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" fill="none" />
      <Path d="M20 0 L44 170" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
    </Svg>
  );
}

/** Coarse-area ring; breathes while a location request is running. */
function AreaRing({ locating }: { locating: boolean }) {
  useUiLanguage();
  const reduce = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!locating || reduce) {
      cancelAnimation(pulse);
      pulse.value = withTiming(0, { duration: 200 });
      return;
    }
    pulse.value = withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.sin) }), -1, true);
    return () => cancelAnimation(pulse);
  }, [locating, reduce, pulse]);
  const breathing = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.08 }],
    opacity: 1 - pulse.value * 0.25,
  }));
  return (
    <Animated.View style={[s.ring, breathing]}>
      <Svg width={124} height={124} viewBox="0 0 124 124">
        <Circle cx="62" cy="62" r="58" fill={frame.accent} fillOpacity={0.28} />
        <Circle
          cx="62"
          cy="62"
          r="58"
          fill="none"
          stroke={sky.ink}
          strokeOpacity={0.45}
          strokeWidth={2}
          strokeDasharray="6 6"
        />
      </Svg>
    </Animated.View>
  );
}

/** Map tile + "Seçili bölge" row. `area` is the selected label (or null). */
export function NearbyPreview({ area, locating }: { area: string | null; locating: boolean }) {
  useUiLanguage();
  const focused = useIsFocused();
  return (
    <Animated.View entering={enterAt(0, 100)} style={s.mapCard}>
      <View
        style={s.map}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
      >
        <MapArt />
        <View style={s.center}>
          <AreaRing locating={locating} />
          {/* Re-keyed so the pin drops again whenever the area changes. */}
          <Enter key={area ?? "none"} active={focused} delay={180} from={{ y: -34, scale: 0.7 }} style={s.pin}>
            <View style={s.pinHead}>
              <MapPin size={22} color={frame.accent} weight="fill" />
            </View>
            <View style={s.pinShadow} />
          </Enter>
        </View>
        <View style={s.kmTag}>
          <Text style={s.kmText}>≈ 10 km</Text>
        </View>
      </View>
      {area ? (
        <View style={s.areaRow} accessible accessibilityLabel={uiText("Seçili bölge: {{v1}}", [area])}>
          <View style={s.areaIcon}>
            <MapPin size={16} color={sky.ink} weight="fill" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.areaCaption}>{uiText("Seçili bölge")}</Text>
            <Text style={s.areaLabel} numberOfLines={1}>
              {area}
            </Text>
          </View>
        </View>
      ) : null}
    </Animated.View>
  );
}

/* ─────────── notifications ─────────── */

// eslint-disable-next-line @typescript-eslint/no-require-imports
const MARK = require("../../assets/crushdot-mark.png");

function Banner({
  title,
  body,
  icon,
  delay,
  active,
}: {
  title: string;
  body: string;
  icon?: "message";
  delay: number;
  active: boolean;
}) {
  useUiLanguage();
  return (
    <Enter active={active} delay={delay} from={{ y: -26, scale: 0.94 }} style={s.banner}>
      <View style={s.bannerIcon}>
        <Image source={MARK} style={s.mark} />
        {icon === "message" ? (
          <View style={s.bannerBadge}>
            <ChatCircleDots size={11} color={frame.accentInk} weight="fill" />
          </View>
        ) : null}
      </View>
      <View style={{ flex: 1 }}>
        <View style={s.bannerTop}>
          <Text style={s.bannerApp}>{APP_NAME}</Text>
          <Text style={s.bannerTime}>{uiText("şimdi")}</Text>
        </View>
        <Text style={s.bannerTitle} numberOfLines={1}>
          {title}
        </Text>
        <Text style={s.bannerBody} numberOfLines={1}>
          {body}
        </Text>
      </View>
    </Enter>
  );
}

function RingingBell({ active }: { active: boolean }) {
  useUiLanguage();
  const reduce = useReducedMotion();
  const r = useSharedValue(0);
  useEffect(() => {
    if (!active || reduce) {
      cancelAnimation(r);
      r.value = 0;
      return;
    }
    const swing = (deg: number) => withTiming(deg, { duration: 110, easing: Easing.inOut(Easing.quad) });
    r.value = withDelay(
      700,
      withRepeat(
        withSequence(swing(14), swing(-12), swing(8), swing(-5), swing(0), withTiming(0, { duration: 2400 })),
        -1,
      ),
    );
    return () => cancelAnimation(r);
  }, [active, reduce, r]);
  const ring = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return (
    <Enter active={active} from={{ scale: 0.6 }} style={s.bell}>
      <Animated.View style={ring}>
        <Bell size={30} color={sky.ink} weight="duotone" />
      </Animated.View>
    </Enter>
  );
}

const TASK = { get title() { return uiText("Görev zamanı"); }, get body() { return uiText("Akşam yürüyüşü · 18:30"); } };
const MESSAGE = { get title() { return uiText("Yeni mesaj"); }, get body() { return uiText("Deniz: Moda’da kahveye var mısın?"); } };

/** The banners this permission turns on. `messages` adds the message alert. */
export function NotificationPreview({ messages }: { messages: boolean }) {
  useUiLanguage();
  const focused = useIsFocused();
  const label = uiText("Örnek bildirim: {{v1}}, {{v2}}{{v3}}", [TASK.title, TASK.body, messages ? `. ${MESSAGE.title}, ${MESSAGE.body}` : ""]);
  return (
    <View style={s.notify} accessible accessibilityLabel={label}>
      <View
        style={s.notifyArt}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
      >
        <RingingBell active={focused} />
        <Banner active={focused} delay={260} {...TASK} />
        {messages ? <Banner active={focused} delay={420} icon="message" {...MESSAGE} /> : null}
      </View>
    </View>
  );
}

const lift = {
  shadowColor: sky.shadow,
  shadowOffset: { width: 0, height: 8 },
  shadowRadius: 18,
  shadowOpacity: 0.14,
  elevation: 3,
} as const;

const s = StyleSheet.create({
  mapCard: {
    marginHorizontal: 14,
    marginBottom: 10,
    borderRadius: 30,
    padding: 8,
    backgroundColor: sky.surface,
    borderWidth: 1,
    borderColor: sky.surfaceLine,
    ...lift,
  },
  map: { height: 168, borderRadius: 23, overflow: "hidden" },
  center: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center" },
  ring: { position: "absolute" },
  pin: { alignItems: "center", marginTop: -18 },
  pinHead: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: sky.ink,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "#FFFFFF",
  },
  pinShadow: { width: 14, height: 5, borderRadius: 3, marginTop: 4, backgroundColor: "rgba(21,23,26,0.22)" },
  kmTag: {
    position: "absolute",
    right: 10,
    bottom: 10,
    height: 26,
    paddingHorizontal: 10,
    borderRadius: 13,
    backgroundColor: "rgba(255,255,255,0.94)",
    justifyContent: "center",
  },
  kmText: { fontSize: 12, fontWeight: "700", color: sky.ink },
  areaRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 10, paddingTop: 10, paddingBottom: 6 },
  areaIcon: { width: 32, height: 32, borderRadius: 16, backgroundColor: sky.tint, alignItems: "center", justifyContent: "center" },
  areaCaption: { fontSize: 12, fontWeight: "600", color: sky.muted },
  areaLabel: { fontSize: 18, fontWeight: "700", letterSpacing: -0.4, color: sky.ink },
  notify: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 2 },
  notifyArt: { alignItems: "center", gap: 8 },
  bell: {
    width: 64,
    height: 64,
    borderRadius: 32,
    marginBottom: 4,
    backgroundColor: "rgba(255,255,255,0.88)",
    borderWidth: 1,
    borderColor: sky.surfaceLine,
    alignItems: "center",
    justifyContent: "center",
    ...lift,
  },
  banner: {
    alignSelf: "stretch",
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    padding: 12,
    borderRadius: 22,
    backgroundColor: sky.surface,
    borderWidth: 1,
    borderColor: sky.surfaceLine,
    ...lift,
  },
  bannerIcon: { width: 38, height: 38 },
  mark: { width: 38, height: 38, borderRadius: 10 },
  bannerBadge: {
    position: "absolute",
    right: -4,
    bottom: -4,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: frame.accent,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  bannerTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  bannerApp: { fontSize: 12, fontWeight: "600", color: sky.muted, letterSpacing: 0.2 },
  bannerTime: { fontSize: 12, color: sky.muted },
  bannerTitle: { fontSize: 15, fontWeight: "700", color: sky.ink, marginTop: 1 },
  bannerBody: { fontSize: 14, color: sky.body, marginTop: 1 },
});
