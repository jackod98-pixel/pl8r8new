import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const InputSchema = z.object({
  imageDataUrl: z.string().min(20),
});

export type TierKey =
  | "despair" | "trash" | "awful" | "bleak" | "boring"
  | "average" | "decent" | "tasty" | "sublime" | "elite";

export type Tier = { key: TierKey; title: string; hashtag: string; accent: string };

// 10 single-word tiers, each ≤7 chars. Accent colour shifts with score.
export const TIERS: Record<TierKey, Tier> = {
  despair: { key: "despair", title: "DESPAIR", hashtag: "#Despair",  accent: "#ff2d2d" },
  trash:   { key: "trash",   title: "TRASH",   hashtag: "#Trash",    accent: "#ff2d2d" },
  awful:   { key: "awful",   title: "AWFUL",   hashtag: "#Awful",    accent: "#ff6b35" },
  bleak:   { key: "bleak",   title: "BLEAK",   hashtag: "#Bleak",    accent: "#ff6b35" },
  boring:  { key: "boring",  title: "BORING",  hashtag: "#Boring",   accent: "#e8e2cf" },
  average: { key: "average", title: "AVERAGE", hashtag: "#Average",  accent: "#e8e2cf" },
  decent:  { key: "decent",  title: "DECENT",  hashtag: "#Decent",   accent: "#ffe14d" },
  tasty:   { key: "tasty",   title: "TASTY",   hashtag: "#Tasty",    accent: "#c6ff2e" },
  sublime: { key: "sublime", title: "SUBLIME", hashtag: "#Sublime",  accent: "#c6ff2e" },
  elite:   { key: "elite",   title: "ELITE",   hashtag: "#Elite",    accent: "#00e5ff" },
};

export function tierForScore(score: number): Tier {
  if (score <= 1.0) return TIERS.despair;
  if (score <= 2.0) return TIERS.trash;
  if (score <= 3.0) return TIERS.awful;
  if (score <= 4.0) return TIERS.bleak;
  if (score <= 5.0) return TIERS.boring;
  if (score <= 6.0) return TIERS.average;
  if (score <= 7.0) return TIERS.decent;
  if (score <= 8.0) return TIERS.tasty;
  if (score <= 9.0) return TIERS.sublime;
  return TIERS.elite;
}

export type PlateRating = {
  ok: true;
  overallScore: number;
  tier: Tier;
  dishName: string;
  breakdown: { presentation: number; nutrition: number; vibe: number };
  critique: string;
};

export type PlateError = { ok: false; error: string };
export type PlateResult = PlateRating | PlateError;

const SYSTEM_PROMPT = `You are an elite, foul-mouthed British culinary tyrant — Michelin-trained, zero patience, brutally funny. Analyze the provided food image. Rate it on a strict 0.0–10.0 scale in 0.1 increments (e.g. 1.7, 4.2, 8.6) based on a weighted average of Presentation (40%), Nutrition (30%), and Vibe (30%). Use the full range — most plates are NOT a flat 5 or 7; commit to a precise decimal.

Generate ONE single, savage, punchy sentence (10–12 words MAX, hard cap). It must hit like a tweet or headline — no padding, no hedging, no second sentence. British English spellings.

LANGUAGE: Filters OFF. Swear freely and use colourful, explicit language for comedic bite — "hell", "crap", "shit", "damn", "arse", "bollocks", "knackered", "sodding", "naff", "rubbish", "muck", "wank", etc. Vary your vocabulary every time. STRICTLY AVOID the word "bloody" — it is overused and banned from your responses entirely. Be cutting, never cruel about people, always about the food. No celebrity-chef catchphrases. No slurs.

Score → Tier mapping (informational, the app re-derives this):
- 0.0–1.0 DESPAIR · 1.1–2.0 TRASH · 2.1–3.0 AWFUL · 3.1–4.0 BLEAK · 4.1–5.0 BORING
- 5.1–6.0 AVERAGE · 6.1–7.0 DECENT · 7.1–8.0 TASTY · 8.1–9.0 SUBLIME · 9.1–10.0 ELITE

Return ONLY valid JSON, no markdown fences:
{
  "isFood": boolean,
  "dishName": string,             // 1–3 words max
  "breakdown": {
    "presentation": number,       // 0.0–10.0, one decimal
    "nutrition": number,
    "vibe": number
  },
  "critique": string              // ONE sentence, ≤12 words, British English, swearing welcome
}

If the image is not food:
{ "isFood": false, "dishName": "", "breakdown": {"presentation":0,"nutrition":0,"vibe":0}, "critique": "" }`;

export const analyzePlate = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => InputSchema.parse(data))
  .handler(async ({ data }): Promise<PlateResult> => {
    const apiKey = process.env.LOVABLE_API_KEY;
    if (!apiKey) return { ok: false, error: "AI is not configured. Missing LOVABLE_API_KEY." };

    let res: Response;
    try {
      res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Lovable-API-Key": apiKey,
        },
        body: JSON.stringify({
          model: "google/gemini-3-flash-preview",
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            {
              role: "user",
              content: [
                { type: "text", text: "Render your verdict on this plate. JSON only." },
                { type: "image_url", image_url: { url: data.imageDataUrl } },
              ],
            },
          ],
          response_format: { type: "json_object" },
        }),
      });
    } catch {
      return { ok: false, error: "The kitchen line is down. Check your connection and try again." };
    }

    if (res.status === 429) return { ok: false, error: "The critic is overwhelmed. Try again in a moment." };
    if (res.status === 402) return { ok: false, error: "AI credits exhausted. Add credits in workspace settings." };
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      return { ok: false, error: `AI error (${res.status}): ${txt.slice(0, 200) || "unknown"}` };
    }

    const json = await res.json();
    const content: string = json?.choices?.[0]?.message?.content ?? "";
    let parsed: any;
    try { parsed = JSON.parse(content); }
    catch {
      const m = content.match(/\{[\s\S]*\}/);
      if (!m) return { ok: false, error: "The critic muttered something incoherent. Try again." };
      try { parsed = JSON.parse(m[0]); } catch { return { ok: false, error: "Malformed verdict from the critic." }; }
    }

    if (!parsed?.isFood) {
      return { ok: false, error: "That doesn't look like food! Try scanning a plate." };
    }

    const clamp = (n: any) => {
      const v = typeof n === "number" ? n : parseFloat(n);
      if (isNaN(v)) return 5;
      return Math.max(0, Math.min(10, v));
    };
    const p = clamp(parsed.breakdown?.presentation);
    const n = clamp(parsed.breakdown?.nutrition);
    const v = clamp(parsed.breakdown?.vibe);
    const overall = Math.round((p * 0.4 + n * 0.3 + v * 0.3) * 10) / 10;
    const tier = tierForScore(overall);

    return {
      ok: true,
      overallScore: overall,
      tier,
      dishName: String(parsed.dishName || "Untitled Plate").slice(0, 40),
      breakdown: {
        presentation: Math.round(p * 10) / 10,
        nutrition: Math.round(n * 10) / 10,
        vibe: Math.round(v * 10) / 10,
      },
      critique: trimCritique(String(parsed.critique || "")),
    };
  });

// Force a single sentence, ≤14 words.
function trimCritique(raw: string): string {
  const first = raw.replace(/\s+/g, " ").trim().split(/(?<=[.!?])\s+/)[0] ?? "";
  const words = first.split(" ").filter(Boolean);
  if (words.length <= 14) return first;
  return words.slice(0, 14).join(" ").replace(/[,;:.!?]+$/, "") + ".";
}
