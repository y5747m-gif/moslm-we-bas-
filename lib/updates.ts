/**
 * فحص النسخة البعيدة 🔄 — كيف يعرف التطبيق أن تحديثاً جديداً وصل؟
 * ------------------------------------------------------------------
 * نسخة الويب (PWA): الـ Service Worker يحدّث نفسه تلقائياً، وهذا الفحص
 * يكمّله برسالة داخل التطبيق قبل إعادة التحميل.
 * تطبيق أندرويد (APK): النسخة المدمجة في الـ APK ثابتة ولا تتغير، لذا
 * يفحص خادماً حياً: أولاً public/updates/latest.json المنشور على GitHub
 * (يولّده CI مع كل بناء: scripts/generate-update-manifest.ts)، ثم
 * GitHub Release باسم apk-latest كاحتياطي.
 * لا يُرجَع شيء إلا إذا كانت النسخة البعيدة أحدث فعلاً من الحالية.
 */
import { RELEASE_NOTES, isNewerVersion, type ReleaseNote } from "./releaseNotes";
import { APK_RELEASE_URL } from "./native";

export interface RemoteUpdate {
  version: string;
  versionCode?: number;
  sizeLabel?: string;
  sizeBytes?: number;
  /** رابط تنزيل APK جاهز للاستخدام في البيئة الحالية (مطلق في APK، نسبي في الويب جائز) */
  downloadUrl: string;
  releasePageUrl: string;
  updatedAt?: string;
  /** سجل التغييرات القادم من الخادم إن وُجد، وإلا من نسخة التطبيق المدمجة */
  notes: ReleaseNote[];
}

const REPO = "y5747m-gif/moslm-we-bas-";
const REMOTE_MANIFEST_URL = `https://raw.githubusercontent.com/${REPO}/main/public/updates/latest.json`;
const RELEASE_API_URL = `https://api.github.com/repos/${REPO}/releases/tags/apk-latest`;

async function fetchJson(url: string, timeoutMs = 9000): Promise<unknown | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: "no-store", signal: ctrl.signal });
    if (!res.ok) return null;
    return (await res.json()) as unknown;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
}

function cleanNotes(raw: unknown): ReleaseNote[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ReleaseNote[] = [];
  for (const item of raw) {
    const r = asRecord(item);
    if (!r || typeof r.version !== "string") continue;
    const ar = Array.isArray(r.ar) ? r.ar.filter((x): x is string => typeof x === "string") : [];
    const en = Array.isArray(r.en) ? r.en.filter((x): x is string => typeof x === "string") : [];
    if (ar.length || en.length) out.push({ version: r.version, ar, en });
  }
  return out.length ? out : undefined;
}

/** توحيد أي مصدر (manifest / apk-info / GitHub Release) لكائن RemoteUpdate واحد */
function normalize(raw: Record<string, unknown>, currentVersion: string, native: boolean): RemoteUpdate | null {
  const version = typeof raw.version === "string" ? raw.version.trim() : "";
  if (!version || !isNewerVersion(version, currentVersion)) return null;

  const str = (...vals: unknown[]): string | undefined => {
    for (const v of vals) if (typeof v === "string" && v.trim()) return v.trim();
    return undefined;
  };
  let downloadUrl =
    str(raw.downloadUrl, raw.url, raw.browser_download_url) ||
    (native ? APK_RELEASE_URL : "/downloads/hatsally.apk");
  // داخل APK الروابط النسبية لا معنى لها — حوّل رابط الموقع لتنزيل الـ Release
  if (native && downloadUrl.startsWith("/")) downloadUrl = APK_RELEASE_URL;
  if (!native && downloadUrl.startsWith("/")) {
    // رابط نسبي على الويب: أبقِه كما هو (نفس أصل التطبيق)
  }

  const remoteNotes = cleanNotes(raw.notes);
  const bundled = RELEASE_NOTES.filter((n) => n.version === version || isNewerVersion(n.version, currentVersion));
  const notes = remoteNotes && remoteNotes.length ? remoteNotes : bundled;

  return {
    version,
    versionCode: typeof raw.versionCode === "number" ? raw.versionCode : undefined,
    sizeLabel: str(raw.sizeLabel),
    sizeBytes: typeof raw.sizeBytes === "number" ? raw.sizeBytes : undefined,
    downloadUrl,
    releasePageUrl:
      str(raw.releasePageUrl, raw.releaseUrl, raw.pageUrl) ||
      `https://github.com/${REPO}/releases/tag/apk-latest`,
    updatedAt: str(raw.updatedAt, raw.published_at),
    notes,
  };
}

function fromGitHubRelease(raw: Record<string, unknown>, currentVersion: string, native: boolean): RemoteUpdate | null {
  const body = typeof raw.body === "string" ? raw.body : "";
  const m = body.match(/Version:\s*([0-9]+\.[0-9]+\.[0-9]+)/);
  const assets = Array.isArray(raw.assets) ? raw.assets : [];
  let assetUrl: string | undefined;
  let sizeBytes: number | undefined;
  for (const a of assets) {
    const rec = asRecord(a);
    const name = typeof rec?.name === "string" ? rec.name : "";
    if (name.endsWith(".apk") && typeof rec?.browser_download_url === "string") {
      assetUrl = rec.browser_download_url;
      if (typeof rec.size === "number") sizeBytes = rec.size;
      break;
    }
  }
  if (!m) return null;
  return normalize(
    {
      version: m[1],
      url: assetUrl || APK_RELEASE_URL,
      releaseUrl: typeof raw.html_url === "string" ? raw.html_url : undefined,
      published_at: typeof raw.published_at === "string" ? raw.published_at : undefined,
      sizeBytes,
    },
    currentVersion,
    native
  );
}

/**
 * افحص أحدث نسخة منشورة. يُرجع RemoteUpdate فقط عند وجود نسخة أحدث فعلاً،
 * وnull عند أحدث نسخة (`up to date`) أو عند تعذر الفحص (لا إنترنت).
 */
export async function fetchRemoteUpdate(currentVersion: string, opts: { native: boolean }): Promise<RemoteUpdate | null> {
  const attempts: Array<() => Promise<RemoteUpdate | null>> = opts.native
    ? [
        async () => {
          const j = asRecord(await fetchJson(REMOTE_MANIFEST_URL));
          return j ? normalize(j, currentVersion, true) : null;
        },
        async () => {
          const j = asRecord(await fetchJson(RELEASE_API_URL));
          return j ? fromGitHubRelease(j, currentVersion, true) : null;
        },
      ]
    : [
        async () => {
          const j = asRecord(await fetchJson("/updates/latest.json"));
          return j ? normalize(j, currentVersion, false) : null;
        },
        async () => {
          const j = asRecord(await fetchJson("/downloads/apk-info.json"));
          return j ? normalize(j, currentVersion, false) : null;
        },
        async () => {
          const j = asRecord(await fetchJson(RELEASE_API_URL));
          return j ? fromGitHubRelease(j, currentVersion, false) : null;
        },
      ];

  for (const attempt of attempts) {
    try {
      const found = await attempt();
      if (found) return found;
    } catch {
      /* جرّب المصدر التالي */
    }
  }
  return null;
}
