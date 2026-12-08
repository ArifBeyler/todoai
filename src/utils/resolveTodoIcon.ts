import {
  Barbell,
  BookOpen,
  Briefcase,
  Heartbeat,
  Target,
  type Icon,
} from "phosphor-react-native";
import {
  CATEGORY_ICON_MAP,
  DEFAULT_ICON_ENTRY,
  KEYWORD_RULES,
} from "@/src/constants/todoIcons";

/** Icons the user can pick explicitly in the manual task form. */
export type ManualTodoIcon = "barbell" | "briefcase" | "book" | "heartbeat" | "target";

export type ManualTodoIconEntry = {
  Icon: Icon;
  color: string;
  category: string;
};

export const MANUAL_TODO_ICONS: Record<ManualTodoIcon, ManualTodoIconEntry> = {
  barbell: { Icon: Barbell, color: CATEGORY_ICON_MAP.sports.color, category: "sports" },
  briefcase: { Icon: Briefcase, color: CATEGORY_ICON_MAP.work.color, category: "work" },
  book: { Icon: BookOpen, color: CATEGORY_ICON_MAP.education.color, category: "education" },
  heartbeat: { Icon: Heartbeat, color: CATEGORY_ICON_MAP.health.color, category: "health" },
  target: { Icon: Target, color: CATEGORY_ICON_MAP.other.color, category: "other" },
};

/** Guards persisted/untrusted values so unknown keys fall back to the keyword algorithm. */
export const isManualTodoIcon = (value: unknown): value is ManualTodoIcon =>
  typeof value === "string" && Object.prototype.hasOwnProperty.call(MANUAL_TODO_ICONS, value);

type ResolvedIcon = {
  Icon: Icon;
  color: string;
  category: string;
  source: "manual" | "keyword" | "category" | "default";
};

const normalize = (text: string): string =>
  text
    .replace(/İ/gi, "i")
    .replace(/I/g, "ı")
    .toLowerCase()
    .trim();

export const resolveTodoIcon = (
  title: string,
  category: string,
  manualIcon?: ManualTodoIcon | null,
): ResolvedIcon => {
  // An explicit user choice always beats keyword guessing.
  if (isManualTodoIcon(manualIcon)) {
    const entry = MANUAL_TODO_ICONS[manualIcon];
    return { Icon: entry.Icon, color: entry.color, category: entry.category, source: "manual" };
  }

  const normalizedTitle = normalize(title);

  for (const rule of KEYWORD_RULES) {
    for (const keyword of rule.keywords) {
      if (normalizedTitle.includes(normalize(keyword))) {
        return { Icon: rule.icon, color: rule.color, category: rule.category, source: "keyword" };
      }
    }
  }

  const categoryEntry = CATEGORY_ICON_MAP[category];
  if (categoryEntry) {
    return { Icon: categoryEntry.icon, color: categoryEntry.color, category, source: "category" };
  }

  return {
    Icon: DEFAULT_ICON_ENTRY.icon,
    color: DEFAULT_ICON_ENTRY.color,
    category: "other",
    source: "default",
  };
};
