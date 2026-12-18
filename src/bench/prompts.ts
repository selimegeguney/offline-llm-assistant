// Fixed prompt set for the performance benchmark.
// Every prompt exists in English, Polish and Turkish so language effects
// (tokenizer efficiency, speed, answer quality) can be compared.
// Categories mirror the assistant's real tasks.

export type BenchLang = 'en' | 'pl' | 'tr';

export type BenchPrompt = {
  id: string;
  category: 'qa' | 'summarize' | 'reasoning' | 'instruction' | 'long_context';
  lang: BenchLang;
  text: string;
};

export const BENCH_LANGS: { code: BenchLang; label: string }[] = [
  { code: 'en', label: '🇬🇧 English' },
  { code: 'pl', label: '🇵🇱 Polski' },
  { code: 'tr', label: '🇹🇷 Türkçe' },
];

const NOTE = {
  en:
    'Meeting note (Nov 12): The project team decided to release the first version of the mobile app at the end of December. ' +
    'Ayşe will lead UI design, Mehmet backend integration, and Can the testing process. The budget was approved at 40,000 TL. ' +
    'The next meeting will be on Tuesday Nov 19 at 14:00. Open issues: notification infrastructure and user feedback form.',
  pl:
    'Notatka ze spotkania (12 listopada): Zespół projektowy zdecydował, że pierwsza wersja aplikacji mobilnej ukaże się pod koniec grudnia. ' +
    'Ayşe odpowiada za projekt interfejsu, Mehmet za integrację backendu, a Can za proces testowania. Budżet zatwierdzono na 40 000 TL. ' +
    'Następne spotkanie odbędzie się we wtorek 19 listopada o 14:00. Otwarte kwestie: infrastruktura powiadomień i formularz opinii użytkowników.',
  tr:
    'Toplantı notu (12 Kasım): Proje ekibi mobil uygulamanın ilk sürümünü Aralık sonunda yayınlamaya karar verdi. ' +
    'Ayşe arayüz tasarımını, Mehmet backend entegrasyonunu, Can ise test sürecini yürütecek. Bütçe 40.000 TL olarak onaylandı. ' +
    'Bir sonraki toplantı 19 Kasım Salı saat 14:00’te yapılacak. Açık konular: bildirim altyapısı ve kullanıcı geri bildirim formu.',
};

type Texts = Record<BenchLang, string>;

const PROMPTS: { id: string; category: BenchPrompt['category']; text: Texts }[] = [
  {
    id: 'qa-1',
    category: 'qa',
    text: {
      en: 'What is the capital of Turkey? Answer in one sentence.',
      pl: 'Jaka jest stolica Turcji? Odpowiedz jednym zdaniem.',
      tr: 'Türkiye’nin başkenti neresidir? Tek cümleyle cevap ver.',
    },
  },
  {
    id: 'qa-2',
    category: 'qa',
    text: {
      en: 'What is photosynthesis? Explain in two sentences.',
      pl: 'Czym jest fotosynteza? Wyjaśnij w dwóch zdaniach.',
      tr: 'Fotosentez nedir? İki cümleyle açıkla.',
    },
  },
  {
    id: 'sum-1',
    category: 'summarize',
    text: {
      en: `Summarize the following note in three bullet points:\n${NOTE.en}`,
      pl: `Streść poniższą notatkę w trzech punktach:\n${NOTE.pl}`,
      tr: `Aşağıdaki notu üç madde halinde özetle:\n${NOTE.tr}`,
    },
  },
  {
    id: 'reason-1',
    category: 'reasoning',
    text: {
      en: 'Ali has 3 apples, buys 2 more, then gives half to a friend. How many are left? Think step by step.',
      pl: 'Ali ma 3 jabłka, kupuje jeszcze 2, a potem oddaje połowę przyjacielowi. Ile mu zostało? Myśl krok po kroku.',
      tr: 'Ali’nin 3 elması var, 2 tane daha alıyor ve sonra yarısını arkadaşına veriyor. Kaç elması kalır? Adım adım düşün.',
    },
  },
  {
    id: 'instr-1',
    category: 'instruction',
    text: {
      en: 'Write a short, friendly reminder for 3 tasks tomorrow morning: groceries, gym, email.',
      pl: 'Napisz krótkie, przyjazne przypomnienie o 3 zadaniach na jutro rano: zakupy, siłownia, e-mail.',
      tr: 'Yarın sabah yapmam gereken 3 işi hatırlatan kısa ve nazik bir hatırlatma mesajı yaz: market, spor, e-posta.',
    },
  },
  {
    id: 'long-1',
    category: 'long_context',
    text: {
      en: `${NOTE.en}\n${NOTE.en}\n${NOTE.en}\nAccording to these notes, when is the next meeting and what is the budget?`,
      pl: `${NOTE.pl}\n${NOTE.pl}\n${NOTE.pl}\nWedług tych notatek: kiedy jest następne spotkanie i jaki jest budżet?`,
      tr: `${NOTE.tr}\n${NOTE.tr}\n${NOTE.tr}\nBu notlara göre bir sonraki toplantı ne zaman ve bütçe ne kadar?`,
    },
  },
];

export const BENCH_PROMPTS: BenchPrompt[] = PROMPTS.flatMap((p) =>
  (Object.keys(p.text) as BenchLang[]).map((lang) => ({ id: p.id, category: p.category, lang, text: p.text[lang] })),
);
