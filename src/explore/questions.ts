import { englishQuestions, englishTopics } from "./choiceQuestions.en";
import openQuestions from "./openQuestions.en.json";
import archive from "./questionArchive.json";

export type Prompt = { id: string; topic: string; text: string; choices?: string[] };

// Interleave the topics so consecutive cards explore different interests.
const topics = new Map<string, Prompt[]>();
for (const prompt of archive) {
  const group = topics.get(prompt.topic);
  if (group) group.push(prompt);
  else topics.set(prompt.topic, [prompt]);
}
const groups = Array.from(topics.values());
export const PROMPTS: Prompt[] = [];
for (let row = 0; row < Math.max(...groups.map(group => group.length)); row++) {
  for (const group of groups) {
    if (group[row]) PROMPTS.push(group[row]);
  }
}

export const preferencePrompts = PROMPTS.filter(prompt => prompt.choices);

export const crushQuestionGoal = 10;

export function crushProgress(answers: Record<string, number>) {
  const answered = preferencePrompts.filter(prompt => answers[prompt.id] !== undefined);
  return {
    count: Math.min(answered.length, crushQuestionGoal),
    next: preferencePrompts.find(prompt => answers[prompt.id] === undefined),
  };
}

export function localizedPrompt(prompt: Prompt, language: string): Prompt {
  if (!language.toLowerCase().startsWith("en")) return prompt;
  const translated = englishQuestions[prompt.id];
  if (!translated) {
    const text = (openQuestions as Record<string, string>)[prompt.id];
    return { ...prompt, text: text ?? prompt.text, topic: englishTopics[prompt.topic] ?? prompt.topic };
  }
  const [text, ...choices] = translated;
  return { ...prompt, text, topic: englishTopics[prompt.topic], choices };
}

/** Local calendar day as YYYY-MM-DD (answers are saved per day). */
export function dayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function dayNumber(date: Date): number {
  return Math.floor(
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000,
  );
}

/** Three daily cards. Returning to the feed keeps the same questions. */
export function promptForDay(slot: number, date = new Date()): Prompt {
  const index = dayNumber(date) * 3 + slot;
  return PROMPTS[((index % PROMPTS.length) + PROMPTS.length) % PROMPTS.length];
}

export const ANSWER_MAX = 140;
