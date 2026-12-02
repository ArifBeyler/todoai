// Stories (24 hours, friends strip on home) and Keşfet posts.
// Every image here is `PixelArt`, so raw photos cannot be stored (type-checked).
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { PixelArt } from "@/src/pixel/convert";

export type PostKind = "story" | "explore";
export type PostSource = "todo" | "gallery" | "camera";

export type Post = {
  id: string;
  kind: PostKind;
  source: PostSource;
  image: PixelArt;
  caption: string;
  /** Pro: shown as a short looping motion frame (pixel art only). */
  motion?: boolean;
  createdAt: string;
};

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

type StoryState = {
  posts: Post[];
  addPost: (post: Omit<Post, "id" | "createdAt">) => Post;
  removePost: (id: string) => void;
};

export const useStoryStore = create<StoryState>()(
  persist(
    (set) => ({
      posts: [],
      addPost: (input) => {
        const post: Post = {
          ...input,
          id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ posts: [post, ...s.posts].slice(0, 40) }));
        return post;
      },
      removePost: (id) =>
        set((s) => ({ posts: s.posts.filter((p) => p.id !== id) })),
    }),
    { name: "dayframe-stories", storage: createJSONStorage(() => AsyncStorage) },
  ),
);

/** Newest story still inside its 24-hour window. */
export function useActiveStory(): Post | undefined {
  const posts = useStoryStore((s) => s.posts);
  return useMemo(
    () =>
      posts.find(
        (p) =>
          p.kind === "story" && Date.now() - Date.parse(p.createdAt) < STORY_TTL_MS,
      ),
    [posts],
  );
}

export function useExplorePosts(): Post[] {
  const posts = useStoryStore((s) => s.posts);
  return useMemo(() => posts.filter((p) => p.kind === "explore"), [posts]);
}
