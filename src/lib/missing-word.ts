/**
 * Finds the word that an emoji replaces, as in "Bu akşam 🍕 yiyelim mi?". The
 * models only choose a sense, so the noun comes from this hand-written list.
 * An emoji that only decorates ("Yarın denize gidiyoruz 🏖️") gets no word.
 */
import type { Occurrence } from "./contracts.ts";

/**
 * The first word is written into the sentence. If any word of the entry is
 * already in the line, the emoji repeats it and nothing is written.
 */
const NOUN_LIST = `
🍕 pizza
🍔 hamburger, burger
🍟 patates kızartması, patates
🌭 sosisli sandviç, sosisli
🥪 sandviç, tost
🌮 tako
🌯 dürüm
🥙 dürüm, döner
🧆 falafel
🍗 tavuk
🍖 et
🥩 et, biftek
🍳 yumurta, omlet
🥚 yumurta
🥗 salata
🍲 yemek, çorba
🥘 yemek
🍽️ yemek
🍝 makarna, spagetti
🍜 erişte, noodle
🍚 pilav, pirinç
🍣 suşi
🥟 mantı
🍞 ekmek
🥖 ekmek
🥐 kruvasan
🥯 simit
🥞 krep, pankek
🧇 waffle
🧀 peynir
🍿 patlamış mısır, mısır
🌽 mısır
🍎 elma
🍏 elma
🍐 armut
🍊 mandalina, portakal
🍋 limon
🍌 muz
🍉 karpuz
🍈 kavun
🍇 üzüm
🍓 çilek
🍒 kiraz
🍑 şeftali
🥝 kivi
🍍 ananas
🥭 mango
🍅 domates
🥒 salatalık
🥕 havuç
🥔 patates
🍆 patlıcan
🥦 brokoli
🍦 dondurma
🍨 dondurma
🍧 dondurma
🍩 donut
🍪 kurabiye
🎂 pasta
🍰 pasta, kek
🧁 kek
🍫 çikolata
🍬 şeker
🍭 lolipop, şeker
🍯 bal
🥛 süt
☕ kahve, çay
🍵 çay
🧋 bubble tea
🧃 meyve suyu
🥤 içecek, kola
🎬 film, sinema
🎥 film, video
📺 televizyon, dizi
📻 radyo
🎵 müzik, şarkı
🎶 müzik, şarkı
🎸 gitar
🎹 piyano, org
🎻 keman
🥁 davul, bateri
🎷 saksafon
🎺 trompet
📚 kitap
📖 kitap
📕 kitap
📗 kitap
📘 kitap
📙 kitap
📰 gazete
🎮 oyun
⚽ futbol, top, maç
🏀 basketbol, basket, top, maç
🏐 voleybol, top, maç
🎾 tenis
🏓 masa tenisi, tenis, pinpon
🏸 badminton
🎳 bovling, bowling
🎱 bilardo
♟️ satranç
🧩 yapboz
🚗 araba
🚙 araba
🚕 taksi
🚌 otobüs
🚆 tren
🚇 metro
🚊 tramvay
🚲 bisiklet
🏍️ motosiklet, motor
🛵 motosiklet, motor
✈️ uçak
🚢 gemi
⛴️ feribot, vapur
📱 telefon
💻 bilgisayar
📷 fotoğraf, kamera
📸 fotoğraf, kamera
🎁 hediye
🎫 bilet
🎟️ bilet
🎈 balon
💐 çiçek, buket
🌹 gül, çiçek
🌷 lale, çiçek
👕 tişört
👖 pantolon, kot
👗 elbise
🧥 mont, kaban
👟 ayakkabı
👞 ayakkabı
🧦 çorap
🧤 eldiven
🧣 atkı
👓 gözlük
🕶️ güneş gözlüğü, gözlük
🎒 çanta
👜 çanta
☂️ şemsiye
☔ şemsiye
💊 ilaç, hap
🔑 anahtar
✏️ kalem
🖊️ kalem
`;

const key = (glyph: string) => glyph.replaceAll("\uFE0F", "");

const NOUNS = new Map(
  NOUN_LIST.trim()
    .split("\n")
    .map((row) => {
      const space = row.indexOf(" ");
      return [key(row.slice(0, space)), row.slice(space + 1).split(", ")] as const;
    }),
);

/** Stands for an emoji while the words around it are read. */
const MARK = "\uFFFC";

/** Verbs that take an object without a case ending: "pizza ye", "film izle". */
const VERB =
  "(?:ye|yi|iç|iste|al|yap|izle|seyre[td]|oku|oyna|söyle|ver|getir|çal|dinle|çek|giy|sür|pişir|ısmarla|hazırla|kullan|tak|sat)";

/** How such a verb goes on. It keeps "alt", "alarm" and "yeni" from counting as verbs. */
const VERB_ENDING =
  "(?:[dt][ıiuü]|[ıiuü]?yor|m[aeıiuü]|s[ae]|y?[ae]l[ıi]m|y?[ıiuü]p|y?[ae]c[ae]|y?[ae]bil|y?[ae]r?ek|y?[ıiuü]n|[ıiuü]?r(?:[ıiuü]|s|l|k|m)?|er(?:i[mz]|sin|ler|ken|se)?(?!\\p{L}))";

/** "🍕 mi", "🍕 var", "🚗 ile": these words need a noun before them. */
const AFTER_NOUN = "(?:m[ıiuü](?:y[ıiuüdsm]\\p{L}*|s[ıiuü]n\\p{L}*)?|var|yok|ile|için|gibi)(?!\\p{L})";

const STANDS_IN = new RegExp(
  // Other emojis may come between, also as a list: "🍕 ve 🍔 yiyelim".
  `^(?:\\s*(?:,|(?:ve|veya|ya da|ile)(?=\\s))?\\s*${MARK})*` +
    // A case ending is written after an apostrophe: "🍕'yı yedim".
    `(?:['’]\\p{L}|\\s*(?:bile\\s+|da\\s+|de\\s+)?(?:${VERB}${VERB_ENDING}|${AFTER_NOUN}))`,
  "u",
);

function mentions(line: string, word: string): boolean {
  // "kitap" becomes "kitabı", so the last letter is left out when it can change.
  const stem = word.length > 3 ? word.replace(/[pçtk]$/u, "") : word;
  const ending = word.length < 3 ? "(?!\\p{L})" : "";
  return new RegExp(`(?<!\\p{L})${stem}${ending}`, "u").test(line);
}

/** The noun that `found[index]` replaces in `body`, or "" if no word is missing. */
export function missingWord(body: string, found: Occurrence[], index: number): string {
  const occurrence = found[index]!;
  const nouns = NOUNS.get(key(occurrence.glyph));
  if (!nouns) return "";

  let after = "";
  let end = occurrence.end;
  for (const next of found.slice(index + 1)) {
    after += body.slice(end, next.start) + MARK;
    end = next.end;
  }
  after = (after + body.slice(end)).toLocaleLowerCase("tr");
  if (!STANDS_IN.test(after)) return "";

  const line = body.toLocaleLowerCase("tr");
  return nouns.some((noun) => mentions(line, noun)) ? "" : nouns[0]!;
}
