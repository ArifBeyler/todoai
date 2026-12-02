// "Birlikte" state (docs/BIRLIKTE-PLANI.md §2–3). Pilot: lives on this device
// only. The shapes mirror the planned server tables so the switch is a data
// source change, not a UI rewrite:
//   links  ↔ shared_tasks + task_participants (keyed by the local todo id)
//   drops  ↔ frame_drops (frames a friend/partner sent you)
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { DropAsset } from "./pilot";

export type SharedLink = {
  friendId: string;
  linkedAt: string;
  /** When the tagged friend ticked it on their side. */
  friendDoneAt?: string;
  /** When both sides were done and the joint frame was made. */
  jointAt?: string;
};

export type FrameDrop = {
  id: string;
  fromId: string;
  asset: DropAsset;
  /** "photo" (real photo) is allowed only from the partner. Public surfaces stay pixel. */
  source: "ai" | "photo";
  createdAt: string;
  seenAt?: string;
};

type TogetherState = {
  links: Record<string, SharedLink>;
  drops: FrameDrop[];
  /** Show the partner's latest frame on the home-screen widget. */
  dropsOnWidget: boolean;
  link: (todoId: string, friendId: string) => void;
  unlink: (todoId: string) => void;
  friendDone: (todoId: string) => void;
  joint: (todoId: string) => void;
  addDrop: (drop: Omit<FrameDrop, "id" | "createdAt">) => void;
  seeDrop: (id: string) => void;
  setDropsOnWidget: (on: boolean) => void;
};

const now = () => new Date().toISOString();

export const useTogetherStore = create<TogetherState>()(
  persist(
    (set) => ({
      links: {},
      drops: [],
      dropsOnWidget: true,
      link: (todoId, friendId) =>
        set((s) =>
          s.links[todoId] ? s : { links: { ...s.links, [todoId]: { friendId, linkedAt: now() } } },
        ),
      unlink: (todoId) =>
        set((s) => {
          const rest = { ...s.links };
          delete rest[todoId];
          return { links: rest };
        }),
      friendDone: (todoId) =>
        set((s) =>
          s.links[todoId] && !s.links[todoId].friendDoneAt
            ? { links: { ...s.links, [todoId]: { ...s.links[todoId], friendDoneAt: now() } } }
            : s,
        ),
      joint: (todoId) =>
        set((s) =>
          s.links[todoId] && !s.links[todoId].jointAt
            ? { links: { ...s.links, [todoId]: { ...s.links[todoId], jointAt: now() } } }
            : s,
        ),
      addDrop: (drop) =>
        set((s) => ({
          drops: [
            { ...drop, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, createdAt: now() },
            ...s.drops,
          ].slice(0, 20),
        })),
      seeDrop: (id) =>
        set((s) => ({ drops: s.drops.map((d) => (d.id === id && !d.seenAt ? { ...d, seenAt: now() } : d)) })),
      setDropsOnWidget: (on) => set({ dropsOnWidget: on }),
    }),
    { name: "dayframe-together", storage: createJSONStorage(() => AsyncStorage) },
  ),
);
