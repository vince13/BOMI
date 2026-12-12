import { sessionCookieOptions } from "./session.server";

export const INVITE_COOKIE = "bomi_invite_token";
export const INVITE_COOKIE_MAX_AGE = 15 * 60;

export function inviteCookieOptions(maxAge = INVITE_COOKIE_MAX_AGE) {
  return { ...sessionCookieOptions(maxAge), path: "/" };
}
