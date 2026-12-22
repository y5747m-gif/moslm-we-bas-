/** تحميل ملفات القرآن والأربعين (من public/data) مع ذاكرة مؤقتة. */

export interface SurahMeta {
  n: number;
  ar: string;
  en: string;
  meaning: string;
  place: "meccan" | "medinan";
  ayat: number;
}

export interface NawawiHadith {
  n: number;
  arTitle: string;
  enTitle: string;
  ar: string;
  en: string;
}

const cache = new Map<string, Promise<unknown>>();

export function loadJson<T>(url: string): Promise<T> {
  let request = cache.get(url);
  if (!request) {
    request = fetch(url)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .catch((error) => {
        cache.delete(url);
        throw error;
      });
    cache.set(url, request);
  }
  return request as Promise<T>;
}

/** للبحث: بلا تشكيل، وتوحيد الهمزات والتاء المربوطة والألف المقصورة. */
export function normalizeArabic(text: string): string {
  return text
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ة/g, "ه")
    .replace(/ى/g, "ي")
    .trim()
    .toLowerCase();
}
