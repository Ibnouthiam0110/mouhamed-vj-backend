import bcrypt from "bcrypt";
import express from "express";
import { AppDataSource } from "../../data-source";
import { asyncHandler, clientIp, HttpError } from "../../lib/http";
import { parse, z } from "../../lib/validation";
import {
  accountLoginLimiter,
  identifyLoginDevice,
  networkLoginLimiter,
  trustedLoginDevice,
} from "../../middleware/security";
import { AdminUser } from "../../models/AdminUser";
import { recordDeviceFailure, trustDevice } from "../../services/devices";
import {
  clearSessionCookie,
  createSession,
  readSessionToken,
  revokeSessionByToken,
  setSessionCookie,
} from "../../services/sessions";

export const BCRYPT_COST = 12;
const INVALID_CREDENTIALS = "Adresse e-mail ou mot de passe incorrect.";

// Compared against when the e-mail is unknown, so the response time does not
// reveal which addresses have an account.
const dummyHash = bcrypt.hash("not-a-real-password", BCRYPT_COST);

export const serializeAdmin = (user: AdminUser) => ({
  id: user.id,
  email: user.email,
  name: user.name,
  role: user.role,
  lastLogin: user.lastLogin,
  passwordChangedAt: user.passwordChangedAt,
  mustChangePassword: !user.passwordChangedAt,
});

export const findAdminByEmail = (email: string) =>
  AppDataSource.getRepository(AdminUser)
    .createQueryBuilder("user")
    .where("LOWER(user.email) = :email", { email: email.trim().toLowerCase() })
    .getOne();

const loginSchema = z.object({
  email: z.string({ error: "Indiquez votre adresse e-mail." }).trim().toLowerCase().min(1, "Indiquez votre adresse e-mail.").max(254),
  password: z.string({ error: "Indiquez votre mot de passe." }).min(1, "Indiquez votre mot de passe.").max(200),
  remember: z.boolean().optional().default(false),
});

const router = express.Router();

router.post(
  "/login",
  identifyLoginDevice,
  networkLoginLimiter,
  accountLoginLimiter,
  asyncHandler(async (req, res) => {
    const { email, password, remember } = parse(loginSchema, req.body);
    const user = await findAdminByEmail(email);

    if (!user) {
      await bcrypt.compare(password, await dummyHash);
      throw new HttpError(401, INVALID_CREDENTIALS);
    }

    const device = trustedLoginDevice(res);
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      if (device) await recordDeviceFailure(device);
      console.warn(`Failed sign-in for ${user.email} from ${clientIp(req) || "unknown address"}.`);
      throw new HttpError(401, INVALID_CREDENTIALS);
    }

    user.lastLogin = new Date();
    // Accounts created by the first seed script used a lower bcrypt cost.
    if (bcrypt.getRounds(user.passwordHash) < BCRYPT_COST) {
      user.passwordHash = await bcrypt.hash(password, BCRYPT_COST);
    }
    await AppDataSource.getRepository(AdminUser).save(user);

    await trustDevice(res, user.id, device?.userId === user.id ? device : null);
    const { token, session } = await createSession(user, req, remember);
    setSessionCookie(res, token, session);
    res.json({ user: serializeAdmin(user) });
  })
);

router.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const token = readSessionToken(req);
    if (token) await revokeSessionByToken(token);
    clearSessionCookie(res);
    res.status(204).end();
  })
);

export default router;
