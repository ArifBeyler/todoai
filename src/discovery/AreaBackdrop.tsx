import type { NearArea } from "@/src/location/nearby";

export function AreaBackdrop({ area }: { area: NearArea }) {
  const { latitude: y, longitude: x } = area;
  const box = [x - 0.025, y - 0.016, x + 0.025, y + 0.016].join(",");
  return (
    <iframe
      title={area.label}
      tabIndex={-1}
      loading="lazy"
      referrerPolicy="no-referrer"
      src={
        "https://www.openstreetmap.org/export/embed.html?layer=mapnik&bbox=" +
        encodeURIComponent(box)
      }
      style={{
        border: 0,
        width: "100%",
        height: "100%",
        position: "absolute",
        pointerEvents: "none",
      }}
    />
  );
}
