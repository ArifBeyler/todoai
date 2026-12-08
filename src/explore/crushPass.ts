// "Geç" on a Crush suggestion: hides that card on this phone only. Nothing is
// sent to the server and the other person is neither blocked nor told.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

type State = {
  /** Card keys passed per account id. Keys are per-viewer hashes, not user ids. */
  passed: Record<string, string[]>;
  pass: (owner: string, cardKey: string) => void;
};

export const useCrushPassStore = create<State>()(
  persist(
    (set) => ({
      passed: {},
      pass: (owner, cardKey) =>
        set((s) => ({
          passed: {
            ...s.passed,
            [owner]: [...(s.passed[owner] ?? []).filter((k) => k !== cardKey), cardKey].slice(-200),
          },
        })),
    }),
    { name: "dayframe-crush-pass", storage: createJSONStorage(() => AsyncStorage) },
  ),
);
