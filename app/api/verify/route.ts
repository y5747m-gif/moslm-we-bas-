/**
 * مسار خادم التحليل السحابي ☁️ (نسخة الويب — Vercel/Next server)
 * ----------------------------------------------------------------
 * POST { image: dataUrl, task: "water"|"prayer"|"face" }
 * المفتاح GROQ_API_KEY يعيش هنا server-side فقط ولا يصل للمتصفح أبداً.
 * في بناء APK الثابت (output: export) لا يوجد خادم — العميل يتخطى
 * هذا المسار تماماً (NEXT_PUBLIC_STATIC_EXPORT) ويستخدم المفتاح
 * المضرس وقت البناء أو مفتاح المستخدم على جهازه، وإلا المحرك المحلي.
 */
import { NextResponse } from "next/server";
import { callGroqVision, type GroqTask } from "../../../lib/groqVerify";

export const runtime = "nodejs";

const MAX_IMAGE_LENGTH = 2_000_000;
const TASKS: GroqTask[] = ["water", "prayer", "face"];

export async function POST(req: Request) {
  const apiKey = process.env.GROQ_API_KEY?.trim() || process.env.NEXT_PUBLIC_GROQ_API_KEY?.trim();
  if (!apiKey) {
    // العميل يفهم configured:false = لا خادم — يرجع للمسار المباشر/المحلي
    return NextResponse.json({ configured: false }, { status: 503 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "bad_json" }, { status: 400 });
  }

  const { image, task } = (body ?? {}) as { image?: unknown; task?: unknown };
  if (typeof image !== "string" || !image.startsWith("data:image/") || image.length > MAX_IMAGE_LENGTH) {
    return NextResponse.json({ error: "bad_image" }, { status: 400 });
  }
  if (typeof task !== "string" || !TASKS.includes(task as GroqTask)) {
    return NextResponse.json({ error: "bad_task" }, { status: 400 });
  }

  const verdict = await callGroqVision(apiKey, image, task as GroqTask);
  if (!verdict) {
    return NextResponse.json({ configured: true, error: "groq_unavailable" }, { status: 502 });
  }
  return NextResponse.json(verdict);
}
