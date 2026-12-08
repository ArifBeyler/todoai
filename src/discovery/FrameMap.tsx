import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CARD_HEIGHT, CARD_WIDTH, PixelMapCard } from "./PixelMapCard";
import type { Map, Marker } from "leaflet";
import type { SampleEvent } from "./sampleEvents";
import "leaflet/dist/leaflet.css";
import { markerLabel, useDiscoverFrames, useMapCenter, type FrameMapProps } from "./frames";
import { groupByArea, useNearby } from "./nearby";
import { cellBounds, cellCenter, cellKey, type AreaCell } from "./nearbyArea";
import { useMapStories } from "./mapStories";
import { liveFocusPoint } from "./liveEvents";

type MapArea = {
  id: string; cell: AreaCell; image: string; title: string; members: string;
  count?: number; chip?: string; position?: { latitude: number; longitude: number };
};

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
  const host = useRef<HTMLDivElement>(null);
  const markers = useRef(new globalThis.Map<string, Marker>());
  const select = useRef(onSelect);
  select.current = onSelect;
  const frames = useDiscoverFrames();
  const center = useMapCenter();
  const eventsOnly = !!eventPreview || !!liveEvents;
  const eventRegion = eventPreview?.initialRegion ?? liveEvents?.region;
  const onEventMove = eventPreview?.onMove;
  const shownEvents = eventPreview?.events;
  const eventMarkers = useRef(new globalThis.Map<string, Marker>());
  const eventHosts = useRef(new globalThis.Map<string, HTMLElement>());
  const [eventMounts, setEventMounts] = useState<{ event: SampleEvent; host: HTMLElement }[]>([]);
  const [mounts, setMounts] = useState<{ id: string; host: HTMLElement; animate: boolean }[]>([]);
  const previousAreas = useRef(new Set<string>());
  const [live, setLive] = useState<Map>();
  // Real nearby people: one fixed marker per ~5 km area, never per person.
  const { snapshot } = useNearby(active && !eventsOnly);
  const { stories } = useMapStories(active && !eventsOnly && !compact);
  const nearbyAreas = compact || eventsOnly ? [] : groupByArea(snapshot?.people ?? []);
  // Nearby people and live events share the area-marker path below; live
  // events and nearby people are never shown together.
  const areas: MapArea[] = liveEvents
    ? liveEvents.areas.map((a) => ({
        id: a.id, cell: a.cell, image: a.image, chip: a.label,
        title: uiText("Yaklaşık bölge, {{v1}}", [a.label]), members: a.eventIds.join(","),
      }))
    : nearbyAreas.map((a) => ({
        id: a.id, cell: a.cell, image: a.people[0].image, count: a.people.length,
        title: uiText("Yaklaşık bölge, {{v1}} kişi", [a.people.length]), members: a.people.map((p) => p.key).join(","),
      }));
  for (const story of stories) {
    const title = story.own ? uiText("Senin hikâyen") : uiText("{{v1}} adlı kişinin hikâyesi", [story.name]);
    areas.push({ id: story.id, cell: story.area, image: story.image, chip: story.name, title,
      members: story.createdAt, position: { latitude: story.latitude, longitude: story.longitude } });
  }
  const mine = compact || eventsOnly ? null : (snapshot?.me ?? null);
  const areasKey = `${mine ? cellKey(mine) : "-"}|${areas
    .map((a) => `${a.id}=${a.members}`)
    .join("|")}`;
  // An event selected in the list highlights (and pans to) its area marker.
  const focusId = liveEvents ? liveFocusPoint(liveEvents.areas, selectedId)?.id : selectedId;
  // Rebuild when the posts or the nearby area (camera only) change.
  const framesKey = eventRegion
    ? `events@${eventRegion.latitude},${eventRegion.longitude}`
    : `${frames.map((f) => f.id).join("|")}@${center.latitude},${center.longitude}`;
  useEffect(() => {
    let disposed = false,
      map: Map | undefined,
      observer: ResizeObserver | undefined;
    const collection = markers.current;
    const eventCollection = eventMarkers.current;
    const eventHostCollection = eventHosts.current;
    void import("leaflet").then((L) => {
      if (disposed || !host.current) return;
      map = L.map(host.current, {
        zoomControl: false,
        zoomSnap: 0.1,
      });
      // OSM tiles darkened with a CSS filter on the tile pane only, so the
      // pixel markers keep their real colours. No API key needed.
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        className: "dayframe-dark-tiles",
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      if (!document.getElementById("dayframe-dark-tiles-style")) {
        const style = document.createElement("style");
        style.id = "dayframe-dark-tiles-style";
        style.textContent =
          ".dayframe-dark-tiles{filter:invert(1) hue-rotate(180deg) brightness(0.78) contrast(0.92) saturate(0.6)}";
        document.head.appendChild(style);
      }
      map.attributionControl.setPrefix(false);
      const reportEventViewport = () => {
        if (!map || !onEventMove) return;
        const at = map.getCenter();
        const bounds = map.getBounds();
        onEventMove({
          latitude: at.lat,
          longitude: at.lng,
          latitudeDelta: bounds.getNorth() - bounds.getSouth(),
          longitudeDelta: bounds.getEast() - bounds.getWest(),
        });
      };
      if (eventRegion) {
        const { latitude, longitude } = eventRegion;
        map.setView([latitude, longitude], 14);
        map.on("moveend", reportEventViewport);
        reportEventViewport();
      } else map.setView([center.latitude, center.longitude], center.nearby ? 12 : 14);
      for (const f of eventsOnly ? [] : frames) {
        const img = document.createElement("img");
        img.src = f.image;
        img.alt = "";
        img.style.cssText =
          "width:100%;height:100%;object-fit:cover;border-radius:9px;border:3px solid #C6F36B;box-sizing:border-box;box-shadow:0 2px 8px #30273442";
        const size = 44;
        const marker = L.marker([f.latitude, f.longitude], {
          icon: L.divIcon({
            html: img,
            className: "dayframe-marker",
            iconSize: [size, size],
            iconAnchor: [size / 2, size],
          }),
          title: markerLabel(f),
        }).addTo(map);
        marker.on("click", () => select.current?.(f.id));
        collection.set(f.id, marker);
      }
      observer = new ResizeObserver(() => {
        if (!host.current?.clientWidth || !host.current.clientHeight) return;
        map?.invalidateSize();
        reportEventViewport();
      });
      observer.observe(host.current);
      setLive(map);
    });
    return () => {
      disposed = true;
      setLive(undefined);
      setEventMounts([]);
      observer?.disconnect();
      map?.remove();
      collection.clear();
      eventCollection.clear();
      eventHostCollection.clear();
    };
    // Rebuild markers only when the set of posts changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [framesKey]);
  useEffect(() => {
    if (!live || !shownEvents) return;
    let disposed = false;
    const collection = eventMarkers.current;
    const hosts = eventHosts.current;
    void import("leaflet").then((L) => {
      if (disposed) return;
      const shownIds = new Set<string>(shownEvents.map((event) => event.id));
      collection.forEach((marker, id) => {
        if (!shownIds.has(id)) {
          marker.remove();
          collection.delete(id);
          hosts.delete(id);
        }
      });
      const mounts = shownEvents.map((event) => {
        const existing = hosts.get(event.id);
        if (existing) return { event, host: existing };
        const pin = document.createElement("div");
        const label = uiText("{{v1}}, düzenleyen {{v2}}", [event.title, event.organizer.name]);
        const marker = L.marker([event.latitude, event.longitude], {
          icon: L.divIcon({ html: pin, className: "dayframe-event-marker", iconSize: [CARD_WIDTH, CARD_HEIGHT], iconAnchor: [CARD_WIDTH / 2, CARD_HEIGHT / 2] }),
          title: label, alt: label, keyboard: true,
        }).addTo(live);
        marker.on("click", () => select.current?.(event.id));
        collection.set(event.id, marker);
        hosts.set(event.id, pin);
        return { event, host: pin };
      });
      setEventMounts(mounts);
    });
    return () => { disposed = true; };
  }, [live, shownEvents]);
  useEffect(() => {
    if (!live) return;
    let disposed = false;
    let remove: (() => void) | undefined;
    const collection = markers.current;
    void import("leaflet").then((L) => {
      if (disposed) return;
      const layer = L.layerGroup().addTo(live);
      const box = (c: { lat: number; lon: number }) => {
        const b = cellBounds(c);
        return L.latLngBounds([b.south, b.west], [b.north, b.east]);
      };
      if (mine) {
        L.rectangle(box(mine), {
          color: "#FFFFFF",
          opacity: 0.55,
          weight: 1.5,
          dashArray: "6 5",
          fillOpacity: 0.04,
          interactive: false,
        }).addTo(layer);
      }
      const hosts: typeof mounts = [];
      for (const a of areas) {
        if (!a.position) L.rectangle(box(a.cell), {
          color: "#C6F36B",
          opacity: 0.85,
          weight: 2,
          fillOpacity: 0.14,
          interactive: false,
        }).addTo(layer);
        const label = a.title;
        const chip = document.createElement("div");
        hosts.push({ id: a.id, host: chip, animate: !previousAreas.current.has(a.id) });
        const at = a.position ?? cellCenter(a.cell);
        const marker = L.marker([at.latitude, at.longitude], {
          icon: L.divIcon({ html: chip, className: "dayframe-marker", iconSize: [CARD_WIDTH, CARD_HEIGHT], iconAnchor: [CARD_WIDTH / 2, CARD_HEIGHT / 2] }),
          title: label,
          alt: label,
          keyboard: true,
        }).addTo(layer);
        marker.on("click", () => select.current?.(a.id));
        collection.set(a.id, marker);
      }
      previousAreas.current = new Set(hosts.map((m) => m.id));
      setMounts(hosts);
      remove = () => {
        for (const a of areas) collection.delete(a.id);
        layer.remove();
      };
    });
    return () => {
      disposed = true;
      remove?.();
    };
    // Rebuild only when the revealed areas change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live, areasKey]);
  useEffect(() => {
    // Sample events keep their own markers; live areas live with the area markers.
    const collection = eventPreview ? eventMarkers.current : markers.current;
    collection.forEach((m, id) => {
      const selected = id === focusId;
      m.setZIndexOffset(selected ? 20 : 0);
    });
    const marker = focusId && collection.get(focusId);
    if (followSelection && active && marker && live) live.panTo(marker.getLatLng(), { animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, followSelection, !!eventPreview, live, focusId, areasKey, mounts, eventMounts]);
  return (
    <>
    <div
      ref={host}
      inert={compact}
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        background: "#1E2023",
      }}
    />
    {eventMounts.map(({ event, host }) => createPortal(
      <PixelMapCard source={event.organizer.photo} label={event.organizer.name} selected={selectedId === event.id} />,
      host, event.id,
    ))}
    {mounts.map((mount, index) => {
      const a = areas.find((area) => area.id === mount.id);
      return a && createPortal(
        <PixelMapCard image={a.image} count={a.count} label={a.chip} selected={focusId === a.id}
          delay={index * 65} animate={mount.animate} />, mount.host, mount.id,
      );
    })}
    </>
  );
}
