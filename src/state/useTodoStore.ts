import { uiText } from "@/src/i18n/uiCopy";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { persist, createJSONStorage } from "zustand/middleware";
import { create } from "zustand";
import { buildVisualPrompt } from "@utils/promptBuilder";
import { generateVisual } from "@services/falService";
import { useSessionStore } from "./useSessionStore";
import type { ManualTodoIcon } from "@/src/utils/resolveTodoIcon";
export type TodoItemModel = {
  id: string;
  title: string;
  category: string;
  priority: "low" | "medium" | "high";
  recurrence: "once" | "daily" | "weekly" | "weekend" | "weekdays";
  isCompleted: boolean;
  completedAt?: string;
  createdAt: string;
  /** Icon the user explicitly picked; absent on older/auto-parsed todos. */
  manualIcon?: ManualTodoIcon;
  /** Hex tint the user picked in the manual form. */
  color?: string;
};
export type VisualModel = {
  id: string;
  imageUrl: string;
  styleUsed: string;
  promptUsed: string;
  todoIds: string[];
  createdAt: string;
};
type AddTodoPayload = {
  title: string;
  category: string;
  priority: "low" | "medium" | "high";
  recurrence: "once" | "daily" | "weekly" | "weekend" | "weekdays";
  manualIcon?: ManualTodoIcon;
  color?: string;
};
type TodoState = {
  todos: TodoItemModel[];
  visuals: VisualModel[];
  latestVisual: VisualModel | null;
  isGenerating: boolean;
  generationError: string | null;
  /** Returns the new todo's id. */
  addTodo: (payload: AddTodoPayload) => string;
  removeTodo: (id: string) => void;
  updateTodo: (id: string, patch: Partial<TodoItemModel>) => void;
  toggleTodo: (id: string) => void;
  clearGenerationError: () => void;
  generateVisualForTodo: (id: string) => Promise<void>;
};
const randomId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
export const useTodoStore = create<TodoState>()(
  persist(
    (set, get) => ({
      todos: [],
      visuals: [],
      latestVisual: null,
      isGenerating: false,
      generationError: null,
      addTodo: (payload) => {
        const id = randomId();
        set((state) => ({
          todos: [
            {
              id,
              title: payload.title,
              category: payload.category,
              priority: payload.priority,
              recurrence: payload.recurrence,
              // Only written when set, so auto-created todos keep their old shape.
              ...(payload.manualIcon ? { manualIcon: payload.manualIcon } : {}),
              ...(payload.color ? { color: payload.color } : {}),
              isCompleted: false,
              createdAt: new Date().toISOString(),
            },
            ...state.todos,
          ],
        }));
        return id;
      },
      removeTodo: (id) =>
        set((state) => ({
          todos: state.todos.filter((item) => item.id !== id),
        })),
      updateTodo: (id, patch) =>
        set((state) => ({
          todos: state.todos.map((item) =>
            item.id === id ? { ...item, ...patch } : item,
          ),
        })),
      toggleTodo: (id) =>
        set((state) => ({
          todos: state.todos.map((item) =>
            item.id === id ? { ...item, isCompleted: !item.isCompleted, completedAt: item.isCompleted ? undefined : new Date().toISOString() } : item,
          ),
        })),
      clearGenerationError: () => set({ generationError: null }),
      generateVisualForTodo: async (id) => {
        const todo = get().todos.find((item) => item.id === id);
        if (!todo) return;
        const { stylePreference, profilePhoto, profileName } =
          useSessionStore.getState();
        const prompt = buildVisualPrompt({
          todos: [todo.title],
          style: stylePreference,
          userName: profileName,
        });
        try {
          set({ isGenerating: true, generationError: null });
          const imageUrl = await generateVisual({
            prompt,
            style: stylePreference,
            profilePhoto,
            todoIds: [todo.id],
            jobType: "daily_scene",
          });
          if (!get().todos.some(item => item.id === id)) return;
          const visual: VisualModel = {
            id: randomId(),
            imageUrl,
            styleUsed: stylePreference,
            promptUsed: prompt,
            todoIds: [todo.id],
            createdAt: new Date().toISOString(),
          };
          set((state) => ({
            visuals: [visual, ...state.visuals],
            latestVisual: visual,
            isGenerating: false,
          }));
        } catch (_error) {
          if (!get().todos.some(item => item.id === id)) return;
          set({
            isGenerating: false,
            generationError: uiText("Gorsel olusturulamadi. Lutfen tekrar deneyin."),
          });
        }
      },
    }),
    {
      name: "dayframe-plans",
      skipHydration: true,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: ({ todos, visuals, latestVisual }) => ({
        todos,
        visuals,
        latestVisual,
      }),
    },
  ),
);
