// Question cards in the Keşfet feed: "bazen fotoğraf yerine sorular çıkabilir".
// Borrowed from İçini Dök's short written answers: text only, no photos.
// Prompts rotate deterministically by local day; answers from the pilot
// people are fictional samples.

export type Prompt = {
  id: string;
  text: string;
  /** Sample answers keyed by person id (src/explore/people.ts). */
  answers: Record<string, string>;
};

export const PROMPTS: Prompt[] = [
  {
    id: "guldurdu",
    text: "Bugün seni en çok ne güldürdü?",
    answers: {
      deniz: "Köpeğim martıyla bakışma yarışına girdi, kaybetti.",
      ece: "Kitapçıdaki kedinin kasaya oturup bana bakması.",
      mert: "Bisikletin zili kendi kendine çaldı, herkes döndü baktı.",
    },
  },
  {
    id: "kucuk-zafer",
    text: "Bugünün küçük zaferi neydi?",
    answers: {
      ece: "Ertelediğim maili sonunda gönderdim.",
      mert: "Sabah alarmı ilk çalışta kapattım ve kalktım.",
      deniz: "Bitkilerin hepsini suladım, hiçbirini unutmadım.",
    },
  },
  {
    id: "sakin-kose",
    text: "Kadıköy’de en sevdiğin sakin köşe neresi?",
    answers: {
      mert: "Yoğurtçu Parkı’nın arka bankları, öğleden sonra.",
      deniz: "Moda sahilinin feneri gören kısmı.",
      ece: "Osmanağa’da küçük bir sahaf, adını söylemem.",
    },
  },
  {
    id: "sarki",
    text: "Bu hafta tekrar tekrar dinlediğin şarkı?",
    answers: {
      ece: "Eski bir plaktan çıkan, adı silinmiş bir tango.",
      deniz: "Yürürken hep aynı lo-fi listesi.",
      mert: "Bir arkadaşın önerdiği Anadolu rock şarkısı.",
    },
  },
  {
    id: "yarin",
    text: "Yarın kendine hangi küçük iyiliği yapacaksın?",
    answers: {
      deniz: "Telefonsuz bir sabah kahvesi.",
      mert: "Erken yatıp kitabımı bitirmek.",
      ece: "Vapurda cam kenarına oturmak.",
    },
  },
  {
    id: "son-tesekkur",
    text: "En son kime teşekkür ettin?",
    answers: {
      mert: "Kedilere mama bırakan bakkal amcaya.",
      ece: "Bana kitap öneren komşuma.",
      deniz: "Köpeğime, beni yürüyüşe çıkardığı için.",
    },
  },
  {
    id: "koku",
    text: "Bugün aklında kalan bir koku?",
    answers: {
      ece: "Fırından yeni çıkmış simit.",
      deniz: "Yağmurdan sonra sahil.",
      mert: "Parkta biçilmiş çim.",
    },
  },
  {
    id: "erteleme",
    text: "Ertelediğin ama aslında 5 dakika sürecek iş ne?",
    answers: {
      deniz: "Bisikletin lastiğini şişirmek.",
      mert: "Bir arkadaşa doğum günü mesajı yazmak.",
      ece: "Masamı toplamak.",
    },
  },
];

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

/**
 * The `slot`-th prompt of the day. Stride 3 is coprime with 8, so the first
 * eight slots of a day are all different and each day starts somewhere new.
 */
export function promptForDay(slot: number, date = new Date()): Prompt {
  const n = PROMPTS.length;
  const i = (((dayNumber(date) + slot * 3) % n) + n) % n;
  return PROMPTS[i];
}

/** 1–3 sample answers, varied per prompt and slot, deterministic. */
export function sampleAnswersFor(
  prompt: Prompt,
  slot: number,
): { personId: string; text: string }[] {
  const entries = Object.entries(prompt.answers);
  const count = 1 + ((PROMPTS.indexOf(prompt) + slot) % 3);
  return entries
    .slice(0, count)
    .map(([personId, text]) => ({ personId, text }));
}

export const ANSWER_MAX = 140;
