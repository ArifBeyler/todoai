import { uiText } from "@/src/i18n/uiCopy";
import type { DiscoveryActivity } from "./activities";

export const KADIKOY_EVENTS_REGION = {
  latitude: 40.9845,
  longitude: 29.0273,
  latitudeDelta: 0.031,
  longitudeDelta: 0.028,
};

export type EventViewport = typeof KADIKOY_EVENTS_REGION;

const SAMPLE_ORGANIZERS = {
  ceren: { name: "Ceren", photo: require("../../assets/images/onboarding/workout-ceren.jpg") },
  deniz: { name: "Deniz", photo: require("../../assets/images/onboarding/workout-you.jpg") },
} as const;

export const SAMPLE_EVENTS = [
  {
    id: "moda-walk",
    organizer: SAMPLE_ORGANIZERS.deniz,
    activity: "walk",
    get title() { return uiText("Moda’da sahil yürüyüşü"); },
    get location() { return uiText("Moda Sahili"); },
    get time() { return uiText("Cumartesi, 16.00"); },
    latitude: 40.9815,
    longitude: 29.0255,
    get detail() { return uiText("Sahil boyunca kısa bir yürüyüş, ardından dileyenlerle kahve."); },
    image: require("../../assets/images/onboarding/walk-photo.jpg"),
  },
  {
    id: "yeldegirmeni-coffee",
    organizer: SAMPLE_ORGANIZERS.ceren,
    activity: "coffee",
    get title() { return uiText("Yeldeğirmeni’nde kahve"); },
    location: "Yeldeğirmeni",
    get time() { return uiText("Pazar, 11.00"); },
    latitude: 40.9946,
    longitude: 29.0292,
    get detail() { return uiText("Küçük bir masada kahve içip semtten yeni insanlarla tanış."); },
    image: require("../../assets/images/onboarding/coffee-photo.jpg"),
  },
  {
    id: "salacak-walk",
    organizer: SAMPLE_ORGANIZERS.ceren,
    activity: "walk",
    get title() { return uiText("Salacak’ta sahil yürüyüşü"); },
    get location() { return uiText("Salacak Sahili"); },
    get time() { return uiText("Cumartesi, 15.30"); },
    latitude: 41.0172, longitude: 29.0105,
    get detail() { return uiText("Sahil boyunca kısa bir yürüyüşte yeni insanlarla tanış."); },
    image: require("../../assets/images/onboarding/walk-photo.jpg"),
  },
  {
    id: "uskudar-coffee",
    organizer: SAMPLE_ORGANIZERS.deniz,
    activity: "coffee",
    get title() { return uiText("Üsküdar’da pazar kahvesi"); },
    get location() { return uiText("Üsküdar Meydanı"); },
    get time() { return uiText("Pazar, 15.00"); },
    latitude: 41.0261, longitude: 29.0154,
    get detail() { return uiText("Üsküdar merkezinde küçük bir kahve buluşması."); },
    image: require("../../assets/images/onboarding/coffee-photo.jpg"),
  },
  {
    id: "bostanci-sunset",
    organizer: SAMPLE_ORGANIZERS.deniz,
    activity: "walk",
    get title() { return uiText("Bostancı’da gün batımı"); },
    get location() { return uiText("Bostancı Sahili"); },
    get time() { return uiText("Cumartesi, 17.30"); },
    latitude: 40.9498, longitude: 29.0961,
    get detail() { return uiText("Gün batımına yakın sahilde yürüyüş ve sohbet."); },
    image: require("../../assets/images/onboarding/walk-photo.jpg"),
  },
  {
    id: "bostanci-breakfast",
    organizer: SAMPLE_ORGANIZERS.ceren,
    activity: "coffee",
    get title() { return uiText("Bostancı’da kahve ve sohbet"); },
    get location() { return uiText("Bostancı Merkez"); },
    get time() { return uiText("Pazar, 11.30"); },
    latitude: 40.9565, longitude: 29.0932,
    get detail() { return uiText("Semtte yeni insanlarla tanışmak için küçük bir kahve masası."); },
    image: require("../../assets/images/onboarding/coffee-photo.jpg"),
  },
  {
    id: "ferhatpasa-park",
    organizer: SAMPLE_ORGANIZERS.ceren,
    activity: "walk",
    get title() { return uiText("Ferhatpaşa’da park yürüyüşü"); },
    get location() { return uiText("Necmettin Erbakan Parkı"); },
    get time() { return uiText("Cumartesi, 14.00"); },
    latitude: 40.986, longitude: 29.1817,
    get detail() { return uiText("Kısa bir park turu ve açık havada sohbet."); },
    image: require("../../assets/images/onboarding/walk-photo.jpg"),
  },
  {
    id: "ferhatpasa-coffee",
    organizer: SAMPLE_ORGANIZERS.deniz,
    activity: "coffee",
    get title() { return uiText("Ferhatpaşa’da kahve molası"); },
    location: "Ferhatpaşa",
    get time() { return uiText("Pazar, 14.00"); },
    latitude: 40.9809, longitude: 29.1858,
    get detail() { return uiText("Mahallede kahve içip yeni insanlarla tanış."); },
    image: require("../../assets/images/onboarding/coffee-photo.jpg"),
  },
] as const;

export type SampleEvent = (typeof SAMPLE_EVENTS)[number];

const MAX_DISCOVERY_DISTANCE_METERS = 2400;
// A selected activity can move ahead of another event within 350 m.
const ACTIVITY_DISTANCE_BONUS_METERS = 350;
const METERS_PER_LATITUDE_DEGREE = 111_195;

/** Keep discovery local even when the camera is zoomed out over the whole city. */
export function eventsNearViewport(viewport: EventViewport, activities: readonly DiscoveryActivity[] = []): SampleEvent[] {
  const { latitude, longitude, latitudeDelta, longitudeDelta } = viewport;
  return SAMPLE_EVENTS.flatMap((event) => {
    const north = event.latitude - latitude;
    const east = ((((event.longitude - longitude + 180) % 360) + 360) % 360) - 180;
    if (Math.abs(north) > latitudeDelta / 2 || Math.abs(east) > longitudeDelta / 2) return [];

    const midpointRadians = (latitude + event.latitude) * Math.PI / 360;
    const distance = Math.hypot(north, east * Math.cos(midpointRadians)) * METERS_PER_LATITUDE_DEGREE;
    if (distance > MAX_DISCOVERY_DISTANCE_METERS) return [];
    const bonus = activities.includes(event.activity) ? ACTIVITY_DISTANCE_BONUS_METERS : 0;
    return [{ event, rank: distance - bonus }];
  }).sort((a, b) => a.rank - b.rank).map(({ event }) => event);
}
