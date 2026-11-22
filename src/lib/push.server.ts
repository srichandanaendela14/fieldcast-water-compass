// Server-only Web Push helpers (VAPID). Keys are derived from the VAPID_SEED secret.
import { p256 } from "@noble/curves/nist.js";
import { buildPushPayload } from "@block65/webcrypto-web-push";

function b64url(bytes: Uint8Array) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

let cached: { publicKey: string; privateKey: string } | null = null;

export async function getVapidKeys() {
  if (cached) return cached;
  const seed = process.env["VAPID_SEED"];
  if (!seed) throw new Error("VAPID_SEED is not configured");
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`agriclimate-vapid:${seed}`)));
  const pub = p256.getPublicKey(d, false);
  cached = { publicKey: b64url(pub), privateKey: b64url(d) };
  return cached;
}

export interface StoredSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushContent {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

/** Sends one push. Returns "gone" when the browser subscription expired and should be deleted. */
export async function sendPush(sub: StoredSubscription, content: PushContent): Promise<"ok" | "gone" | "error"> {
  const keys = await getVapidKeys();
  const payload = await buildPushPayload(
    { data: { ...content }, options: { ttl: 3 * 3600, urgency: "high" } },
    { endpoint: sub.endpoint, expirationTime: null, keys: { p256dh: sub.p256dh, auth: sub.auth } },
    { subject: "mailto:alerts@agriclimate.app", publicKey: keys.publicKey, privateKey: keys.privateKey },
  );
  try {
    const res = await fetch(sub.endpoint, payload);
    if (res.status === 404 || res.status === 410) return "gone";
    if (!res.ok) {
      console.error("Push failed", res.status, await res.text().catch(() => ""));
      return "error";
    }
    return "ok";
  } catch (err) {
    console.error("Push request error", err);
    return "error";
  }
}
