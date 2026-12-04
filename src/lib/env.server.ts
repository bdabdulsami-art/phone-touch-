import { LEGAL_CONTACT } from "@/lib/legal";

export function env(key: string): string | undefined {
  const v = process.env[key]?.trim();
  return v || undefined;
}

/**
 * Workspace preview vs deployed app. The deployer writes GROK_PROJECT_ID on
 * every publish; the sandbox preview never has it. Single source of truth for
 * the split — gate audience, gate endpoints and connector-token semantics all
 * key off this predicate.
 */
export function isWorkspacePreview(): boolean {
  return !env("GROK_PROJECT_ID");
}

/**
 * Web Push (VAPID) config — fixes-12 item 5.
 * Reads VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY (+ optional VAPID_SUBJECT)
 * from server env. Returns null when the keys are not configured: callers
 * must degrade gracefully (no public key to the client, no send attempt)
 * and never throw into an order flow. The private key is never sent to
 * the client — only the public key leaves the server (via getPushPublicKey).
 * VAPID_SUBJECT defaults to the site's public contact email (mailto:).
 */
export function vapidPushConfig(): { publicKey: string; privateKey: string; subject: string } | null {
  const publicKey = env("VAPID_PUBLIC_KEY");
  const privateKey = env("VAPID_PRIVATE_KEY");
  if (!publicKey || !privateKey) return null;
  return {
    publicKey,
    privateKey,
    subject: env("VAPID_SUBJECT") ?? `mailto:${LEGAL_CONTACT.email}`,
  };
}

/**
 * Firebase Cloud Messaging (FCM) config — ws2-push, app notifications.
 * Reads the Firebase service-account fields from server env:
 * FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY.
 * Returns null when any of them is missing: callers must degrade
 * gracefully (no FCM send attempt) and never throw into an order flow.
 * The service-account private key is never sent to the client — it only
 * leaves the server as a signed credential to Google's FCM API.
 * FIREBASE_PRIVATE_KEY is stored with literal `\n` escapes in env vars
 * (Vercel), so the escapes are converted back to real newlines here.
 */
export function fcmConfig(): {
  projectId: string;
  clientEmail: string;
  privateKey: string;
} | null {
  const projectId = env("FIREBASE_PROJECT_ID");
  const clientEmail = env("FIREBASE_CLIENT_EMAIL");
  const privateKey = env("FIREBASE_PRIVATE_KEY");
  if (!projectId || !clientEmail || !privateKey) return null;
  return { projectId, clientEmail, privateKey: privateKey.replace(/\\n/g, "\n") };
}
