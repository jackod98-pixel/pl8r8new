import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { z } from "zod";

const heckleSchema = z.object({
  name: z.string().trim().min(1, "Name required").max(80),
  email: z.string().trim().email("Invalid email").max(160),
  comment: z.string().trim().min(3, "Comment too short").max(1000),
  // simple honeypot — bots fill hidden fields; humans don't
  website: z.string().max(0).optional().or(z.literal("")),
});

// Per-IP in-memory rate limit. Stateless workers reset this between cold
// starts, but it still blunts naive flooding from a single client.
const HITS = new Map<string, { count: number; resetAt: number }>();
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 3;

function getClientIp(req: Request): string {
  return (
    req.headers.get("cf-connecting-ip") ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function rateLimited(ip: string): boolean {
  const now = Date.now();
  const entry = HITS.get(ip);
  if (!entry || entry.resetAt < now) {
    HITS.set(ip, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MAX_PER_WINDOW;
}

export const submitHeckle = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => heckleSchema.parse(data))
  .handler(async ({ data }) => {
    const req = getRequest();
    const ip = getClientIp(req);
    if (rateLimited(ip)) {
      return { ok: false as const, error: "Too many submissions. Try again in a minute." };
    }
    if (data.website) {
      // Honeypot triggered — silently accept so bots don't iterate.
      return { ok: true as const };
    }
    // No durable storage wired up yet — log to server output. Visible in
    // server function logs; safe (no DB exposure) and easy to upgrade later.
    console.log("[HECKLE]", JSON.stringify({
      ip, ts: new Date().toISOString(),
      name: data.name, email: data.email, comment: data.comment,
    }));
    return { ok: true as const };
  });
