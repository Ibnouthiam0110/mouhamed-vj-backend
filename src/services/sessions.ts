import { Request, Response } from "express";
import { LessThan } from "typeorm";
import { AppDataSource } from "../data-source";
import { baseCookieOptions, cookieName, hashToken, randomToken, readCookie } from "../lib/cookies";
import { clientIp } from "../lib/http";
import { AdminSession } from "../models/AdminSession";
import { AdminUser } from "../models/AdminUser";

const HOUR = 60 * 60 * 1000;
const SESSION_TTL = 12 * HOUR;
const PERSISTENT_SESSION_TTL = 30 * 24 * HOUR;
const TOUCH_INTERVAL = 5 * 60 * 1000;
const SESSION_COOKIE = "vj_admin";

const sessions = () => AppDataSource.getRepository(AdminSession);

export const createSession = async (user: AdminUser, req: Request, persistent: boolean) => {
  const token = randomToken();
  const now = new Date();
  const session = await sessions().save(
    sessions().create({
      tokenHash: hashToken(token),
      userId: user.id,
      userAgent: req.get("user-agent")?.slice(0, 300) || null,
      ip: clientIp(req) || null,
      persistent,
      expiresAt: new Date(now.getTime() + (persistent ? PERSISTENT_SESSION_TTL : SESSION_TTL)),
      lastSeenAt: now,
    })
  );
  return { token, session };
};

export const setSessionCookie = (res: Response, token: string, session: AdminSession) => {
  res.cookie(cookieName(SESSION_COOKIE), token, {
    ...baseCookieOptions(),
    // Without "Rester connecté" the cookie disappears when the browser is closed.
    ...(session.persistent ? { expires: session.expiresAt } : {}),
  });
};

export const clearSessionCookie = (res: Response) => {
  res.clearCookie(cookieName(SESSION_COOKIE), baseCookieOptions());
};

export const readSessionToken = (req: Request) => readCookie(req, SESSION_COOKIE);

export const findSession = async (token: string) => {
  const session = await sessions().findOne({
    where: { tokenHash: hashToken(token) },
    relations: { user: true },
  });
  if (!session || !session.user) return null;

  if (session.expiresAt.getTime() <= Date.now()) {
    await sessions().delete(session.id);
    return null;
  }

  if (Date.now() - session.lastSeenAt.getTime() > TOUCH_INTERVAL) {
    session.lastSeenAt = new Date();
    await sessions().update(session.id, { lastSeenAt: session.lastSeenAt });
  }
  return session;
};

export const revokeSessionByToken = async (token: string) => {
  await sessions().delete({ tokenHash: hashToken(token) });
};

export const revokeSession = async (userId: string, sessionId: string) => {
  const result = await sessions().delete({ id: sessionId, userId });
  return (result.affected ?? 0) > 0;
};

export const revokeOtherSessions = async (userId: string, keepSessionId: string) => {
  await sessions()
    .createQueryBuilder()
    .delete()
    .where('"userId" = :userId', { userId })
    .andWhere("id != :keep", { keep: keepSessionId })
    .execute();
};

export const listSessions = (userId: string) =>
  sessions().find({ where: { userId }, order: { lastSeenAt: "DESC" } });

export const purgeExpiredSessions = async () => {
  await sessions().delete({ expiresAt: LessThan(new Date()) });
};
