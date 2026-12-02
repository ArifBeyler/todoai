import { useEffect, useRef } from "react";
import type { Map, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { mapRegion, useDiscoverFrames, type FrameMapProps } from "./frames";

export function FrameMap({
  compact = false,
  selectedId,
  onSelect,
}: FrameMapProps) {
  const host = useRef<HTMLDivElement>(null);
  const markers = useRef(new globalThis.Map<string, Marker>());
  const select = useRef(onSelect);
  select.current = onSelect;
  const frames = useDiscoverFrames();
  const framesKey = frames.map((f) => f.id).join("|");
  useEffect(() => {
    let disposed = false,
      map: Map | undefined,
      observer: ResizeObserver | undefined;
    const collection = markers.current;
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
      map.setView([mapRegion.latitude, mapRegion.longitude], 14);
      for (const f of frames) {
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
          title: f.name + " adlı kişinin karesi",
        }).addTo(map);
        marker.on("click", () => select.current?.(f.id));
        collection.set(f.id, marker);
      }
      observer = new ResizeObserver(() => map?.invalidateSize());
      observer.observe(host.current);
    });
    return () => {
      disposed = true;
      observer?.disconnect();
      map?.remove();
      collection.clear();
    };
    // Rebuild markers only when the set of posts changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [framesKey]);
  useEffect(() => {
    markers.current.forEach((m, id) =>
      m.setZIndexOffset(id === selectedId ? 20 : 0),
    );
  }, [selectedId]);
  return (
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
  );
}
