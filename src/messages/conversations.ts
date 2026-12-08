import { uiText, appLocale } from "@/src/i18n/uiCopy";
// Pilot inbox: one phone. Your partner (Ceren, from the "Birlikte" pilot) is pinned
// first; the sample people from the Kadıköy map follow. Everything stays on this
// device (AsyncStorage). The pilot plays the other side: your messages are "seen"
// a moment later and your partner types back. With the server this becomes realtime
// rows + read receipts (docs/BIRLIKTE-PLANI.md); the screens stay the same.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect } from "react";
import type { ImageSourcePropType } from "react-native";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { kadikoyFrames, showSamples, type SharedFrame } from "@/src/discovery/frames";
import { dropImage, PILOT_FRIENDS } from "@/src/together/pilot";

export type ChatPhoto = {
  uri: string;
  /** "real" photos exist only in the partner chat; everyone else gets pixel art. */
  kind: "real" | "pixel";
  /** width / height */
  aspect: number;
};

export type Message = {
  id: string;
  from: "me" | "them";
  text?: string;
  photo?: ChatPhoto;
  at: string;
  /** When the other side opened it (your messages only). */
  seenAt?: string;
};

export type ChatPerson = {
  id: string;
  name: string;
  image: ImageSourcePropType;
  sub: string;
  partner?: boolean;
  /** The map frame a Kadıköy chat started from. */
  frame?: SharedFrame;
};

export type ChatSummary = {
  person: ChatPerson;
  messages: Message[];
  last?: Message;
  unread: boolean;
};

const partnerFriend = PILOT_FRIENDS.find((f) => f.partner)!;

export const CHAT_PEOPLE: ChatPerson[] = [
  {
    id: partnerFriend.id,
    name: partnerFriend.name,
    image: dropImage("cafe"),
    get sub() { return uiText("Partnerin"); },
    partner: true,
  },
  ...kadikoyFrames.map((f) => ({
    id: f.id,
    name: f.name,
    image: { uri: f.image },
    sub: `${f.area} · Kadıköy`,
    frame: f,
  })),
];

// Sample chats can't be opened (e.g. by a messages/<id> link) when a backend is configured.
export const chatPerson = (id: string) =>
  showSamples ? CHAT_PEOPLE.find((p) => p.id === id) : undefined;

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

// Seeds are built once per app launch so their times stay stable while open.
const SEEDS: Record<string, Message[]> = {
  [partnerFriend.id]: [
    { id: "c1", from: "them", get text() { return uiText("Bugün sporu birlikte bitirdik sonunda 💪"); }, at: minutesAgo(40) },
    { id: "c2", from: "them", get text() { return uiText("Akşam ne yapıyoruz?"); }, at: minutesAgo(39) },
  ],
  deniz: [
    { id: "d1", from: "them", get text() { return uiText("Selam! Haritada karemi görmüşsün 👋"); }, at: minutesAgo(52) },
    { id: "d2", from: "them", get text() { return uiText("Moda sahili bu saatte çok güzel, köpeğim de bayıldı."); }, at: minutesAgo(50) },
  ],
  ece: [
    { id: "e1", from: "me", get text() { return uiText("Kitabını bitirmişsin, nasıldı?"); }, at: minutesAgo(180), seenAt: minutesAgo(175) },
    { id: "e2", from: "them", get text() { return uiText("Son bölüm harikaydı, sana da öneririm 📚"); }, at: minutesAgo(170) },
  ],
  mert: [
    { id: "m1", from: "them", get text() { return uiText("Yoğurtçu’daki kediler bugün de oradaydı 🐈"); }, at: minutesAgo(60 * 26) },
  ],
};

/** How long the pilot's other side takes to open your message, then to type back. */
const SEEN_MS = 2200;
const TYPING_MS = 1700;

type ChatState = {
  /** Messages written on this phone (yours + the pilot's replies), per person. */
  threads: Record<string, Message[]>;
  readAt: Record<string, string>;
  typing: Record<string, boolean>;
  legacyImported: boolean;
  send: (id: string, body: { text?: string; photo?: ChatPhoto }) => void;
  markRead: (id: string) => void;
  markSeen: (id: string) => void;
  reply: (id: string, text: string) => void;
  setTyping: (id: string, on: boolean) => void;
};

const now = () => new Date().toISOString();
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const timers: Record<string, ReturnType<typeof setTimeout>[]> = {};

function pickReply(mine: Message, count: number) {
  const pool = mine.photo
    ? mine.photo.kind === "real"
      ? [uiText("Çok güzel çıkmışsın 😍"), uiText("Bunu saklıyorum 🫶"), uiText("Keşke yanında olsaydım")]
      : [uiText("Pikselin çok tatlı olmuş 👾"), uiText("Karakterin sana çok benziyor 😄")]
    : [uiText("Hahah 😄"), uiText("Aynen öyle"), uiText("Akşam görüşürüz 💛"), uiText("Seni özledim"), uiText("Tamamdır 👍")];
  return pool[count % pool.length];
}

function playOtherSide(id: string) {
  (timers[id] ?? []).forEach(clearTimeout);
  const partner = chatPerson(id)?.partner;
  const seen = setTimeout(() => {
    const st = useChatStore.getState();
    st.markSeen(id);
    if (!partner) return;
    st.setTyping(id, true);
    const typed = setTimeout(() => {
      const s2 = useChatStore.getState();
      const mine = [...(s2.threads[id] ?? [])].reverse().find((m) => m.from === "me");
      s2.setTyping(id, false);
      if (mine) s2.reply(id, pickReply(mine, (s2.threads[id] ?? []).length));
    }, TYPING_MS);
    timers[id] = [typed];
  }, SEEN_MS);
  timers[id] = [seen];
}

export const useChatStore = create<ChatState>()(
  persist(
    (set) => ({
      threads: {},
      readAt: {},
      typing: {},
      legacyImported: false,
      send: (id, body) => {
        const message: Message = {
          id: newId(),
          from: "me",
          text: body.text?.trim() || undefined,
          photo: body.photo,
          at: now(),
        };
        set((s) => ({ threads: { ...s.threads, [id]: [...(s.threads[id] ?? []), message] } }));
        playOtherSide(id);
      },
      markRead: (id) => set((s) => ({ readAt: { ...s.readAt, [id]: now() } })),
      markSeen: (id) =>
        set((s) => ({
          threads: {
            ...s.threads,
            [id]: (s.threads[id] ?? []).map((m) =>
              m.from === "me" && !m.seenAt ? { ...m, seenAt: now() } : m,
            ),
          },
        })),
      reply: (id, text) =>
        set((s) => ({
          threads: {
            ...s.threads,
            [id]: [...(s.threads[id] ?? []), { id: newId(), from: "them", text, at: now() }],
          },
        })),
      setTyping: (id, on) => set((s) => ({ typing: { ...s.typing, [id]: on } })),
    }),
    {
      name: "dayframe-chats",
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ threads, readAt, legacyImported }) => ({ threads, readAt, legacyImported }),
      // A message left unseen when the app closed was read in the meantime.
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const cutoff = Date.now() - SEEN_MS;
        for (const [id, list] of Object.entries(state.threads)) {
          if (list.some((m) => m.from === "me" && !m.seenAt && Date.parse(m.at) < cutoff))
            state.markSeen(id);
        }
      },
    },
  ),
);

// Messages sent with the earlier pilot (one AsyncStorage key per person) move here once.
async function importLegacy() {
  const st = useChatStore.getState();
  if (st.legacyImported) return;
  const threads = { ...st.threads };
  const readAt = { ...st.readAt };
  for (const f of kadikoyFrames) {
    const [sent, read] = await Promise.all([
      AsyncStorage.getItem("dayframe:pilot:messages:" + f.id),
      AsyncStorage.getItem("dayframe:pilot:read:" + f.id),
    ]);
    if (sent && !threads[f.id]?.length) {
      const old: { id: string; from: "me"; text: string; at: string }[] = JSON.parse(sent);
      threads[f.id] = old.map((m) => ({ ...m, seenAt: m.at }));
    }
    if (read && !readAt[f.id]) readAt[f.id] = read;
  }
  useChatStore.setState({ threads, readAt, legacyImported: true });
}

function summarize(person: ChatPerson, threads: ChatState["threads"], readAt: ChatState["readAt"]): ChatSummary {
  const messages = [...(SEEDS[person.id] ?? []), ...(threads[person.id] ?? [])].sort((a, b) =>
    a.at.localeCompare(b.at),
  );
  const last = messages[messages.length - 1];
  const read = readAt[person.id];
  const unread = !!last && last.from === "them" && (!read || read < last.at);
  return { person, messages, last, unread };
}

export function useInbox(): ChatSummary[] {
  const threads = useChatStore((s) => s.threads);
  const readAt = useChatStore((s) => s.readAt);
  useEffect(() => {
    void importLegacy();
  }, []);
  // Sample conversations are pilot-only; real messages arrive in a later slice.
  if (!showSamples) return [];
  return CHAT_PEOPLE.map((p) => summarize(p, threads, readAt)).sort((a, b) => {
    if (a.person.partner !== b.person.partner) return a.person.partner ? -1 : 1;
    return (b.last?.at ?? "").localeCompare(a.last?.at ?? "");
  });
}

export function useChat(id: string) {
  const person = chatPerson(id);
  const threads = useChatStore((s) => s.threads);
  const readAt = useChatStore((s) => s.readAt);
  const typing = useChatStore((s) => !!s.typing[id]);
  const send = useChatStore((s) => s.send);
  const markRead = useChatStore((s) => s.markRead);
  const summary = person ? summarize(person, threads, readAt) : undefined;
  const count = summary?.messages.length ?? 0;
  // Opening the chat (and anything arriving while it is open) counts as read.
  useEffect(() => {
    void importLegacy();
    if (person) markRead(id);
  }, [id, person, count, markRead]);
  return { person, messages: summary?.messages ?? [], typing, send };
}

/** Short preview line for the inbox. */
export function previewText(m?: Message) {
  if (!m) return "";
  if (m.photo) return (m.photo.kind === "real" ? uiText("📷 Fotoğraf") : "👾 Piksel kare") + (m.text ? ` · ${m.text}` : "");
  return m.text ?? "";
}

export function clock(iso: string) {
  return new Date(iso).toLocaleTimeString(appLocale(), { hour: "2-digit", minute: "2-digit" });
}

export function timeLabel(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return clock(iso);
  const diff = (today.getTime() - d.getTime()) / 86_400_000;
  if (diff < 2) return uiText("Dün");
  return d.toLocaleDateString(appLocale(), { day: "numeric", month: "short" });
}
