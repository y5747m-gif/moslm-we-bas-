#!/usr/bin/env node
/**
 * Regenerates every Qur'an verse and hadith bundled with the app, from pinned public
 * sources. Nothing religious is typed by hand: text is copied, checked, then written.
 *
 *   npm run generate:texts
 *
 * Sources (pinned commits):
 *  - Qur'an, Hafs 'an 'Asim, King Fahd Complex Uthmani text, and Pickthall's English
 *    translation (1930): github.com/fawazahmed0/quran-api (Unlicense)
 *  - Surah names, and a second copy of the text used only to cross-check ours:
 *    github.com/risan/quran-json v3.1.2 (CC BY-SA 4.0)
 *  - Hadith (an-Nawawi's Forty, al-Bukhari, at-Tirmidhi, Abu Dawud):
 *    github.com/fawazahmed0/hadith-api (Unlicense)
 *
 * Outputs: public/data/quran/{surahs.json,ar/N.json,en/N.json}, public/data/nawawi.json,
 * lib/sacredTexts.ts
 */
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const SOURCES = {
  quranApi: ["fawazahmed0/quran-api", "93e6f64925ae76273520d636fcaaf061129f2316"],
  quranJson: ["risan/quran-json", "707ba0f37ddcb59fed06bcbf21c639004e610d26"],
  hadithApi: ["fawazahmed0/hadith-api", "df57907be35291c91ad6a6691180e22ca9920784"],
};

async function source([repo, ref], path) {
  const url = `https://api.github.com/repos/${repo}/contents/${path}?ref=${ref}`;
  const headers = { Accept: "application/vnd.github.raw+json", "User-Agent": "hatsally-texts" };
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return JSON.parse(await response.text());
}

function assert(condition, message) {
  if (!condition) throw new Error(`Religious text check failed: ${message}`);
}

/** Invisible bidi controls some sources carry; they are not part of the text. */
const stripBidi = (s) => s.replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");

/**
 * The Hafs source splits some tanween words in two ("كِرَامࣰ ا" for "كِرَامࣰا").
 * A silent alef/alef maqsura never stands alone, so re-join exactly that shape.
 */
function fixQuranText(text) {
  return stripBidi(text)
    .replace(/\u08F0 (?=[\u0627\u0649][\u06D6-\u06ED]*(?: |$))/g, "\u08F0")
    .replace(/\u08F1 (?=\u0627\u0652(?: |$))/g, "\u08F1")
    .trim();
}

const MARKS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u08D3-\u08FF\u0640\u200C-\u200F]/g;

/** A token that is only marks, or a lone alef, is a piece of a broken word. */
const isFragment = (word) => ["", "\u0627", "\u0649"].includes(word.replace(MARKS, ""));

/**
 * Letters only (no marks, spaces, or alef/ya/hamza variants), to compare two editions.
 * Spaces are ignored because the other edition splits a few words differently.
 */
const skeleton = (s) =>
  s
    .replace(MARKS, "")
    .replace(/[\u0622\u0623\u0625\u0671\u0672\u0673\u0675]/g, "\u0627")
    .replace(/[\u0649\u06CC\u0626]/g, "\u064A")
    .replace(/\u0624/g, "\u0648")
    .replace(/\u0629/g, "\u0647")
    .replace(/\u06A9/g, "\u0643")
    .replace(/[\u0621\s]/g, "");

/** A few surah names in the list source use a grammatical-case spelling. */
const NAME_FIXES = { 34: "سبأ", 76: "الإنسان", 78: "النبأ", 82: "الانفطار", 84: "الانشقاق" };

const writeJson = (path, value) => {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), JSON.stringify(value) + "\n");
};

/* ------------------------------------------------------------------ Qur'an */

const [hafsFile, pickthallFile, info, list] = await Promise.all([
  source(SOURCES.quranApi, "editions/ara-quranuthmanihaf.json"),
  source(SOURCES.quranApi, "editions/eng-mohammedmarmadu.json"),
  source(SOURCES.quranApi, "info.json"),
  source(SOURCES.quranJson, "dist/quran.json"),
]);

const byKey = (file) => new Map(file.quran.map((v) => [`${v.chapter}:${v.verse}`, v.text]));
const hafs = byKey(hafsFile);
const pickthall = byKey(pickthallFile);
assert(hafs.size === 6236 && pickthall.size === 6236, "expected 6236 ayat in both editions");
assert(list.length === 114 && info.chapters.length === 114, "expected 114 surahs");

const verse = (surah, ayah) => {
  const text = hafs.get(`${surah}:${ayah}`);
  assert(text, `missing ${surah}:${ayah}`);
  return fixQuranText(text);
};
const english = (surah, ayah) => stripBidi(pickthall.get(`${surah}:${ayah}`)).trim();

rmSync(join(root, "public/data/quran"), { recursive: true, force: true });
const surahs = list.map((surah, index) => {
  const n = index + 1;
  assert(surah.id === n && surah.total_verses === surah.verses.length, `surah ${n} list`);
  const ar = [];
  const en = [];
  for (let a = 1; a <= surah.total_verses; a += 1) {
    const text = verse(n, a);
    const other = surah.verses[a - 1].text;
    assert(skeleton(text) === skeleton(other), `${n}:${a} letters differ between editions`);
    assert(!text.split(" ").some(isFragment), `${n}:${a} has a split word`);
    ar.push(text);
    en.push(english(n, a));
  }
  assert(!hafs.has(`${n}:${surah.total_verses + 1}`), `surah ${n} has extra ayat`);
  writeJson(`public/data/quran/ar/${n}.json`, ar);
  writeJson(`public/data/quran/en/${n}.json`, en);
  return {
    n,
    ar: NAME_FIXES[n] ?? surah.name,
    en: surah.transliteration,
    meaning: info.chapters[index].englishname,
    place: surah.type === "meccan" ? "meccan" : "medinan",
    ayat: surah.total_verses,
  };
});
writeJson("public/data/quran/surahs.json", surahs);

/* ------------------------------------------------------- an-Nawawi's Forty */

const [arabicForty, englishForty] = await Promise.all([
  source(SOURCES.hadithApi, "editions/ara-nawawi.json"),
  source(SOURCES.hadithApi, "editions/eng-nawawi.json"),
]);
assert(arabicForty.hadiths.length === 42 && englishForty.hadiths.length === 42, "42 hadiths");

const cleanHadith = (s) =>
  stripBidi(s)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .trim();

/** Regex for a phrase that ignores harakat between letters. */
const loose = (phrase) =>
  phrase
    .split("")
    .map((c) => (c === " " ? "\\s*" : `${c}[\\u064B-\\u065F\\u0670]*`))
    .join("");
const narratorLead = new RegExp(
  `^(?:${loose("قال")}\\s*)?${loose("رسول الله")}\\s*${loose("صلى الله عليه")}\\s*${loose("و")}\\s*${loose("سلم")}\\s*:?\\s*`,
);

const firstWords = (s, max) => {
  const words = s
    .replace(/["«»“”[\]]/g, "")
    .replace(/^[\s:.\-،؟]+/, "")
    .trim()
    .split(/\s+/);
  return words.slice(0, max).join(" ") + (words.length > max ? "…" : "");
};

/** List titles are the opening words of the Prophet's saying, never invented. */
function arabicTitle(text) {
  const t = text.replace(/\n/g, " ");
  const quote = t.indexOf('"');
  if (quote > -1 && quote < 400) {
    const after = t.slice(quote + 1).trim();
    if (after.split(/\s+/).length >= 4 && /^[\u0621-\u064A]/.test(after)) return firstWords(after, 7);
  }
  const prayer = t.indexOf("صلى الله عليه");
  if (prayer > -1 && prayer < 260) {
    const colon = t.indexOf(":", prayer);
    if (colon > -1 && colon - prayer < 90) return firstWords(t.slice(colon + 1), 7);
  }
  const said = t.match(/قَالَ:|يَقُولُ:/);
  const rest = said ? t.slice(said.index + said[0].length) : t;
  return firstWords(rest.trim().replace(narratorLead, ""), 7);
}

function englishTitle(text) {
  const t = text.replace(/\n/g, " ");
  const quote = t.search(/[“"]/);
  if (quote > -1 && quote < 600) return firstWords(t.slice(quote + 1), 10);
  const said = t.match(/(?:said|say)\s*:?\s*/i);
  return firstWords(said ? t.slice(said.index + said[0].length) : t, 10);
}

const forty = arabicForty.hadiths.map((h, index) => {
  const e = englishForty.hadiths[index];
  assert(h.hadithnumber === index + 1 && e.hadithnumber === index + 1, `hadith ${index + 1}`);
  const ar = cleanHadith(h.text);
  const en = cleanHadith(e.text);
  assert(ar.length > 20 && en.length > 20, `hadith ${index + 1} is empty`);
  return { n: index + 1, arTitle: arabicTitle(ar), enTitle: englishTitle(en), ar, en };
});
writeJson("public/data/nawawi.json", forty);

/* ------------------------------------- Short passages used inside the app */

const one = async (edition, number) => {
  const file = await source(SOURCES.hadithApi, `editions/${edition}/${number}.json`);
  assert(file.hadiths?.[0]?.hadithnumber === number, `${edition} ${number}`);
  return stripBidi(file.hadiths[0].text);
};

/** The Prophet's words: the last quoted segment, without quote marks and padding. */
const quoted = (text, edition) => {
  const parts = text.split('"').filter((_, i) => i % 2 === 1);
  const last = parts.at(-1)?.trim().replace(/^[\s.]+|[\s.]+$/g, "");
  assert(last && last.split(/\s+/).length > 4, `${edition}: no quoted text found`);
  return last;
};

const afterMarker = (text, marker, edition) => {
  const i = text.lastIndexOf(marker);
  assert(i > -1, `${edition}: marker not found`);
  return text.slice(i + marker.length).replace(/^[\s:"“]+|[\s."”]+$/g, "");
};

const [bukhariAr, bukhariEn, tirmidhiAr, tirmidhiEn, dawudAr, dawudEn] = await Promise.all([
  one("ara-bukhari", 6412),
  one("eng-bukhari", 6412),
  one("ara-tirmidhi", 2417),
  one("eng-tirmidhi", 2417),
  one("ara-abudawud", 1134),
  one("eng-abudawud", 1134),
]);

const passage = (surah, ayah) => ({ ar: verse(surah, ayah), en: english(surah, ayah), ref: `${surah}:${ayah}` });

const hadiths = {
  twoBlessings: {
    ar: quoted(bukhariAr.split("قَالَ عَبَّاسٌ")[0], "bukhari 6412"),
    en: afterMarker(bukhariEn, "said:", "bukhari 6412"),
    source: { ar: "صحيح البخاري 6412", en: "Sahih al-Bukhari 6412" },
  },
  askedAboutLife: {
    ar: quoted(tirmidhiAr, "tirmidhi 2417"),
    en: afterMarker(tirmidhiEn.split("[He said:]")[0], "said:", "tirmidhi 2417"),
    source: { ar: "جامع الترمذي 2417 — حسن صحيح", en: "Jami at-Tirmidhi 2417 (hasan sahih)" },
  },
  twoEids: {
    ar: quoted(dawudAr, "abudawud 1134"),
    en: afterMarker(dawudEn, "(ﷺ) said:", "abudawud 1134"),
    source: { ar: "سنن أبي داود 1134 — صححه الألباني", en: "Sunan Abi Dawud 1134 (sahih, al-Albani)" },
  },
};

const verses = {
  nightAndDay: passage(25, 62),
  dawnRecitation: passage(17, 78),
  lookAhead: passage(59, 18),
  noFalsehood: passage(25, 72),
  kindness: passage(60, 8),
  isaServant: passage(19, 30),
};

const ts = `/* Generated by scripts/religious-texts.mjs — do not edit by hand. */

export interface SacredVerse {
  ar: string;
  en: string;
  ref: string;
}

export interface SacredHadith {
  ar: string;
  en: string;
  source: { ar: string; en: string };
}

export const BASMALA = ${JSON.stringify(verse(1, 1))};

export const VERSES = ${JSON.stringify(verses, null, 2)} satisfies Record<string, SacredVerse>;

export const HADITHS = ${JSON.stringify(hadiths, null, 2)} satisfies Record<string, SacredHadith>;
`;
writeFileSync(join(root, "lib/sacredTexts.ts"), ts);

console.log(`✓ ${surahs.length} surahs, ${hafs.size} ayat, ${forty.length} hadiths, lib/sacredTexts.ts`);
