// Pilot inbox: one phone, sample people from the Kadıköy map. Messages you send are
// stored per person in AsyncStorage; nothing leaves the device.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { kadikoyFrames, type SharedFrame } from "@/src/discovery/frames";

export type Message = {
  id: string;
  from: "me" | "them";
  text: string;
  at: string;
};

export type Conversation = {
  person: SharedFrame;
  messages: Message[];
  unread: boolean;
};

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

// Seeds are built once per app launch so their times stay stable while open.
const SEEDS: Record<string, Message[]> = {
  deniz: [
    { id: "d1", from: "them", text: "Selam! Haritada karemi görmüşsün 👋", at: minutesAgo(52) },
    { id: "d2", from: "them", text: "Moda sahili bu saatte çok güzel, köpeğim de bayıldı.", at: minutesAgo(50) },
  ],
  ece: [
    { id: "e1", from: "me", text: "Kitabını bitirmişsin, nasıldı?", at: minutesAgo(180) },
    { id: "e2", from: "them", text: "Son bölüm harikaydı, sana da öneririm 📚", at: minutesAgo(170) },
  ],
  mert: [
    { id: "m1", from: "them", text: "Yoğurtçu’daki kediler bugün de oradaydı 🐈", at: minutesAgo(60 * 26) },
  ],
};

const sentKey = (id: string) => "dayframe:pilot:messages:" + id;
const readKey = (id: string) => "dayframe:pilot:read:" + id;

async function load(person: SharedFrame): Promise<Conversation> {
  const [sent, read] = await Promise.all([
    AsyncStorage.getItem(sentKey(person.id)),
    AsyncStorage.getItem(readKey(person.id)),
  ]);
  const mine: Message[] = sent ? JSON.parse(sent) : [];
  const messages = [...(SEEDS[person.id] ?? []), ...mine].sort((a, b) =>
    a.at.localeCompare(b.at),
  );
  const last = messages[messages.length - 1];
  const unread = !!last && last.from === "them" && (!read || read < last.at);
  return { person, messages, unread };
}

export function useInbox() {
  return useQuery({
    queryKey: ["pilot-inbox"],
    queryFn: async () => {
      const all = await Promise.all(kadikoyFrames.map(load));
      return all.sort((a, b) =>
        (b.messages.at(-1)?.at ?? "").localeCompare(a.messages.at(-1)?.at ?? ""),
      );
    },
  });
}

export function useConversation(id: string) {
  const client = useQueryClient();
  const person = kadikoyFrames.find((f) => f.id === id);
  const query = useQuery({
    queryKey: ["pilot-conversation", id],
    enabled: !!person,
    queryFn: async () => {
      const convo = await load(person!);
      await AsyncStorage.setItem(readKey(id), new Date().toISOString());
      void client.invalidateQueries({ queryKey: ["pilot-inbox"] });
      return convo;
    },
  });
  const send = useMutation({
    mutationFn: async (text: string) => {
      const message: Message = {
        id: Date.now().toString(36),
        from: "me",
        text: text.trim(),
        at: new Date().toISOString(),
      };
      const raw = await AsyncStorage.getItem(sentKey(id));
      const mine: Message[] = raw ? JSON.parse(raw) : [];
      await AsyncStorage.setItem(sentKey(id), JSON.stringify([...mine, message]));
      return message;
    },
    onSuccess: (message) => {
      client.setQueryData<Conversation>(["pilot-conversation", id], (old) =>
        old ? { ...old, messages: [...old.messages, message] } : old,
      );
      void client.invalidateQueries({ queryKey: ["pilot-inbox"] });
    },
  });
  return { person, query, send };
}

export function timeLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString())
    return d.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });
  const diff = (now.getTime() - d.getTime()) / 86_400_000;
  if (diff < 2) return "Dün";
  return d.toLocaleDateString("tr-TR", { day: "numeric", month: "short" });
}
