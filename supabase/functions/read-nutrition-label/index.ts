// Supabase Edge Function: read-nutrition-label
// OCR for packaged food labels (nutrition facts + ingredients).
// Providers (same secrets as recognize-food): OpenRouter → Gemini → OpenAI

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

type Payload = { imageBase64?: string };

const SYSTEM_PROMPT = `You read packaged food labels (nutrition facts + ingredients) from photos for a health app.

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
- Transcribe product name and brand when visible.
- ingredientsText: full ingredients list as printed. null if unreadable.
- Prefer nutrition **per 100g** (or per 100ml). If only per serving, convert when possible; set estimatedFromServing true.
- energyKcal: kilocalories (convert from kJ ÷ 4.184 if needed).
- sodiumMg: milligrams sodium per 100g (salt_g × 400 if only salt is shown).
- Use null when unreadable. Do not invent products.
- confidence: overall read quality.`;

function json(data: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(data), {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...corsHeaders,
      ...(init.headers ?? {}),
    },
  });
}

function mimeFromBase64(b64: string): string {
  const head = b64.slice(0, 28);
  if (head.startsWith("/9j")) return "image/jpeg";
  if (head.startsWith("iVBORw0KGgo")) return "image/png";
  if (head.startsWith("R0lGOD")) return "image/gif";
  if (head.startsWith("UklGR")) return "image/webp";
  return "image/jpeg";
}

function dataUrlForVisionBase64(b64: string): string {
  const clean = b64.replace(/\s/g, "");
  return `data:${mimeFromBase64(clean)};base64,${clean}`;
}

function textFromGeminiResponse(data: unknown): string | null {
  const d = data as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    error?: { message?: string };
    promptFeedback?: { blockReason?: string };
  };
  if (d.error?.message || d.promptFeedback?.blockReason) return null;
  const parts = d.candidates?.[0]?.content?.parts;
  if (!parts?.length) return null;
  const texts = parts
    .map((p) => (typeof p.text === "string" ? p.text : ""))
    .filter(Boolean);
  return texts.join("") || null;
}

async function runGemini(
  imageBase64: string,
  apiKey: string,
): Promise<{ ok: true; text: string } | { ok: false; message: string }> {
  const model = Deno.env.get("GEMINI_MODEL")?.trim() || "gemini-1.5-flash";
  const mime = mimeFromBase64(imageBase64);
  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  let resp: Response;
  try {
    resp = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: {
          parts: [
            {
              text: `${SYSTEM_PROMPT}\n\nRespond with only valid JSON (one object).`,
            },
          ],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: "Read this food label. Return JSON with productName, brand, ingredientsText, servingSize, per100g, confidence, estimatedFromServing.",
              },
              { inlineData: { mimeType: mime, data: imageBase64 } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 1800,
          responseMimeType: "application/json",
        },
      }),
    });
  } catch (e) {
    return {
      ok: false,
      message: `Gemini fetch failed: ${e instanceof Error ? e.message : String(e)}`,
    };
  }

  const raw = await resp.text();
  if (!resp.ok) {
    return { ok: false, message: `Gemini HTTP ${resp.status}: ${raw.slice(0, 400)}` };
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return { ok: false, message: "Gemini response is not valid JSON." };
  }
  const text = textFromGeminiResponse(data);
  if (!text) {
    return { ok: false, message: "Gemini returned no text." };
  }
  return { ok: true, text };
}

async function postOpenAIStyleVision(
  endpoint: string,
  apiKey: string,
  model: string,
  imageBase64: string,
  extraHeaders: Record<string, string> = {},
): Promise<Response> {
  return await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      max_tokens: 1800,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `${SYSTEM_PROMPT}\n\nRespond with a single JSON object only.`,
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Read this food label. Return JSON with productName, brand, ingredientsText, servingSize, per100g, confidence, estimatedFromServing.",
            },
            {
              type: "image_url",
              image_url: { url: dataUrlForVisionBase64(imageBase64) },
            },
          ],
        },
      ],
    }),
  });
}

async function runOpenAI(imageBase64: string, apiKey: string): Promise<Response> {
  const model = Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini";
  return await postOpenAIStyleVision(
    "https://api.openai.com/v1/chat/completions",
    apiKey,
    model,
    imageBase64,
  );
}

async function runOpenRouter(
  imageBase64: string,
  apiKey: string,
): Promise<Response> {
  const model =
    Deno.env.get("OPENROUTER_MEAL_VISION_MODEL")?.trim() || "openai/gpt-4o-mini";
  const referer =
    Deno.env.get("OPENROUTER_HTTP_REFERER")?.trim() || "https://localhost/";
  const title = Deno.env.get("OPENROUTER_APP_TITLE")?.trim() || "FoodScanOCR";
  return await postOpenAIStyleVision(
    "https://openrouter.ai/api/v1/chat/completions",
    apiKey,
    model,
    imageBase64,
    { "HTTP-Referer": referer, "X-Title": title },
  );
}

async function contentFromChatResponse(resp: Response): Promise<string> {
  const data = (await resp.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  return data?.choices?.[0]?.message?.content ?? "{}";
}

function parseAndShape(contentJson: string): Record<string, unknown> {
  let s = contentJson.trim();
  if (s.startsWith("```")) {
    s = s.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/i, "");
  }
  try {
    const parsed = JSON.parse(s) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    /* ignore */
  }
  return { error: "Could not parse model JSON", content: contentJson.slice(0, 500) };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = (await req.json()) as Payload;
    let imageBase64 = body.imageBase64;
    if (!imageBase64 || typeof imageBase64 !== "string") {
      return json({ error: "Missing imageBase64" }, { status: 400 });
    }
    imageBase64 = imageBase64.trim();
    const dm = imageBase64.match(/^data:image\/[^;]+;base64,([\s\S]+)$/i);
    if (dm) imageBase64 = dm[1].replace(/\s/g, "");
    else imageBase64 = imageBase64.replace(/\s/g, "");

    const openrouterKey = Deno.env.get("OPENROUTER_API_KEY")?.trim();
    const geminiKey = Deno.env.get("GEMINI_API_KEY")?.trim();
    const openaiKey = Deno.env.get("OPENAI_API_KEY");

    if (!openrouterKey && !geminiKey && !openaiKey) {
      return json(
        {
          error:
            "Set OPENROUTER_API_KEY, GEMINI_API_KEY, and/or OPENAI_API_KEY in Supabase Edge secrets.",
        },
        { status: 500 },
      );
    }

    let contentJson = "{}";

    if (openrouterKey) {
      let resp = await runOpenRouter(imageBase64, openrouterKey);
      if (resp.ok) {
        contentJson = await contentFromChatResponse(resp);
      } else {
        const openrouterErr = await resp.text().catch(() => "");
        if (geminiKey) {
          const g = await runGemini(imageBase64, geminiKey);
          if (g.ok) contentJson = g.text;
          else if (openaiKey) {
            resp = await runOpenAI(imageBase64, openaiKey);
            if (!resp.ok) {
              const t = await resp.text().catch(() => "");
              return json(
                {
                  error: "OpenRouter, Gemini, and OpenAI failed",
                  details: t.slice(0, 400),
                  hint: `${openrouterErr.slice(0, 180)} | ${g.message}`,
                },
                { status: 502 },
              );
            }
            contentJson = await contentFromChatResponse(resp);
          } else {
            return json(
              {
                error: "OpenRouter and Gemini failed",
                details: openrouterErr.slice(0, 400),
                hint: g.message,
              },
              { status: 502 },
            );
          }
        } else if (openaiKey) {
          resp = await runOpenAI(imageBase64, openaiKey);
          if (!resp.ok) {
            const t = await resp.text().catch(() => "");
            return json(
              {
                error: "OpenRouter failed; OpenAI fallback failed",
                details: t.slice(0, 400),
                hint: openrouterErr.slice(0, 200),
              },
              { status: 502 },
            );
          }
          contentJson = await contentFromChatResponse(resp);
        } else {
          return json(
            {
              error: "OpenRouter vision request failed",
              details: openrouterErr.slice(0, 500),
            },
            { status: 502 },
          );
        }
      }
    } else if (geminiKey) {
      const g = await runGemini(imageBase64, geminiKey);
      if (g.ok) contentJson = g.text;
      else if (openaiKey) {
        const resp = await runOpenAI(imageBase64, openaiKey);
        if (!resp.ok) {
          const t = await resp.text().catch(() => "");
          return json(
            {
              error: "Gemini failed; OpenAI fallback failed",
              details: t.slice(0, 400),
              hint: g.message,
            },
            { status: 502 },
          );
        }
        contentJson = await contentFromChatResponse(resp);
      } else {
        return json({ error: g.message }, { status: 502 });
      }
    } else if (openaiKey) {
      const resp = await runOpenAI(imageBase64, openaiKey);
      if (!resp.ok) {
        const text = await resp.text().catch(() => "");
        return json(
          { error: "OpenAI vision request failed", details: text.slice(0, 500) },
          { status: 502 },
        );
      }
      contentJson = await contentFromChatResponse(resp);
    }

    return json(parseAndShape(contentJson));
  } catch (e) {
    return json({ error: "Unexpected error", details: String(e) }, { status: 500 });
  }
});
