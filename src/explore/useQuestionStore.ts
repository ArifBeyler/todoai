// The user's own written answers to Keşfet question cards (text only).
// Pilot: answers stay on this device; nothing is sent anywhere.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { ANSWER_MAX } from "./questions";

export type QuestionAnswer = {
  promptId: string;
  /** Local day the prompt was shown, YYYY-MM-DD. */
  day: string;
  text: string;
  answeredAt: string;
};

type QuestionState = {
  /** New answers include the owner in the key. Legacy unowned answers stay private. */
  answers: Record<string, QuestionAnswer>;
  answer: (owner: string, promptId: string, day: string, text: string) => void;
  clearAnswer: (owner: string, promptId: string, day: string) => void;
};

const KEEP = 60;
const answerKey = (owner: string, promptId: string, day: string) => `${owner}:${day}:${promptId}`;

export const useQuestionStore = create<QuestionState>()(
  persist(
    (set) => ({
      answers: {},
      answer: (owner, promptId, day, raw) => {
        const text = raw.trim().slice(0, ANSWER_MAX);
        if (!text) return;
        set((s) => {
          const next: Record<string, QuestionAnswer> = {
            ...s.answers,
            [answerKey(owner, promptId, day)]: {
              promptId,
              day,
              text,
              answeredAt: new Date().toISOString(),
            },
          };
          // Keep the newest answers only.
          const keys = Object.keys(next).filter(key => key.startsWith(`${owner}:`)).sort().reverse();
          for (const k of keys.slice(KEEP)) delete next[k];
          return { answers: next };
        });
      },
      clearAnswer: (owner, promptId, day) =>
        set((s) => {
          const next = { ...s.answers };
          delete next[answerKey(owner, promptId, day)];
          return { answers: next };
        }),
    }),
    {
      name: "dayframe-questions",
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
    },
  ),
);

export function useMyAnswer(owner: string, promptId: string, day: string): QuestionAnswer | undefined {
  return useQuestionStore((s) => s.answers[answerKey(owner, promptId, day)]);
}
