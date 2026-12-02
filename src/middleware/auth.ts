import { NextFunction, Request, Response } from "express";
import { asyncHandler } from "../lib/http";
import { clearSessionCookie, findSession, readSessionToken } from "../services/sessions";

export type AdminContext = {
  id: string;
  email: string;
  name: string | null;
  role: "admin" | "editor";
  sessionId: string;
  mustChangePassword: boolean;
};

declare global {
  namespace Express {
    interface Request {
      admin?: AdminContext;
    }
  }
}

const unauthenticated = (res: Response) =>
  res.status(401).json({ error: "Votre session a expiré. Reconnectez-vous.", code: "UNAUTHENTICATED" });

export const requireAuth = asyncHandler(async (req: Request, res: Response, next: NextFunction) => {
  const token = readSessionToken(req);
  if (!token) return unauthenticated(res);

  const session = await findSession(token);
  if (!session) {
    clearSessionCookie(res);
    return unauthenticated(res);
  }

  req.admin = {
    id: session.user.id,
    email: session.user.email,
    name: session.user.name,
    role: session.user.role,
    sessionId: session.id,
    mustChangePassword: !session.user.passwordChangedAt,
  };
  next();
});

// An account still using a password given by someone else (first account, reset from
// the command line) can only read its session and choose its own password.
const ALLOWED_WITH_TEMPORARY_PASSWORD = new Set(["GET /session", "GET /account", "POST /account/password"]);

export const requirePersonalPassword = (req: Request, res: Response, next: NextFunction) => {
  if (!req.admin?.mustChangePassword) return next();
  const route = `${req.method} ${req.path.replace(/\/+$/, "") || "/"}`;
  if (ALLOWED_WITH_TEMPORARY_PASSWORD.has(route)) return next();
  res.status(403).json({
    error: "Choisissez votre mot de passe personnel avant de continuer.",
    code: "PASSWORD_CHANGE_REQUIRED",
  });
};

export const requireRole =
  (role: AdminContext["role"]) => (req: Request, res: Response, next: NextFunction) => {
    if (req.admin?.role !== role) {
      return res.status(403).json({ error: "Vous n'avez pas les droits nécessaires pour cette action." });
    }
    next();
  };
