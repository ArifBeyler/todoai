import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import { useNearArea } from "@/src/location/nearby";
import { useAccount } from "@/src/social/account";
import { useSessionStore } from "@state/useSessionStore";
import { eventsNearViewport, KADIKOY_EVENTS_REGION, type EventViewport } from "./sampleEvents";

export const EVENT_REVEAL_MS = 5000;

export function useEventPreview(active: boolean) {
  const nearby = useNearArea();
  const owner = useAccount(s => s.userId) ?? "local";
  const activities = useSessionStore(s => s.discoveryActivities[owner]);
  const latitude = nearby?.latitude ?? KADIKOY_EVENTS_REGION.latitude;
  const longitude = nearby?.longitude ?? KADIKOY_EVENTS_REGION.longitude;
  const initialRegion = useMemo(() => ({
    ...KADIKOY_EVENTS_REGION, latitude, longitude,
  }), [latitude, longitude]);
  const [camera, setCamera] = useState<{ origin: EventViewport; viewport: EventViewport }>();
  const viewport = camera?.origin === initialRegion ? camera.viewport : initialRegion;
  const onMove = useCallback((viewport: EventViewport) => {
    setCamera({ origin: initialRegion, viewport });
  }, [initialRegion]);
  const [revealed, setRevealed] = useState<readonly string[]>([]);
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    return () => subscription.remove();
  }, []);

  const candidates = useMemo(() => eventsNearViewport(viewport, activities), [viewport, activities]);
  const latestCandidates = useRef(candidates);
  useEffect(() => { latestCandidates.current = candidates; }, [candidates]);
  const hasMore = candidates.some((event) => !revealed.includes(event.id));
  const events = useMemo(() => revealed.flatMap((id) => {
    const event = candidates.find((item) => item.id === id);
    return event ? [event] : [];
  }), [candidates, revealed]);

  useEffect(() => {
    if (!active || !foreground || !hasMore) return;
    const timer = setInterval(() => setRevealed((previous) => {
      const next = latestCandidates.current.find((event) => !previous.includes(event.id));
      return next ? [...previous, next.id] : previous;
    }), EVENT_REVEAL_MS);
    return () => clearInterval(timer);
  }, [active, foreground, hasMore]);

  return { initialRegion, events, hasMore, onMove };
}
