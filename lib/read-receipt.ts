/**
 * Grocery receipt OCR: photo → store + food line items.
 * Uses EXPO_PUBLIC_OPENAI_API_KEY and/or Supabase Edge `read-receipt`.
 */

import { env } from "@/env";
import { visionDataUrlForOpenAI } from "@/lib/vision-image";

export interface ReceiptLineItem {
  rawText: string;
  productHint: string;
  brandHint: string | null;
  quantity: number | null;
  price: number | null;
  confidence: number;
}

export interface ReceiptOcrResult {
  storeName: string | null;
  purchasedAt: string | null;
  items: ReceiptLineItem[];
  confidence: number;
  ocrError?: string;
}

const EMPTY: ReceiptOcrResult = {
  storeName: null,
  purchasedAt: null,
  items: [],
  confidence: 0,
};

const RECEIPT_OCR_SYSTEM = `You read grocery store receipts from photos for a health app.

Return ONE JSON object only. No markdown, no code fences.

Shape:
{
  "storeName": string|null,
  "purchasedAt": string|null,
  "items": [
    {
      "rawText": string,
      "productHint": string,
      "brandHint": string|null,
      "quantity": number|null,
      "price": number|null,
      "confidence": 0-100
    }
  ],
  "confidence": 0-100
}

Rules:
- storeName: retailer from header/logo/address when visible.
- purchasedAt: date/time as printed when visible; else null.
- items: ONLY edible food & beverage. Skip bags, tax, total, payment, chemicals, paper goods.
- rawText: line roughly as printed.
- productHint: cleaned searchable name (expand abbreviations).
- brandHint: brand when clear; else null.
- quantity / price when printed; else null.
- Do not invent items. Cap at 40 items.`;

function emptyResult(error: string): ReceiptOcrResult {
  return { ...EMPTY, ocrError: error };
}

function numOrNull(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
}

function strOrNull(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t.length ? t : null;
}

function clampConfidence(v: unknown): number {
  const n = numOrNull(v);
  if (n == null) return 0;
  return Math.max(0, Math.min(100, Math.round(n)));
}

function parseItems(raw: unknown): ReceiptLineItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ReceiptLineItem[] = [];
  for (const row of raw) {
    if (!row || typeof row !== "object") continue;
    const r = row as Record<string, unknown>;
    const productHint =
      strOrNull(r.productHint) ?? strOrNull(r.product_name) ?? strOrNull(r.name);
    const rawText = strOrNull(r.rawText) ?? productHint;
    if (!productHint && !rawText) continue;
    out.push({
      rawText: rawText ?? productHint ?? "",
      productHint: productHint ?? rawText ?? "",
      brandHint: strOrNull(r.brandHint) ?? strOrNull(r.brand),
      quantity: numOrNull(r.quantity),
      price: numOrNull(r.price),
      confidence: clampConfidence(r.confidence),
    });
    if (out.length >= 40) break;
  }
  return out;
}

export function parseReceiptOcrFromModelContent(content: string): ReceiptOcrResult {
  let s = content.trim();
  if (s.startsWith("```")) {
    s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");
  }
  let obj: Record<string, unknown>;
  try {
    const parsed = JSON.parse(s) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return emptyResult("Receipt OCR returned unexpected JSON.");
    }
    obj = parsed as Record<string, unknown>;
  } catch {
    return emptyResult("Could not parse receipt OCR JSON.");
  }

  for (const k of ["result", "data", "output"] as const) {
    const nested = obj[k];
    if (nested && typeof nested === "object" && !Array.isArray(nested)) {
      obj = nested as Record<string, unknown>;
      break;
    }
  }

  const items = parseItems(obj.items);
  return {
    storeName: strOrNull(obj.storeName) ?? strOrNull(obj.store),
    purchasedAt: strOrNull(obj.purchasedAt) ?? strOrNull(obj.date),
    items,
    confidence: clampConfidence(obj.confidence),
  };
}

function receiptHasContent(r: ReceiptOcrResult): boolean {
  return r.items.length > 0 || !!r.storeName;
}

function humanizeOpenAIErrorBody(status: number, bodyText: string): string {
  const raw = bodyText.trim().slice(0, 2000);
  try {
    const j = JSON.parse(raw) as {
      error?: { message?: string; type?: string };
    };
    const msg = typeof j?.error?.message === "string" ? j.error.message : "";
    const type = typeof j?.error?.type === "string" ? j.error.type : "";
    if (type === "insufficient_quota" || /quota|billing/i.test(msg)) {
      return "Receipt OCR hit OpenAI quota. Add billing or deploy read-receipt with server AI secrets.";
    }
    if (status === 401) return "OpenAI: unauthorized — check your API key.";
    if (status === 429) return "OpenAI: rate limited. Try again shortly.";
    if (msg) return msg.length > 220 ? `${msg.slice(0, 217)}…` : msg;
  } catch {
    /* ignore */
  }
  if (raw) return raw.length > 220 ? `${raw.slice(0, 217)}…` : raw;
  return `OpenAI request failed (HTTP ${status}).`;
}

async function readReceiptOpenAIDirect(
  imageBase64: string,
  apiKey: string,
): Promise<ReceiptOcrResult> {
  const model = env.EXPO_PUBLIC_OPENAI_VISION_MODEL?.trim() || "gpt-4o-mini";
  const dataUrl = visionDataUrlForOpenAI(imageBase64.replace(/\s/g, ""));
  if (!dataUrl) {
    return emptyResult(
      "Image must be JPEG/PNG/GIF/WebP (not HEIC). On iPhone: Camera → Formats → Most Compatible.",
    );
  }

  const resp = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 4000,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `${RECEIPT_OCR_SYSTEM}\n\nRespond with a single JSON object only.`,
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Read this grocery receipt. Return JSON with storeName, purchasedAt, items[], confidence.",
            },
            { type: "image_url", image_url: { url: dataUrl } },
          ],
        },
      ],
    }),
  });

  if (!resp.ok) {
    let body = "";
    try {
      body = await resp.text();
    } catch {
      /* ignore */
    }
    return emptyResult(humanizeOpenAIErrorBody(resp.status, body));
  }

  const data = (await resp.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data?.choices?.[0]?.message?.content ?? "";
  return parseReceiptOcrFromModelContent(content);
}

async function messageFromEdgeFailure(
  response: Response | undefined,
  invokeError: unknown,
): Promise<string> {
  if (response) {
    try {
      const ct = response.headers.get("content-type") ?? "";
      if (ct.includes("application/json")) {
        const j = (await response.json()) as Record<string, unknown>;
        const errStr = typeof j.error === "string" ? j.error.trim() : "";
        const det = typeof j.details === "string" ? j.details.trim() : "";
        const parts = [errStr, det].filter(Boolean);
        if (parts.length) return parts.join(" ").slice(0, 280);
      }
    } catch {
      /* ignore */
    }
  }
  if (invokeError instanceof Error) return invokeError.message;
  return "Receipt OCR Edge Function failed.";
}

function clientOpenAiVisionFallbackEnabled(): boolean {
  const v = env.EXPO_PUBLIC_OPENAI_VISION_FALLBACK?.trim().toLowerCase();
  return v === "1" || v === "true" || v === "yes";
}

function edgeResponseIndicatesOpenAIQuota(
  details: string,
  appErrFragment: string,
): boolean {
  const blob = `${details} ${appErrFragment}`;
  if (/insufficient_quota|quota|billing/i.test(blob)) return true;
  try {
    const j = JSON.parse(details.trim().slice(0, 2000)) as {
      error?: { type?: string; message?: string };
    };
    const t = j?.error?.type ?? "";
    const m = j?.error?.message ?? "";
    if (t === "insufficient_quota") return true;
    if (/quota|billing|insufficient/i.test(String(m))) return true;
  } catch {
    /* not JSON */
  }
  return false;
}

async function edgeHttpResponseLooksLikeOpenAIQuota(
  response: Response | undefined,
): Promise<boolean> {
  if (!response) return false;
  try {
    const ct = response.headers.get("content-type") ?? "";
    if (!ct.includes("application/json")) return false;
    const j = (await response.clone().json()) as Record<string, unknown>;
    const det = typeof j.details === "string" ? j.details : "";
    const errStr =
      typeof j.error === "string"
        ? j.error
        : j.error != null && typeof j.error === "object"
          ? JSON.stringify(j.error).slice(0, 400)
          : "";
    return edgeResponseIndicatesOpenAIQuota(det, errStr);
  } catch {
    return false;
  }
}

/** True when client OpenAI or Supabase is configured for receipt OCR. */
export function isReceiptOcrAvailable(): boolean {
  return !!(
    env.EXPO_PUBLIC_OPENAI_API_KEY?.trim() ||
    (env.EXPO_PUBLIC_SUPABASE_URL?.trim() &&
      env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim())
  );
}

/**
 * OCR a grocery receipt photo.
 * 1) Supabase Edge `read-receipt` when configured (production — key stays on server)
 * 2) Direct OpenAI only when Edge is unavailable or fails and fallback is allowed
 */
export async function readReceiptFromImage(
  imageBase64: string,
): Promise<ReceiptOcrResult> {
  const b64 = imageBase64.replace(/\s/g, "");
  const openaiKey = env.EXPO_PUBLIC_OPENAI_API_KEY?.trim();
  const allowClientFallback = clientOpenAiVisionFallbackEnabled();
  const { supabase } = await import("@/lib/supabase");

  if (supabase) {
    try {
      const { data, error, response } = await supabase.functions.invoke(
        "read-receipt",
        { body: { imageBase64: b64 } },
      );
      if (!error && data && typeof data === "object") {
        const body = data as Record<string, unknown>;
        if (typeof body.error === "string" && body.error.trim()) {
          const det =
            typeof body.details === "string" ? ` ${body.details}` : "";
          const edgeErr = `${body.error}${det}`.trim().slice(0, 280);
          const quotaOrFallback =
            allowClientFallback ||
            edgeResponseIndicatesOpenAIQuota(
              typeof body.details === "string" ? body.details : "",
              body.error,
            );
          if (openaiKey && quotaOrFallback) {
            return readReceiptOpenAIDirect(b64, openaiKey);
          }
          return emptyResult(edgeErr);
        }
        if (typeof body.content === "string") {
          const parsed = parseReceiptOcrFromModelContent(body.content);
          if (receiptHasContent(parsed)) return parsed;
        } else {
          const parsed = parseReceiptOcrFromModelContent(JSON.stringify(body));
          if (receiptHasContent(parsed)) return parsed;
        }
      }
      if (error) {
        const quotaOrFallback =
          allowClientFallback ||
          (await edgeHttpResponseLooksLikeOpenAIQuota(response));
        if (openaiKey && quotaOrFallback) {
          return readReceiptOpenAIDirect(b64, openaiKey);
        }
        return emptyResult(await messageFromEdgeFailure(response, error));
      }
      return emptyResult(
        "Edge returned no receipt items. Deploy read-receipt and set AI secrets.",
      );
    } catch (e) {
      if (openaiKey && allowClientFallback) {
        return readReceiptOpenAIDirect(b64, openaiKey);
      }
      return emptyResult(
        e instanceof Error ? e.message : "read-receipt request failed.",
      );
    }
  }

  if (openaiKey) {
    return readReceiptOpenAIDirect(b64, openaiKey);
  }

  return emptyResult(
    "Configure Supabase + deploy read-receipt, or add EXPO_PUBLIC_OPENAI_API_KEY for local dev.",
  );
}
