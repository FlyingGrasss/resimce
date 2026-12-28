import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOccurrences } from "../src/lib/emoji.ts";
import { translateWithPredictions } from "../src/lib/project-model.ts";

/** The plain text when the model gives every emoji the same sense. */
function plain(text: string, sense = "nesne", probability = 0.9): string {
  const predictions = parseOccurrences(text).map(({ ordinal }) => ({ ordinal, sense, probabilities: [probability] }));
  return translateWithPredictions(text, [predictions], "test").lines[0]!.text;
}

test("an emoji that replaces a word gives the word", () => {
  for (const [text, expected] of [
    ["Bu akşam 🍕 yiyip 🎬 izleyelim mi?", "Bu akşam (pizza) yiyip (film) izleyelim mi?"],
    ["BU AKŞAM 🍕 YİYELİM Mİ?", "BU AKŞAM (pizza) YİYELİM Mİ?"],
    ["Yarın 🍕 ve 🍔 yiyelim", "Yarın (pizza) ve (hamburger) yiyelim"],
    ["Bugün 🍕🍕 yedik", "Bugün (pizza) yedik"],
    ["Dün 🍕'yı yedim", "Dün (pizza)'yı yedim"],
    ["Evde ☕ var mı?", "Evde (kahve) var mı?"],
    ["Akşam 🍕 mi yesek?", "Akşam (pizza) mi yesek?"],
    ["Okula 🚗 ile geldim", "Okula (araba) ile geldim"],
    ["Bir ☕ içer misin?", "Bir (kahve) içer misin?"],
    ["Her gün 📚 okurum", "Her gün (kitap) okurum"],
    ["Yarın ⚽ oynayacağız", "Yarın (futbol) oynayacağız"],
  ] as const) {
    assert.equal(plain(text), expected);
  }
});

test("an emoji that only decorates gives no word", () => {
  for (const [text, expected] of [
    ["Yarın denize gidiyoruz 🏖️", "Yarın denize gidiyoruz"],
    ["Pizza 🍕 yiyelim mi?", "Pizza yiyelim mi?"],
    ["Kitabı bitirdim 📚 okumak güzel", "Kitabı bitirdim okumak güzel"],
    ["Çay ☕ içelim", "Çay içelim"],
    ["Akşam yemeği hazır 🍕", "Akşam yemeği hazır"],
    ["Yola çıktık 🚗 çok heyecanlıyım", "Yola çıktık çok heyecanlıyım"],
    ["Yola çıktık 🚗 yeni şarkılar açtık", "Yola çıktık yeni şarkılar açtık"],
    ["Yola çıktık 🚗 alt yoldan geliyoruz", "Yola çıktık alt yoldan geliyoruz"],
  ] as const) {
    assert.equal(plain(text), expected);
  }
});

test("the word is written only for a certain object sense", () => {
  assert.equal(plain("Bana 🌹 verdi", "sevgi"), "Bana (sevgiyle) verdi");
  assert.equal(plain("Bana 🌹 verdi", "nesne", 0.3), "Bana verdi");
  assert.equal(plain("Bana 🌹 verdi"), "Bana (gül) verdi");
});
