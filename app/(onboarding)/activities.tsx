import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { Redirect, router } from "expo-router";
import {
  Barbell,
  Check,
  Coffee,
  Compass,
  DiceFive,
  MusicNotes,
  Palette,
  PersonSimpleWalk,
  type Icon,
} from "phosphor-react-native";
import { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import Animated from "react-native-reanimated";
import { CanvasHeading, CanvasLink, OnboardingScreen, ProgressDots } from "@/src/components/OnboardingFrame";
import { DISCOVERY_ACTIVITIES, DISCOVERY_ACTIVITY_LIMIT, type DiscoveryActivity } from "@/src/discovery/activities";
import { afterSetup, setupDots, setupOwner, useDraftKey, useSameAccount, useSetupGate } from "@/src/onboarding/flow";
import { backendEnabled } from "@/src/services/supabase";
import { useAccount } from "@/src/social/account";
import { ownsProfile } from "@/src/social/appleAccount";
import { frame, PillButton } from "@/src/ui/frame";
import { enterAt, haptic } from "@/src/ui/motion";
import { useSessionStore } from "@state/useSessionStore";

export default function ActivitiesScreen() {
  useUiLanguage();
  const key = useDraftKey();
  // Shared first-run guard: also sends a minor (no activities step) to resume.
  const gate = useSetupGate("activities");
  if (gate === "wait") return null;
  if (gate) return <Redirect href={gate} />;
  return <ActivityChoices key={key} />;
}

/** Screen-only wording; ids stay the shared DISCOVERY_ACTIVITIES ids. */
const CHOICES: Record<DiscoveryActivity, { label: string; icon: Icon }> = {
  walk: { get label() { return uiText("Yürüyüşe çıkmak"); }, icon: PersonSimpleWalk },
  coffee: { get label() { return uiText("Kahve içmek"); }, icon: Coffee },
  concert: { get label() { return uiText("Konsere gitmek"); }, icon: MusicNotes },
  exhibition: { get label() { return uiText("Sergi gezmek"); }, icon: Palette },
  sport: { get label() { return uiText("Spor yapmak"); }, icon: Barbell },
  "board-games": { get label() { return uiText("Masa oyunu oynamak"); }, icon: DiceFive },
};

const VALID_IDS = new Set<string>(DISCOVERY_ACTIVITIES.map(a => a.id));

/** Saved choices for this owner: known ids only, no duplicates, within the limit. */
function storedActivities(): DiscoveryActivity[] {
  const saved: unknown = useSessionStore.getState().discoveryActivities[setupOwner()];
  if (!Array.isArray(saved)) return [];
  const clean = saved.filter((id, i): id is DiscoveryActivity =>
    typeof id === "string" && VALID_IDS.has(id) && saved.indexOf(id) === i);
  return clean.slice(0, DISCOVERY_ACTIVITY_LIMIT);
}

function ActivityChoices() {
  useUiLanguage();
  const sameAccount = useSameAccount();
  const [selected, setSelected] = useState<DiscoveryActivity[]>(storedActivities);
  const atLimit = selected.length >= DISCOVERY_ACTIVITY_LIMIT;
  // Large text: drop the icon bubble so the label keeps the full row width.
  const { fontScale } = useWindowDimensions();
  const showIcon = fontScale < 1.5;

  function toggle(id: DiscoveryActivity) {
    setSelected(current => {
      if (current.includes(id)) return current.filter(item => item !== id);
      if (current.length >= DISCOVERY_ACTIVITY_LIMIT) return current;
      return [...current, id];
    });
  }

  // One finish per mount: a double tap (or Atla right after the CTA) must not
  // write twice or stack two replaces.
  const finished = useRef(false);

  /** Saves the given choices (empty when skipped) and leaves for Explore. */
  function finish(activities: DiscoveryActivity[]) {
    if (finished.current) return;
    if (!sameAccount() || (backendEnabled && !ownsProfile(useAccount.getState().userId))) return;
    finished.current = true;
    useSessionStore.getState().completeOnboarding(setupOwner(), activities);
    router.replace(afterSetup("home"));
  }

  return (
    <OnboardingScreen
      scene="canvas"
      showPrints={false}
      top={<ProgressDots {...setupDots("activities")} />}
      footer={
        <>
          <PillButton
            tone="light"
            icon={Compass}
            label={uiText("Günlüğüme geç")}
            disabled={selected.length === 0}
            onPress={() => finish(selected)}
          />
          <CanvasLink
            label={uiText("Atla")}
            accessibilityLabel={uiText("Atla, ilgi alanı seçmeden günlüğüme geç")}
            onPress={() => finish([])}
          />
        </>
      }
    >
      <CanvasHeading title={uiText("Neler yapmayı seversin?")} body={uiText("En fazla üç ilgi alanı seçebilirsin.")} />
      <View style={s.list}>
        {DISCOVERY_ACTIVITIES.map(({ id }, i) => {
          const { label, icon: I } = CHOICES[id];
          const on = selected.includes(id);
          const blocked = atLimit && !on;
          return (
            <Animated.View key={id} entering={enterAt(i, 120)}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityLabel={label}
                accessibilityState={{ checked: on, disabled: blocked }}
                aria-checked={on}
                accessibilityHint={
                  on ? uiText("Seçimi kaldırır.") : blocked ? uiText("Üç seçim yaptın. Önce birini kaldır.") : undefined
                }
                disabled={blocked}
                onPress={() => {
                  haptic("select");
                  toggle(id);
                }}
              >
                {({ pressed }) => (
                  <View style={[s.row, on && s.rowOn, blocked && s.rowBlocked, pressed && s.rowPressed]}>
                    {showIcon ? (
                      <View style={[s.icon, on && s.iconOn]}>
                        <I size={22} color={blocked ? frame.muted : frame.ink} weight={on ? "fill" : "regular"} />
                      </View>
                    ) : null}
                    <Text style={[s.label, blocked && s.labelBlocked]}>{label}</Text>
                    <View style={[s.check, on && s.checkOn, blocked && s.checkBlocked]}>
                      {on ? <Check size={14} color={frame.accent} weight="bold" /> : null}
                    </View>
                  </View>
                )}
              </Pressable>
            </Animated.View>
          );
        })}
      </View>
    </OnboardingScreen>
  );
}

const s = StyleSheet.create({
  list: { gap: 10, paddingHorizontal: 14 },
  row: {
    minHeight: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: "transparent",
    backgroundColor: frame.paperRaised,
  },
  // Selected: lime surface + ink outline; ink text stays high-contrast on lime.
  rowOn: { backgroundColor: frame.accent, borderColor: frame.ink },
  // Unavailable 4th choice: dimmer paper, still readable (no opacity fade).
  rowBlocked: { backgroundColor: frame.insetSoft },
  rowPressed: { transform: [{ scale: 0.98 }] },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: frame.paper,
  },
  iconOn: { backgroundColor: "rgba(255,255,255,0.55)" },
  label: { flex: 1, fontSize: 16, lineHeight: 21, fontWeight: "700", color: frame.ink },
  labelBlocked: { color: frame.inkSoft },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    borderColor: frame.muted,
    alignItems: "center",
    justifyContent: "center",
  },
  checkOn: { backgroundColor: frame.ink, borderColor: frame.ink },
  checkBlocked: { borderColor: frame.faint },
});
