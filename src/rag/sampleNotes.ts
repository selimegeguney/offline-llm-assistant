import { getSetting, listNotes, listSampleNotes, markSampleNote, saveNote, setSetting, updateSampleNote } from '../db/database';
import type { Lang } from '../i18n';
import { indexNote } from './rag';

// Demo "persona" notes in each UI language, used for demos, screenshots and
// the RAG evaluation set. The same facts in every language.
type SampleNote = { title: string; body: string };

export const SAMPLE_NOTES: Record<Lang, SampleNote[]> = {
  en: [
    {
      title: 'Project meeting – Nov 12',
      body:
        'The first version of the mobile app will be released at the end of December. Ayşe is responsible for UI design, ' +
        'Mehmet for backend integration and Can for testing. The budget was approved at 40,000 TL. The next meeting is on ' +
        'Tuesday, Nov 19 at 14:00. Open issues: notification infrastructure and the user feedback form.',
    },
    {
      title: 'Doctor’s appointment',
      body:
        'Dr. Yılmaz said my blood test results are normal, only vitamin D is low. He recommended 1000 IU of vitamin D daily. ' +
        'Follow-up appointment in 3 months. Buy the vitamins at the pharmacy.',
    },
    {
      title: 'Meeting with thesis supervisor',
      body:
        'My supervisor asked me to cover quantization methods (GPTQ, AWQ, GGUF k-quants) in more depth in the literature review. ' +
        'The experiments chapter should include at least 3 model families and 2 quantization levels. Interim report due on Dec 15.',
    },
    {
      title: 'Shopping list',
      body: 'Milk, eggs, whole-wheat bread, tomatoes, cheese, coffee, detergent. Buy them at the supermarket on the weekend.',
    },
    {
      title: 'Book recommendations',
      body:
        'My friend Elif recommended these books: "Sapiens" (Yuval Noah Harari), "Atomic Habits" (James Clear) and ' +
        '"Madonna in a Fur Coat" (Sabahattin Ali). I will start with Atomic Habits.',
    },
  ],
  pl: [
    {
      title: 'Spotkanie projektowe – 12 listopada',
      body:
        'Pierwsza wersja aplikacji mobilnej zostanie wydana pod koniec grudnia. Ayşe odpowiada za projekt interfejsu, ' +
        'Mehmet za integrację backendu, a Can za testy. Budżet zatwierdzono na 40 000 TL. Następne spotkanie we wtorek ' +
        '19 listopada o 14:00. Otwarte kwestie: infrastruktura powiadomień i formularz opinii użytkowników.',
    },
    {
      title: 'Wizyta u lekarza',
      body:
        'Dr Yılmaz powiedział, że wyniki badań krwi są w normie, tylko witamina D jest za niska. Zalecił 1000 IU witaminy D ' +
        'dziennie. Wizyta kontrolna za 3 miesiące. Kupić witaminy w aptece.',
    },
    {
      title: 'Spotkanie z promotorem',
      body:
        'Promotor poprosił, żebym w przeglądzie literatury szerzej opisał metody kwantyzacji (GPTQ, AWQ, GGUF k-quants). ' +
        'W rozdziale z eksperymentami powinny być co najmniej 3 rodziny modeli i 2 poziomy kwantyzacji. Raport częściowy do 15 grudnia.',
    },
    {
      title: 'Lista zakupów',
      body: 'Mleko, jajka, chleb pełnoziarnisty, pomidory, ser, kawa, proszek do prania. Kupić w weekend w supermarkecie.',
    },
    {
      title: 'Polecane książki',
      body:
        'Moja przyjaciółka Elif poleciła mi te książki: „Sapiens” (Yuval Noah Harari), „Atomowe nawyki” (James Clear) ' +
        'i „Madonna w futrze” (Sabahattin Ali). Zacznę od „Atomowych nawyków”.',
    },
  ],
  tr: [
    {
      title: 'Proje toplantısı – 12 Kasım',
      body:
        'Mobil uygulamanın ilk sürümü Aralık sonunda yayınlanacak. Ayşe arayüz tasarımından, Mehmet backend entegrasyonundan, ' +
        'Can test sürecinden sorumlu. Bütçe 40.000 TL olarak onaylandı. Bir sonraki toplantı 19 Kasım Salı 14:00. ' +
        'Açık konular: bildirim altyapısı ve kullanıcı geri bildirim formu.',
    },
    {
      title: 'Doktor randevusu notları',
      body:
        'Dr. Yılmaz kan tahlili sonuçlarının normal olduğunu söyledi, sadece D vitamini düşük. Günde 1000 IU D vitamini önerdi. ' +
        'Kontrol randevusu 3 ay sonra. Eczaneden vitamin alınacak.',
    },
    {
      title: 'Tez danışmanı görüşmesi',
      body:
        'Danışman literatür taramasında quantization yöntemlerine (GPTQ, AWQ, GGUF k-quant) daha fazla yer vermemi istedi. ' +
        'Deney bölümünde en az 3 model ailesi ve 2 quantization seviyesi olmalı. Ara rapor teslim tarihi 15 Aralık.',
    },
    {
      title: 'Alışveriş listesi',
      body: 'Süt, yumurta, tam buğday ekmeği, domates, peynir, kahve, deterjan. Hafta sonu marketten alınacak.',
    },
    {
      title: 'Kitap önerileri',
      body:
        'Arkadaşım Elif şu kitapları önerdi: "Sapiens" (Yuval Noah Harari), "Atomik Alışkanlıklar" (James Clear) ve ' +
        '"Kürk Mantolu Madonna" (Sabahattin Ali). Önce Atomik Alışkanlıklar ile başlayacağım.',
    },
  ],
};

// ---------- Keeping demo notes in the app language ----------

const listeners = new Set<() => void>();
/** Subscribe to demo-note rewrites; returns an unsubscribe function. */
export function onSampleNotesChanged(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

const keyOf = (i: number) => `sample:${i}`;
const indexOfKey = (key: string) => Number(key.split(':')[1]);

/** Inserts the demo notes in the given language, tagged so they can be re-translated later. */
export async function addSampleNotes(lang: Lang) {
  for (const [i, n] of SAMPLE_NOTES[lang].entries()) {
    await indexNote(saveNote({ ...n, sampleKey: keyOf(i) }));
  }
}

/**
 * One-time migration: tags demo notes created before sample keys existed.
 * Matched by title plus the opening of the body, so older wording of the same
 * demo note is still recognised. Runs only once, so a note the user edits later
 * (which clears its key) is never picked up again.
 */
function adoptLegacySamples() {
  if (getSetting('samples_migrated')) return;
  setSetting('samples_migrated', '1');
  const head = (s: string) => s.slice(0, 40);
  for (const note of listNotes()) {
    if (note.sample_key) continue;
    for (const notes of Object.values(SAMPLE_NOTES)) {
      const i = notes.findIndex((s) => s.title === note.title && head(s.body) === head(note.body));
      if (i >= 0) {
        markSampleNote(note.id, keyOf(i));
        break;
      }
    }
  }
}

/**
 * Rewrites every untouched demo note in `lang` and re-indexes it so RAG search
 * works in the new language. User-written or user-edited notes are never changed.
 * Returns how many notes were rewritten.
 */
export async function syncSampleNotes(lang: Lang): Promise<number> {
  adoptLegacySamples();
  let changed = 0;
  for (const note of listSampleNotes()) {
    const target = SAMPLE_NOTES[lang][indexOfKey(note.sample_key!)];
    if (!target || (target.title === note.title && target.body === note.body)) continue;
    updateSampleNote(note.id, target.title, target.body);
    await indexNote(note.id);
    changed++;
  }
  if (changed) listeners.forEach((fn) => fn());
  return changed;
}
