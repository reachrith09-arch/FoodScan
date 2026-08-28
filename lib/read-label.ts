/**
 * Nutrition-label OCR: photo → structured fields for the Describe food form.
 * Uses EXPO_PUBLIC_OPENAI_API_KEY and/or Supabase Edge `read-nutrition-label`.
 */

import { env } from "@/env";
import { visionDataUrlForOpenAI } from "@/lib/vision-image";

export interface LabelNutrientsPer100g {
  energyKcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  sugarsG: number | null;
  /** Milligrams of sodium per 100g */
  sodiumMg: number | null;
}

export interface LabelOcrResult {
  productName: string | null;
  brand: string | null;
  ingredientsText: string | null;
  /** Serving size text as printed (optional) */
  servingSize: string | null;
  per100g: LabelNutrientsPer100g;
  confidence: number;
  /** True when nutrients were only available per serving and estimated to 100g */
  estimatedFromServing: boolean;
  ocrError?: string;
}

const EMPTY_NUTRIENTS: LabelNutrientsPer100g = {
  energyKcal: null,
  proteinG: null,
  carbsG: null,
  fatG: null,
  sugarsG: null,
  sodiumMg: null,
};

const LABEL_OCR_SYSTEM = `You read packaged food labels (nutrition facts + ingredients) from photos for a health app.

Return ONE JSON object only. No markdown, no code fences.

Shape:
{
  "productName": string|null,
  "brand": string|null,
  "ingredientsText": string|null,
  "servingSize": string|null,
  "per100g": {
    "energyKcal": number|null,
    "proteinG": number|null,
    "carbsG": number|null,
    "fatG": number|null,
    "sugarsG": number|null,
    "sodiumMg": number|null
  },
  "confidence": 0-100,
  "estimatedFromServing": boolean
}

Rules:
- Transcribe product name and brand from the packaging when visible.
- ingredientsText: full ingredients list as printed (comma-separated if needed). null if unreadable.
- Prefer nutrition values **per 100g** (or per 100ml for drinks). If the label only shows per serving, convert to per 100g when serving weight/volume is known; set estimatedFromServing true. If you cannot convert, still fill best-effort numbers and set estimatedFromServing true.
- energyKcal: kilocalories (not kJ). If only kJ is shown, convert (÷ 4.184).
- sodiumMg: milligrams of sodium per 100g. If only salt (g) is shown, sodiumMg ≈ salt_g × 400.
- Use null for fields you cannot read. Do not invent a product that is not on the label.
- confidence: overall read quality (higher when text is sharp and complete).`;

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

function normalizePer100g(raw: unknown): LabelNutrientsPer100g {
  if (!raw || typeof raw !== "object") return { ...EMPTY_NUTRIENTS };
  const o = raw as Record<string, unknown>;
  return {
    energyKcal: numOrNull(
      o.energyKcal ?? o.energy_kcal ?? o.kcal ?? o["energy-kcal"],
    ),
    proteinG: numOrNull(o.proteinG ?? o.proteins_g ?? o.protein ?? o.proteins),
    carbsG: numOrNull(
      o.carbsG ?? o.carbohydrates_g ?? o.carbs ?? o.carbohydrates,
    ),
    fatG: numOrNull(o.fatG ?? o.fat_g ?? o.fat),
    sugarsG: numOrNull(o.sugarsG ?? o.sugars_g ?? o.sugars ?? o.sugar),
    sodiumMg: numOrNull(
      o.sodiumMg ?? o.sodium_mg ?? o.sodium ?? o.sodiumMg_100g,
    ),
  };
}

export function parseLabelOcrFromModelContent(content: string): LabelOcrResult {
  let s = content.trim();
  if (s.startsWith("```")) {
    s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");
  }
  try {
    const parsed = JSON.parse(s) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return emptyResult("Could not parse OCR JSON.");
    }
    let o = parsed as Record<string, unknown>;
    for (const k of ["result", "data", "label", "output"] as const) {
      const inner = o[k];
      if (inner && typeof inner === "object" && !Array.isArray(inner)) {
        o = inner as Record<string, unknown>;
        break;
      }
    }
    const per100g = normalizePer100g(o.per100g ?? o.nutrients ?? o.nutrition);
    const productName = strOrNull(
      o.productName ?? o.product_name ?? o.name ?? o.title,
    );
    const brand = strOrNull(o.brand ?? o.brands);
    const ingredientsText = strOrNull(
      o.ingredientsText ?? o.ingredients_text ?? o.ingredients,
    );
    const servingSize = strOrNull(o.servingSize ?? o.serving_size);
    const confidence = Math.min(
      100,
      Math.max(0, Math.round(Number(o.confidence) || 60)),
    );
    const estimatedFromServing = Boolean(o.estimatedFromServing);
    const hasAnything =
      productName ||
      brand ||
      ingredientsText ||
      Object.values(per100g).some((v) => v != null);
    if (!hasAnything) {
      return emptyResult("No label text found. Try a clearer photo of the nutrition panel.");
    }
    return {
      productName,
      brand,
      ingredientsText,
      servingSize,
      per100g,
      confidence,
      estimatedFromServing,
    };
  } catch {
    return emptyResult("Could not parse OCR response.");
  }
}

function emptyResult(ocrError: string): LabelOcrResult {
  return {
    productName: null,
    brand: null,
    ingredientsText: null,
    servingSize: null,
    per100g: { ...EMPTY_NUTRIENTS },
    confidence: 0,
    estimatedFromServing: false,
    ocrError,
  };
}

function labelHasContent(r: LabelOcrResult): boolean {
  return !!(
    r.productName ||
    r.brand ||
    r.ingredientsText ||
    Object.values(r.per100g).some((v) => v != null)
  );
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
      return "Label OCR hit OpenAI quota. Add billing or deploy read-nutrition-label with server AI secrets.";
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

async function readLabelOpenAIDirect(
  imageBase64: string,
  apiKey: string,
): Promise<LabelOcrResult> {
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
      max_tokens: 1800,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `${LABEL_OCR_SYSTEM}\n\nRespond with a single JSON object only.`,
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Read this packaged food label. Return JSON with productName, brand, ingredientsText, servingSize, per100g, confidence, estimatedFromServing.",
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
  return parseLabelOcrFromModelContent(content);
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
  return "Label OCR Edge Function failed.";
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

/** True when client OpenAI or Supabase is configured for OCR. */
export function isLabelOcrAvailable(): boolean {
  return !!(
    env.EXPO_PUBLIC_OPENAI_API_KEY?.trim() ||
    (env.EXPO_PUBLIC_SUPABASE_URL?.trim() &&
      env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim())
  );
}

/**
 * OCR a nutrition / ingredients label photo.
 * 1) Supabase Edge `read-nutrition-label` when configured (production — key stays on server)
 * 2) Direct OpenAI only when Edge is unavailable or fails and fallback is allowed
 */
export async function readNutritionLabelFromImage(
  imageBase64: string,
): Promise<LabelOcrResult> {
  const b64 = imageBase64.replace(/\s/g, "");
  const openaiKey = env.EXPO_PUBLIC_OPENAI_API_KEY?.trim();
  const allowClientFallback = clientOpenAiVisionFallbackEnabled();
  const { supabase } = await import("@/lib/supabase");

  if (supabase) {
    try {
      const { data, error, response } = await supabase.functions.invoke(
        "read-nutrition-label",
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
            return readLabelOpenAIDirect(b64, openaiKey);
          }
          return emptyResult(edgeErr);
        }
        if (typeof body.content === "string") {
          const parsed = parseLabelOcrFromModelContent(body.content);
          if (labelHasContent(parsed)) return parsed;
        } else {
          const parsed = parseLabelOcrFromModelContent(JSON.stringify(body));
          if (labelHasContent(parsed)) return parsed;
        }
      }
      if (error) {
        const quotaOrFallback =
          allowClientFallback ||
          (await edgeHttpResponseLooksLikeOpenAIQuota(response));
        if (openaiKey && quotaOrFallback) {
          return readLabelOpenAIDirect(b64, openaiKey);
        }
        return emptyResult(await messageFromEdgeFailure(response, error));
      }
      return emptyResult(
        "Edge returned no label fields. Deploy read-nutrition-label and set AI secrets.",
      );
    } catch (e) {
      if (openaiKey && allowClientFallback) {
        return readLabelOpenAIDirect(b64, openaiKey);
      }
      return emptyResult(
        e instanceof Error ? e.message : "read-nutrition-label request failed.",
      );
    }
  }

  if (openaiKey) {
    return readLabelOpenAIDirect(b64, openaiKey);
  }

  return emptyResult(
    "Configure Supabase + deploy read-nutrition-label, or add EXPO_PUBLIC_OPENAI_API_KEY for local dev.",
  );
}

/** Format nutrient numbers for form text inputs. */
export function formatNutrientField(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "";
  if (Math.abs(n - Math.round(n)) < 0.05) return String(Math.round(n));
  return String(Math.round(n * 10) / 10);
}
