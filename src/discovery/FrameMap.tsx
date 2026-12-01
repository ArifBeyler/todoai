import { useEffect, useRef } from "react";
import type { Map, Marker } from "leaflet";
import "leaflet/dist/leaflet.css";
import { kadikoyFrames, mapRegion, type FrameMapProps } from "./frames";

export function FrameMap({
  compact = false,
  selectedId,
  onSelect,
}: FrameMapProps) {
  const host = useRef<HTMLDivElement>(null);
  const markers = useRef(new globalThis.Map<string, Marker>());
  const select = useRef(onSelect);
  select.current = onSelect;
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
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      map.attributionControl.setPrefix(false);
      map.setView([mapRegion.latitude, mapRegion.longitude], 14);
      for (const f of kadikoyFrames) {
        const img = document.createElement("img");
        img.src = f.image;
        img.alt = "";
        img.style.cssText =
          "width:100%;height:100%;object-fit:cover;border-radius:9px;border:3px solid #fff;box-sizing:border-box;box-shadow:0 2px 8px #30273442";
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
  }, []);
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
        background: "#DFEAE4",
      }}
    />
  );
}
