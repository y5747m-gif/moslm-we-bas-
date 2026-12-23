/**
 * نغمة المستخدم من هاتفه 🎵
 * ------------------------------------------------------------------
 *  - تطبيق أندرويد: المحرك الأصلي يفتح المنتقي وينسخ الملف داخل التطبيق،
 *    فيرنّ به حتى والتطبيق مغلق.
 *  - المتصفح: نحفظ الملف في IndexedDB ونشغّله بنفس عنصر صوت المنبه.
 */
import { AlarmPower } from "./alarmPower";

export type ToneSource = "file" | "system";
export type ToneError = "TOO_LARGE" | "NOT_PLAYABLE" | "READ_FAILED" | "NO_PICKER";

export interface WebTone {
  name: string;
  blob: Blob;
}

const MAX_BYTES = 60 * 1024 * 1024;
const DB_NAME = "hatsally-tones";
const STORE = "tones";
const KEY = "custom";

export function toneError(error: unknown): ToneError {
  const code = (error as { code?: string } | null)?.code;
  return code === "TOO_LARGE" || code === "NOT_PLAYABLE" || code === "NO_PICKER" ? code : "READ_FAILED";
}

// ---------------------------------------------------------------- أندرويد

/** يُرجع اسم النغمة، أو null إن ألغى المستخدم الاختيار. */
export async function pickNativeTone(source: ToneSource): Promise<string | null> {
  const r = await AlarmPower.pickCustomTone({ source });
  return r.cancelled ? null : r.customToneName || "";
}

// ---------------------------------------------------------------- المتصفح

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = action(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onabort = tx.onerror = () => reject(tx.error ?? req.error);
    });
  } finally {
    db.close();
  }
}

function isPlayable(blob: Blob): Promise<boolean> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const probe = new Audio();
    const done = (ok: boolean) => {
      clearTimeout(timer);
      probe.onloadedmetadata = probe.onerror = null;
      probe.removeAttribute("src");
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), 10_000);
    probe.preload = "metadata";
    probe.onloadedmetadata = () => done(probe.duration > 0);
    probe.onerror = () => done(false);
    probe.src = url;
  });
}

export async function saveWebTone(file: File): Promise<WebTone> {
  if (file.size > MAX_BYTES) throw { code: "TOO_LARGE" };
  if (!(await isPlayable(file))) throw { code: "NOT_PLAYABLE" };
  const tone: WebTone = { name: file.name.replace(/\.[A-Za-z0-9]{1,5}$/, ""), blob: file };
  await run("readwrite", (store) => store.put(tone, KEY));
  return tone;
}

export async function loadWebTone(): Promise<WebTone | null> {
  try {
    return ((await run("readonly", (store) => store.get(KEY))) as WebTone | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function removeWebTone(): Promise<void> {
  await run("readwrite", (store) => store.delete(KEY));
}
