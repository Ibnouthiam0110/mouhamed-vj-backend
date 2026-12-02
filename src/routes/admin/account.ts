import bcrypt from "bcrypt";
import express from "express";
import { AppDataSource } from "../../data-source";
import { asyncHandler, HttpError, isUuid } from "../../lib/http";
import { passwordProblem } from "../../lib/password";
import { optionalText, parse, z } from "../../lib/validation";
import { passwordCheckLimiter } from "../../middleware/security";
import { AdminUser } from "../../models/AdminUser";
import { findTrustedDevice, forgetOtherDevices } from "../../services/devices";
import { clearSessionCookie, listSessions, revokeOtherSessions, revokeSession } from "../../services/sessions";
import { BCRYPT_COST, serializeAdmin } from "./auth";

const router = express.Router();
const users = () => AppDataSource.getRepository(AdminUser);

const currentUser = async (id: string) => {
  const user = await users().findOne({ where: { id } });
  if (!user) throw new HttpError(401, "Votre session a expiré. Reconnectez-vous.");
  return user;
};

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json(serializeAdmin(await currentUser(req.admin!.id)));
  })
);

const profileSchema = z.object({
  name: optionalText(120),
  email: z.string().trim().toLowerCase().max(254).pipe(z.email("Adresse e-mail invalide.")).optional(),
  currentPassword: z.string().max(200).optional(),
});

router.patch(
  "/",
  passwordCheckLimiter,
  asyncHandler(async (req, res) => {
    const input = parse(profileSchema, req.body);
    const user = await currentUser(req.admin!.id);

    if (input.email && input.email !== user.email.toLowerCase()) {
      if (!input.currentPassword || !(await bcrypt.compare(input.currentPassword, user.passwordHash))) {
        throw new HttpError(400, "Confirmez avec votre mot de passe actuel pour changer d'adresse e-mail.", {
          currentPassword: "Mot de passe incorrect.",
        });
      }
      const taken = await users()
        .createQueryBuilder("user")
        .where("LOWER(user.email) = :email AND user.id != :id", { email: input.email, id: user.id })
        .getExists();
      if (taken) throw new HttpError(409, "Cette adresse e-mail est déjà utilisée.", { email: "Adresse déjà utilisée." });
      user.email = input.email;
    }
    if (input.name !== undefined) user.name = input.name;

    res.json(serializeAdmin(await users().save(user)));
  })
);

const passwordSchema = z.object({
  currentPassword: z.string({ error: "Indiquez votre mot de passe actuel." }).min(1, "Indiquez votre mot de passe actuel.").max(200),
  newPassword: z.string({ error: "Choisissez un nouveau mot de passe." }).max(200),
});

router.post(
  "/password",
  passwordCheckLimiter,
  asyncHandler(async (req, res) => {
    const { currentPassword, newPassword } = parse(passwordSchema, req.body);
    const user = await currentUser(req.admin!.id);

    if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
      throw new HttpError(400, "Le mot de passe actuel est incorrect.", { currentPassword: "Mot de passe incorrect." });
    }
    const problem = passwordProblem(newPassword, user.email);
    if (problem) throw new HttpError(400, problem, { newPassword: problem });
    if (await bcrypt.compare(newPassword, user.passwordHash)) {
      throw new HttpError(400, "Le nouveau mot de passe doit être différent de l'actuel.", {
        newPassword: "Identique au mot de passe actuel.",
      });
    }

    user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
    user.passwordChangedAt = new Date();
    await users().save(user);
    // Every other device has to sign in again with the new password before it is trusted again.
    await revokeOtherSessions(user.id, req.admin!.sessionId);
    const device = await findTrustedDevice(req);
    await forgetOtherDevices(user.id, device?.userId === user.id ? device : null);

    res.json(serializeAdmin(user));
  })
);

router.get(
  "/sessions",
  asyncHandler(async (req, res) => {
    const sessions = await listSessions(req.admin!.id);
    res.json(
      sessions.map((session) => ({
        id: session.id,
        current: session.id === req.admin!.sessionId,
        userAgent: session.userAgent,
        ip: session.ip,
        createdAt: session.createdAt,
        lastSeenAt: session.lastSeenAt,
        expiresAt: session.expiresAt,
      }))
    );
  })
);

router.post(
  "/sessions/revoke-others",
  asyncHandler(async (req, res) => {
    await revokeOtherSessions(req.admin!.id, req.admin!.sessionId);
    const device = await findTrustedDevice(req);
    await forgetOtherDevices(req.admin!.id, device?.userId === req.admin!.id ? device : null);
    res.status(204).end();
  })
);

router.delete(
  "/sessions/:id",
  asyncHandler(async (req, res) => {
    if (!isUuid(req.params.id)) throw new HttpError(404, "Session introuvable.");
    const removed = await revokeSession(req.admin!.id, req.params.id);
    if (!removed) throw new HttpError(404, "Session introuvable.");
    if (req.params.id === req.admin!.sessionId) clearSessionCookie(res);
    res.status(204).end();
  })
);

export default router;
