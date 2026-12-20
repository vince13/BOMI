/** Digits with optional spaces and common phone punctuation, including Nigerian grouping. */
export const STOREFRONT_CONTACT_PHONE_PATTERN = /^[+()\-\s0-9]{5,32}$/;

export function normalizeStorefrontContactPhone(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

export function isStorefrontContactPhone(value: string): boolean {
  const normalized = normalizeStorefrontContactPhone(value);
  return normalized === "" || STOREFRONT_CONTACT_PHONE_PATTERN.test(normalized);
}

export const STOREFRONT_CONTACT_PHONE_HINT =
  "Use digits, with spaces if you like, for example 070 483 11757.";

export const STOREFRONT_CONTACT_PHONE_ERROR =
  "Enter a phone number using digits, spaces, +, parentheses or hyphens.";
