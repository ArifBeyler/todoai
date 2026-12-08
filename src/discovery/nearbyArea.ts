// Approximate areas for "Yakındakiler". A position becomes a cell on a fixed
// 0.05° grid (~5.5 km north–south) on the phone, immediately; only the two
// integer indices ever leave this module or the device. Must match the
// ranges checked by set_nearby_area() in supabase/migrations/20261207_nearby.sql.

export const CELL_DEG = 0.05;
const LAT_CELLS = 1800; // 90 / 0.05
const LON_CELLS = 3600; // 180 / 0.05

/** Integer grid indices, never coordinates. */
export type AreaCell = { lat: number; lon: number };

export function cellOf(latitude: number, longitude: number): AreaCell | null {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  const lat = Math.min(LAT_CELLS - 1, Math.max(-LAT_CELLS, Math.floor(latitude / CELL_DEG)));
  let lon = Math.floor(longitude / CELL_DEG);
  if (lon >= LON_CELLS) lon -= 2 * LON_CELLS;
  return { lat, lon };
}

export const isCell = (v: unknown): v is AreaCell =>
  !!v &&
  typeof v === "object" &&
  Number.isInteger((v as AreaCell).lat) &&
  Number.isInteger((v as AreaCell).lon) &&
  (v as AreaCell).lat >= -LAT_CELLS &&
  (v as AreaCell).lat < LAT_CELLS &&
  (v as AreaCell).lon >= -LON_CELLS &&
  (v as AreaCell).lon < LON_CELLS;

export const cellKey = (c: AreaCell) => `${c.lat}:${c.lon}`;
export const sameCell = (a: AreaCell | null | undefined, b: AreaCell | null | undefined) =>
  !!a && !!b && a.lat === b.lat && a.lon === b.lon;

/** The cell's rectangle, for drawing the area. */
export function cellBounds(c: AreaCell) {
  return {
    south: c.lat * CELL_DEG,
    north: (c.lat + 1) * CELL_DEG,
    west: c.lon * CELL_DEG,
    east: (c.lon + 1) * CELL_DEG,
  };
}

/** One fixed point per area (its centre): area markers never move with a person. */
export function cellCenter(c: AreaCell) {
  return { latitude: (c.lat + 0.5) * CELL_DEG, longitude: (c.lon + 0.5) * CELL_DEG };
}

/** Map region showing my area and its neighbours (the search range). */
export function regionAround(c: AreaCell) {
  return { ...cellCenter(c), latitudeDelta: CELL_DEG * 3.4, longitudeDelta: CELL_DEG * 3.4 };
}
