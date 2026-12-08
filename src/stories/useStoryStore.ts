// Stories (24 hours, friends strip on home) and Keşfet posts.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMemo } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ExplorePhoto, PixelArt } from "@/src/pixel/convert";
import { useAccount } from "@/src/social/account";

/** "map": the Keşfet map story (24 h); the server copy is the shared one. */
export type PostKind = "story" | "explore" | "map";
export type PostSource = "todo" | "gallery" | "camera";

type PostInput = { caption: string } & (
  | { kind: PostKind; source: PostSource; image: PixelArt; format?: "pixel"; motion?: boolean; openToMeeting?: never }
  | { kind: "explore"; source: Exclude<PostSource, "todo">; image: ExplorePhoto; format: "photo"; openToMeeting?: boolean; motion?: never }
);
export type Post = PostInput & { id: string; createdAt: string; ownerId?: string | null };

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

type StoryState = {
  posts: Post[];
  addPost: (post: PostInput) => Post;
  removePost: (id: string) => void;
};

export const useStoryStore = create<StoryState>()(
  persist(
    (set) => ({
      posts: [],
      addPost: (input) => {
        const post: Post = {
          ...input,
          ...(input.format === "photo" || input.kind === "map"
            ? { ownerId: useAccount.getState().userId }
            : null),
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

/**
 * Newest story still inside its 24-hour window. A map story counts only for
 * the account that posted it, so switching accounts never shows another's.
 */
export function useActiveStory(): Post | undefined {
  const posts = useStoryStore((s) => s.posts);
  const ownerId = useAccount((s) => s.userId);
  return useMemo(
    () =>
      posts.find(
        (p) =>
          (p.kind === "story" || (p.kind === "map" && !!ownerId && p.ownerId === ownerId)) &&
          Date.now() - Date.parse(p.createdAt) < STORY_TTL_MS,
      ),
    [posts, ownerId],
  );
}

export function useExplorePosts(): Post[] {
  const posts = useStoryStore((s) => s.posts);
  const ownerId = useAccount((s) => s.userId);
  return useMemo(() => posts.filter(
    (p) => p.kind === "explore" && (p.format !== "photo" || p.ownerId === ownerId),
  ), [posts, ownerId]);
}
