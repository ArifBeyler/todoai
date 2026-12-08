import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useCallback, useEffect, useRef } from "react";
import { Image, Platform, StyleSheet, View } from "react-native";
import { PixelMapCard } from "./PixelMapCard";
import { frame } from "@/src/ui/frame";
import MapView, { Marker, Polygon } from "react-native-maps";
import { groupByArea, useNearby } from "./nearby";
import { cellBounds, cellCenter, type AreaCell } from "./nearbyArea";
import { liveFocusPoint } from "./liveEvents";
import { useMapStories } from "./mapStories";
import {
  mapRegion,
  markerLabel,
  useDiscoverFrames,
  useMapCenter,
  type FrameMapProps,
} from "./frames";

export function FrameMap({
  active = true,
  compact = false,
  eventPreview,
  liveEvents,
  followSelection = true,
  selectedId,
  onSelect,
}: FrameMapProps) {
  useUiLanguage();
  const frames = useDiscoverFrames();
  const center = useMapCenter();
  const eventsOnly = !!eventPreview || !!liveEvents;
  const region = eventPreview?.initialRegion ?? liveEvents?.region ?? {
    latitude: center.latitude,
    longitude: center.longitude,
    latitudeDelta: compact ? 0.0028 : center.nearby ? 0.12 : mapRegion.latitudeDelta,
    longitudeDelta: compact ? 0.008 : center.nearby ? 0.12 : mapRegion.longitudeDelta,
  };
  const map = useRef<MapView>(null);
  const liveFocus = liveFocusPoint(liveEvents?.areas ?? [], selectedId);
  // 24 h map stories, drawn at fixed slots inside the owner's area.
  const { stories: allStories } = useMapStories(active && !eventsOnly && !compact);
  const stories = compact || eventsOnly ? [] : allStories;
  const target = liveEvents
    ? liveFocus
    : eventPreview
      ? eventPreview.events.find(item => item.id === selectedId)
      : (frames.find(item => item.id === selectedId) ?? stories.find(item => item.id === selectedId));
  const latitude = target?.latitude;
  const longitude = target?.longitude;
  const focusMarker = useCallback(() => {
    if (followSelection && active && latitude !== undefined && longitude !== undefined) map.current?.setCamera({
      center: { latitude, longitude },
    });
  }, [followSelection, active, latitude, longitude]);
  useEffect(focusMarker, [focusMarker]);
  // Real nearby people: one fixed marker per ~5 km area, never per person.
  const { snapshot } = useNearby(active && !eventsOnly);
  const areas = compact || eventsOnly ? [] : groupByArea(snapshot?.people ?? []);
  const mine = compact || eventsOnly ? null : (snapshot?.me ?? null);
  return (
    <MapView
      // Remount when the nearby area changes so the camera opens there.
      key={`${eventsOnly}:${region.latitude},${region.longitude}`}
      ref={map}
      onMapReady={focusMarker}
      style={StyleSheet.absoluteFill}
      initialRegion={region}
      onRegionChangeComplete={eventPreview?.onMove}
      mapType={Platform.OS === "ios" ? "mutedStandard" : "standard"}
      userInterfaceStyle="dark"
      showsUserLocation={false}
      showsMyLocationButton={false}
      showsCompass={false}
      showsPointsOfInterests={false}
      pitchEnabled={false}
      rotateEnabled={false}
      scrollEnabled={!compact}
      zoomEnabled={!compact}
      toolbarEnabled={false}
      mapPadding={
        compact ? undefined : eventsOnly
          ? { top: 12, right: 0, bottom: 222, left: 0 }
          : { top: 104, right: 0, bottom: 178, left: 0 }
      }
    >
      {eventPreview?.events.map((event) => (
        <Marker key={event.id} identifier={event.id} zIndex={selectedId === event.id ? 10 : 0} title={event.title}
          coordinate={{ latitude: event.latitude, longitude: event.longitude }}
          accessibilityLabel={uiText("{{v1}}, düzenleyen {{v2}}", [event.title, event.organizer.name])} onPress={() => onSelect?.(event.id)}
          anchor={{ x: 0.5, y: 0.5 }}>
          <PixelMapCard source={event.organizer.photo} label={event.organizer.name} selected={selectedId === event.id} />
        </Marker>
      ))}
      {liveEvents?.areas.map((a) => (
        <Polygon
          key={`${a.id}-shape`}
          coordinates={corners(a.cell)}
          strokeColor="rgba(198,243,107,0.85)"
          strokeWidth={2}
          fillColor="rgba(198,243,107,0.14)"
          tappable={false}
        />
      ))}
      {liveEvents?.areas.map((a, index) => {
        const label = uiText("Yaklaşık bölge, {{v1}}", [a.label]);
        return (
          <Marker key={a.id} identifier={a.id} zIndex={liveFocus?.id === a.id ? 10 : 0} title={label} accessibilityLabel={label}
            coordinate={cellCenter(a.cell)} onPress={() => onSelect?.(a.id)} anchor={{ x: 0.5, y: 0.5 }}>
            <PixelMapCard image={a.image} label={a.label} selected={liveFocus?.id === a.id}
              delay={160 + Math.min(index, 5) * 85} />
          </Marker>
        );
      })}
      {!eventsOnly && frames.map((f) => (
        <Marker
          key={f.id}
          identifier={f.id}
          title={markerLabel(f)}
          coordinate={{ latitude: f.latitude, longitude: f.longitude }}
          accessibilityLabel={markerLabel(f)}
          onPress={() => onSelect?.(f.id)}
          anchor={{ x: 0.5, y: 1 }}
        >
          <View
            style={[s.pin, compact && s.small, selectedId === f.id && s.active]}
          >
            <Image source={{ uri: f.image }} style={s.art} />
          </View>
        </Marker>
      ))}
      {mine ? (
        <Polygon
          coordinates={corners(mine)}
          strokeColor="rgba(255,255,255,0.55)"
          strokeWidth={1.5}
          lineDashPattern={[6, 5]}
          fillColor="rgba(255,255,255,0.04)"
          tappable={false}
        />
      ) : null}
      {areas.map((a) => (
        <Polygon
          key={`${a.id}-shape`}
          coordinates={corners(a.cell)}
          strokeColor="rgba(198,243,107,0.85)"
          strokeWidth={2}
          fillColor="rgba(198,243,107,0.14)"
          tappable={false}
        />
      ))}
      {areas.map((a, index) => {
        const label = uiText("Yaklaşık bölge, {{v1}} kişi", [a.people.length]);
        return (
          <Marker
            key={a.id}
            identifier={a.id}
            title={label}
            accessibilityLabel={label}
            coordinate={cellCenter(a.cell)}
            onPress={() => onSelect?.(a.id)}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <PixelMapCard image={a.people[0].image} count={a.people.length}
              selected={selectedId === a.id} delay={160 + Math.min(index, 5) * 85} />
          </Marker>
        );
      })}
      {stories.map((st, index) => {
        const label = st.own
          ? uiText("Senin haritadaki hikâyen: {{v1}}", [st.caption])
          : uiText("{{v1}} adlı kişinin hikâyesi: {{v2}}", [st.name, st.caption]);
        return (
          <Marker
            key={st.id}
            identifier={st.id}
            title={label}
            accessibilityLabel={label}
            coordinate={{ latitude: st.latitude, longitude: st.longitude }}
            onPress={() => onSelect?.(st.id)}
            anchor={{ x: 0.5, y: 0.5 }}
          >
            <PixelMapCard image={st.image} label={st.name} selected={selectedId === st.id}
              delay={200 + Math.min(index, 5) * 85} />
          </Marker>
        );
      })}
    </MapView>
  );
}

function corners(c: AreaCell) {
  const b = cellBounds(c);
  return [
    { latitude: b.south, longitude: b.west },
    { latitude: b.north, longitude: b.west },
    { latitude: b.north, longitude: b.east },
    { latitude: b.south, longitude: b.east },
  ];
}
const s = StyleSheet.create({
  pin: {
    width: 48,
    height: 43,
    borderWidth: 3,
    borderColor: frame.accent,
    borderRadius: 13,
    backgroundColor: frame.paperRaised,
    overflow: "hidden",
  },
  small: { width: 28, height: 25, borderRadius: 7, borderWidth: 2 },
  active: { borderColor: frame.onCanvas },
  art: { width: "100%", height: "100%" },
});
