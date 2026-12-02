import crypto from "crypto";
import { CookieOptions, Request } from "express";

export const secureCookies = () =>
  process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE === "true" : process.env.NODE_ENV === "production";

// The __Host- prefix makes browsers refuse the cookie unless it is Secure,
// host-only and scoped to "/", so it cannot be set or overridden by a subdomain.
export const cookieName = (name: string) => (secureCookies() ? `__Host-${name}` : name);

export const baseCookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: secureCookies(),
  sameSite: "strict",
  path: "/",
});

export const readCookie = (req: Request, name: string): string | null => {
  const value = req.cookies?.[cookieName(name)];
  return typeof value === "string" && value.length > 0 && value.length <= 100 ? value : null;
};

export const randomToken = () => crypto.randomBytes(32).toString("base64url");

export const hashToken = (token: string) => crypto.createHash("sha256").update(token).digest("hex");
