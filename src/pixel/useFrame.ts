import { useMemo } from "react";
import { useTodoStore } from "@state/useTodoStore";
import { useSessionStore } from "@state/useSessionStore";
import { defaultAvatar, renderScene, sceneFor } from "./scene";

export function useFrame() {
  const todos = useTodoStore((s) => s.todos);
  const avatar = useSessionStore((s) => s.pixelAvatar);
  const latest = todos.reduce<(typeof todos)[number] | undefined>(
    (selected, todo) => {
      if (!todo.isCompleted) return selected;
      if (
        !selected ||
        (todo.completedAt ?? todo.createdAt) >
          (selected.completedAt ?? selected.createdAt)
      )
        return todo;
      return selected;
    },
    undefined,
  );
  const id = latest?.id,
    title = latest?.title,
    at = latest ? (latest.completedAt ?? latest.createdAt) : undefined;
  return useMemo(
    () =>
      title && id
        ? {
            title,
            id,
            /** When the frame's task was finished (ISO). */
            at,
            image: renderScene(sceneFor(title), avatar ?? defaultAvatar),
          }
        : null,
    [id, title, at, avatar],
  );
}
