export const CONTACT_CATEGORIES = [
  "Pembayaran",
  "Akses kelas",
  "Login",
  "Refund",
  "Teknis",
  "Lainnya",
] as const;

export type ContactCategory = (typeof CONTACT_CATEGORIES)[number];

export function isContactCategory(value: string): value is ContactCategory {
  return (CONTACT_CATEGORIES as readonly string[]).includes(value);
}
