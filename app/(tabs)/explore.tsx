import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { router, useLocalSearchParams } from "expo-router";
import { useIsFocused } from "@react-navigation/native";
import { StatusBar } from "expo-status-bar";
import { ArrowLeft, Plus } from "phosphor-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAccount } from "@/src/social/account";
import { ExploreLobby } from "@/src/explore/ExploreLobby";
import { ExploreDeck } from "@/src/explore/ExploreDeck";
import { DatingAgeGate } from "@/src/discovery/DatingAgeGate";
import { AvatarButton, GlassButton } from "@/src/components/HeaderButtons";
import { SegmentedControl } from "@/src/components/SegmentedControl";
import { FrameMap } from "@/src/discovery/FrameMap";
import { EventMapControls } from "@/src/discovery/EventMapControls";
import { useEventPreview } from "@/src/discovery/useEventPreview";
import { LiveEventControls } from "@/src/discovery/LiveEventControls";
import { liveEventsEnabled, useLiveEvents } from "@/src/discovery/liveEvents";
import { MapControls } from "@/src/discovery/MapControls";
import { PotentialCrushes } from "@/src/explore/PotentialCrushes";
import { frame } from "@/src/ui/frame";


const VIEWS = [
  { key: "crushes", label: "Crush" },
  { key: "events", get label() { return uiText("Etkinlikler"); } },
  { key: "feed", get label() { return uiText("Mola"); } },
];

export default function ExploreScreen() {
  useUiLanguage();
  const owner = useAccount(s => s.userId);
  return <DatingAgeGate title={uiText("Keşfet")}><ExploreViews key={owner ?? "local"} /></DatingAgeGate>;
}

function ExploreViews() {
  useUiLanguage();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const { view, focus, panel } = useLocalSearchParams<{ view?: string; focus?: string; panel?: string }>();
  const section = view === "feed" || view === "map" || view === "crushes" ? view : "events";
  const onEvents = section === "events";
  const onMap = onEvents || section === "map";
  const onFeed = section === "feed";
  const inQuestions = onFeed && panel === "questions";
  const [questionVisit, setQuestionVisit] = useState(0);
  const [visitedMap, setVisitedMap] = useState(onMap);
  const selectMarker = useCallback((id?: string) => router.setParams({ focus: id ?? "" }), []);
  // Samples and live events are mutually exclusive, decided once per build by
  // EXPO_PUBLIC_LIVE_EVENTS. Only one of these two hooks is ever active.
  const events = useEventPreview(!liveEventsEnabled && focused && onEvents);
  const live = useLiveEvents(liveEventsEnabled && focused && onEvents);
  const [cardId, setCardId] = useState<string>();
  const openIds = liveEventsEnabled ? live.events.filter(e => !e.started).map(e => e.selection) : events.events.map(e => e.id);
  const highlighted = cardId && openIds.includes(cardId) ? cardId : openIds[0];
  const mapSelection = focus || (onEvents ? highlighted : undefined);
  const host = onEvents && liveEventsEnabled ? live.events.find(e => e.selection === mapSelection) : undefined;
  const eventMap = useMemo(() => host ? { ...live.map, areas: live.map.areas.map(a =>
    a.eventIds.includes(host.selection) ? { ...a, image: host.host.image, label: host.host.name } : a)
  } : live.map, [host, live.map]);
  function pickMarker(id: string) {
    if (onEvents) {
      const area = liveEventsEnabled ? live.areas.find(a => a.id === id) : undefined;
      const card = area ? (area.eventIds.includes(highlighted ?? "") ? highlighted : area.eventIds.find(key => openIds.includes(key))) : id;
      if (card && openIds.includes(card)) {
        setCardId(card);
        if (focus) selectMarker();
        return;
      }
    }
    selectMarker(id);
  }
  const { settled: liveSettled, has: liveHas } = live;
  useEffect(() => {
    if (onMap) setVisitedMap(true);
  }, [onMap]);
  useEffect(() => {
    if (liveEventsEnabled) return;
    if (onEvents && focus && !events.events.some(event => event.id === focus)) selectMarker();
  }, [events.events, focus, onEvents, selectMarker]);
  useEffect(() => {
    // Drop a stale or sample focus only once this area's list has answered.
    if (!liveEventsEnabled || !onEvents || !focus || !liveSettled) return;
    if (!liveHas(focus)) selectMarker();
  }, [focus, liveHas, liveSettled, onEvents, selectMarker]);

  const showFrame = useCallback((id: string) => {
    router.setParams({ view: "map", focus: id });
  }, []);

  return (
    <View style={s.screen}>
      <StatusBar style="light" />
      <View style={[s.chrome, { paddingTop: insets.top + 8 }]}>
        <View style={s.topBar}>
          {inQuestions ? <GlassButton icon={ArrowLeft} label={uiText("Mola’ya dön")} onPress={() => router.setParams({ panel: "" })}/> : <AvatarButton />}
          <Text style={s.title} accessibilityRole="header">{uiText("Keşfet")}</Text>
          {(onEvents || inQuestions) && <GlassButton icon={Plus} tone="accent" label={uiText("Keşfet’te paylaş")}
            onPress={() => router.push({ pathname: "/story/new", params: { kind: "explore" } })} />}
        </View>
        <SegmentedControl segments={VIEWS} activeKey={section}
          onSelect={next => { if (next !== section || inQuestions) router.setParams({ view: next, panel: "", focus: "", crushList: "" }); }} />
      </View>
      <View style={s.body}>
        <View style={[s.pane, !onFeed && s.hidden]} accessibilityElementsHidden={!onFeed}
          importantForAccessibility={onFeed ? "auto" : "no-hide-descendants"}>
          {onFeed && (inQuestions ? <ExploreDeck key={questionVisit} showFrame={showFrame} /> : <ExploreLobby onQuestions={() => router.setParams({ panel: "questions" })} />)}
        </View>
        {section === "crushes" && <PotentialCrushes openQuestions={() => {
          setQuestionVisit(v => v + 1);
          router.setParams({ view: "feed", panel: "questions", focus: "", crushList: "" });
        }} />}
        {(visitedMap || onMap) && (
          <View testID="dayframe-map-surface" style={[s.pane, s.map, !onMap && s.hidden]}
            accessibilityElementsHidden={!onMap} importantForAccessibility={onMap ? "auto" : "no-hide-descendants"}>
            <FrameMap active={focused && onMap}
              eventPreview={onEvents && !liveEventsEnabled ? events : undefined}
              liveEvents={onEvents && liveEventsEnabled ? eventMap : undefined}
              followSelection={!onEvents || liveEventsEnabled || !!focus}
              selectedId={mapSelection} onSelect={pickMarker} />
            {focused && onMap && (onEvents
              ? liveEventsEnabled
                ? <LiveEventControls highlighted={highlighted} onHighlight={setCardId} live={live} selected={focus} onSelect={selectMarker} />
                : <EventMapControls highlighted={highlighted} onHighlight={setCardId} selected={focus} events={events.events}
                    hasMore={events.hasMore} onSelect={selectMarker} />
              : <MapControls selected={focus} setSelected={selectMarker} />)}
          </View>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: frame.canvas },
  topBar: { flexDirection: "row", alignItems: "center", gap: 12 },
  chrome: { width: "100%", maxWidth: 640, alignSelf: "center", paddingHorizontal: 14, paddingBottom: 12, gap: 12 },
  body: { flex: 1 },
  pane: { ...StyleSheet.absoluteFillObject },
  map: { overflow: "hidden", borderTopLeftRadius: 26, borderTopRightRadius: 26, backgroundColor: frame.canvasRaised },
  hidden: { display: "none" },
  title: { flex: 1, color: frame.onCanvas, fontSize: 23, fontWeight: "500", letterSpacing: -0.6 },
});
