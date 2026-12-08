import { uiText, useUiLanguage } from "@/src/i18n/uiCopy";
// Pilot engine for "Birlikte" (no server yet, docs/BIRLIKTE-PLANI.md §3):
// 1. A task whose title tags a friend ("Ceren ile spor yap", "@Ceren …") is linked.
// 2. The friend "finishes" their side a few seconds later.
// 3. When both are done the joint frame opens; the partner then "sends" a frame,
//    which WidgetSync puts on the home-screen widget.
// With the server, steps 2–3 become realtime rows + pushes; this file goes away.
import { useEffect } from "react";
import { Platform } from "react-native";
import { useTodoStore } from "@state/useTodoStore";
import { useSettingsStore } from "@/src/state/useSettingsStore";
import { scheduleLocalNotification } from "@services/pushNotifications";
import { findMention, friendById, PILOT_DROP_DELAY_MS, PILOT_FRIEND_DELAY_MS } from "./pilot";
import { useTogetherStore } from "./useTogetherStore";
import { showSamples } from "@/src/discovery/frames";

function notify(kind: "requests" | "messages", title: string, body: string) {
  const st = useSettingsStore.getState();
  if (Platform.OS === "web") return;
  if (kind === "requests" ? !st.notifyRequests : !st.notifyMessages) return;
  scheduleLocalNotification(title, body).catch(() => undefined);
}

/** Pilot-only: with a backend, no fictional friend finishes tasks or sends frames. */
export function TogetherPilot() {
  useUiLanguage();
  return showSamples ? <PilotEngine /> : null;
}

function PilotEngine() {
  useUiLanguage();
  const todos = useTodoStore((s) => s.todos);
  const links = useTogetherStore((s) => s.links);

  // Link tagged tasks; drop links whose task was deleted.
  useEffect(() => {
    const st = useTogetherStore.getState();
    const ids = new Set(todos.map((t) => t.id));
    for (const t of todos) {
      if (st.links[t.id]) continue;
      const f = findMention(t.title);
      if (f) st.link(t.id, f.id);
    }
    for (const id of Object.keys(st.links)) if (!ids.has(id)) st.unlink(id);
  }, [todos]);

  // The friend's side finishes PILOT_FRIEND_DELAY_MS after linking.
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = [];
    for (const [todoId, l] of Object.entries(links)) {
      if (l.friendDoneAt) continue;
      const wait = Math.max(0, PILOT_FRIEND_DELAY_MS - (Date.now() - Date.parse(l.linkedAt)));
      timers.push(
        setTimeout(() => {
          const title = useTodoStore.getState().todos.find((t) => t.id === todoId)?.title;
          useTogetherStore.getState().friendDone(todoId);
          const f = friendById(l.friendId);
          if (f && title) notify("requests", uiText("{{v1}} tamamladı", [f.name]), title);
        }, wait),
      );
    }
    return () => timers.forEach(clearTimeout);
  }, [links]);

  // Both done → joint frame; the partner then sends a frame to your widget.
  useEffect(() => {
    for (const [todoId, l] of Object.entries(links)) {
      if (!l.friendDoneAt || l.jointAt) continue;
      const todo = todos.find((t) => t.id === todoId);
      if (!todo?.isCompleted) continue;
      const st = useTogetherStore.getState();
      st.joint(todoId);
      const f = friendById(l.friendId);
      if (!f) continue;
      notify("requests", uiText("Ortak kareniz hazır"), uiText("{{v1}} ile: {{v2}}", [f.name, todo.title]));
      if (f.partner) {
        setTimeout(() => {
          useTogetherStore.getState().addDrop({ fromId: f.id, asset: "cafe", source: "ai" });
          notify("messages", f.name, uiText("Sana bir kare gönderdi"));
        }, PILOT_DROP_DELAY_MS);
      }
    }
  }, [links, todos]);

  return null;
}
