export const TERMS_VERSION = "2026-11";

export const LEGAL_CONTACT = {
  name: "فريق لمسة",
  email: "abdelsamie963@gmail.com",
  phone: "+201061423907",
  whatsapp: "https://wa.me/201061423907",
  reply: "نرد خلال 24 ساعة",
} as const;

export function consentOf(value: unknown): { version: string } {
  if (value !== true) throw new Error("وافق على الشروط وسياسة الخصوصية");
  return { version: TERMS_VERSION };
}

export function isDeletionAdmin(email: string | null | undefined, raw: string | undefined): boolean {
  const normalized = email?.trim().toLowerCase() ?? "";
  if (!normalized || !raw?.trim()) return false;
  const allowed = raw
    .split(",")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes(normalized);
}
