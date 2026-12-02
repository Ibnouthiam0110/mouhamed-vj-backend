import { NextFunction, Request, Response } from "express";
import rateLimit from "express-rate-limit";
import helmet from "helmet";
import { asyncHandler } from "../lib/http";
import { AdminDevice } from "../models/AdminDevice";
import { findTrustedDevice } from "../services/devices";

const isProd = () => process.env.NODE_ENV === "production";

const listFromEnv = (name: string) =>
  (process.env[name] || "")
    .split(",")
    .map((value) => value.trim().replace(/\/+$/, ""))
    .filter(Boolean);

export const publicSiteUrl = () => (process.env.PUBLIC_SITE_URL || "https://vj-mouhamed.vercel.app").replace(/\/+$/, "");

const DEFAULT_SITE_ORIGINS = [
  "http://localhost:5173",
  "http://localhost:5174",
  "https://vj-mouhamed.vercel.app",
  "https://vj-sable.vercel.app",
];

// Origins allowed to read the public API from the browser (the showcase site).
export const publicCorsOrigins = () => [
  ...new Set([...DEFAULT_SITE_ORIGINS, ...listFromEnv("CORS_ORIGIN"), publicSiteUrl()]),
];

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const refuse = (res: Response) => res.status(403).json({ error: "Requête refusée." });

// CSRF guard for the admin API, in addition to the SameSite=Strict session cookie.
// State-changing calls must come from the admin's own origin and carry a header
// that neither an HTML form nor a cross-site script can add without a CORS preflight.
export const verifyAdminRequest = (req: Request, res: Response, next: NextFunction) => {
  if (SAFE_METHODS.has(req.method)) return next();
  if (req.get("x-requested-with") !== "XMLHttpRequest") return refuse(res);

  const origin = req.get("origin");
  if (origin) {
    const allowed = new Set([`${req.protocol}://${req.get("host")}`, ...listFromEnv("ADMIN_ALLOWED_ORIGINS")]);
    if (!allowed.has(origin)) return refuse(res);
  }
  next();
};

export const noStore = (_req: Request, res: Response, next: NextFunction) => {
  res.setHeader("Cache-Control", "no-store");
  next();
};

const MINUTE = 60 * 1000;

const limiter = (windowMinutes: number, limit: number, message: string) =>
  rateLimit({
    windowMs: windowMinutes * MINUTE,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: message },
  });

export const adminApiLimiter = limiter(15, 2000, "Trop de requêtes. Patientez quelques minutes puis réessayez.");
export const uploadLimiter = limiter(60, 300, "Trop d'envois de fichiers en peu de temps. Réessayez dans une heure.");

// Sign-in protection.
//
// Wrong passwords are limited per network and per account. A browser where the account
// already signed in successfully is "remembered" (long-lived cookie) and is not subject
// to these limits: someone trying passwords elsewhere can slow down new devices, but can
// never lock the artist out of his own phone or computer.

const loginEmail = (req: Request) =>
  typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 254) : "";

export const identifyLoginDevice = asyncHandler(async (req, res, next) => {
  const device = await findTrustedDevice(req);
  const matches = Boolean(device?.user) && device!.user.email.toLowerCase() === loginEmail(req);
  res.locals.trustedDevice = matches ? device : null;
  next();
});

export const trustedLoginDevice = (res: Response) => (res.locals.trustedDevice as AdminDevice | null) ?? null;

const loginLimiter = (options: { limit: number; message: string; keyGenerator?: (req: Request) => string }) =>
  rateLimit({
    windowMs: 15 * MINUTE,
    limit: options.limit,
    // Only failed attempts count.
    skipSuccessfulRequests: true,
    skip: (_req, res) => trustedLoginDevice(res) !== null,
    ...(options.keyGenerator ? { keyGenerator: options.keyGenerator } : {}),
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: options.message },
  });

export const networkLoginLimiter = loginLimiter({
  limit: 20,
  message: "Trop de tentatives de connexion depuis ce réseau. Réessayez dans 15 minutes.",
});

// Addresses without an account are counted exactly like real ones, so the answer
// never reveals whether an account exists.
export const accountLoginLimiter = loginLimiter({
  limit: 5,
  keyGenerator: (req) => `account:${loginEmail(req)}`,
  message: "Trop de tentatives pour ce compte. Pour votre sécurité, réessayez dans 15 minutes.",
});

// Current password checks made from a signed-in session (password or e-mail change),
// so a stolen session cannot be used to guess the password and take over the account.
export const passwordCheckLimiter = rateLimit({
  windowMs: 15 * MINUTE,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `user:${req.admin?.id ?? ""}`,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Trop d'essais de mot de passe. Réessayez dans 15 minutes." },
});

// Headers for the admin single-page app (served from /admin).
export const adminPageHeaders = () => {
  const siteOrigin = new URL(publicSiteUrl()).origin;
  const csp = helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        // Older entries may point to images or songs hosted elsewhere (the public site, external links).
        imgSrc: ["'self'", "data:", "blob:", siteOrigin, "https:"],
        mediaSrc: ["'self'", "blob:", siteOrigin, "https:"],
        fontSrc: ["'self'"],
        connectSrc: ["'self'"],
        frameSrc: ["https://www.youtube-nocookie.com"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        baseUri: ["'self'"],
        objectSrc: ["'none'"],
        ...(isProd() ? { upgradeInsecureRequests: [] } : {}),
      },
    },
    referrerPolicy: { policy: "same-origin" },
    crossOriginEmbedderPolicy: false,
  });

  return (req: Request, res: Response, next: NextFunction) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");
    csp(req, res, next);
  };
};
