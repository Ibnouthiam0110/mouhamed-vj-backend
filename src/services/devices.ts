import { Request, Response } from "express";
import { AppDataSource } from "../data-source";
import { baseCookieOptions, cookieName, hashToken, randomToken, readCookie } from "../lib/cookies";
import { AdminDevice } from "../models/AdminDevice";

const DEVICE_COOKIE = "vj_device";
const YEAR = 365 * 24 * 60 * 60 * 1000;
// A remembered browser that keeps failing loses its status, so a stolen cookie
// cannot be used to guess the password indefinitely.
const MAX_DEVICE_FAILURES = 10;

const devices = () => AppDataSource.getRepository(AdminDevice);

export const findTrustedDevice = async (req: Request) => {
  const token = readCookie(req, DEVICE_COOKIE);
  if (!token) return null;
  return devices().findOne({ where: { tokenHash: hashToken(token) }, relations: { user: true } });
};

export const trustDevice = async (res: Response, userId: string, current: AdminDevice | null) => {
  if (current) {
    await devices().update(current.id, { lastUsedAt: new Date(), failedLoginAttempts: 0 });
    return;
  }
  const token = randomToken();
  await devices().save(
    devices().create({ tokenHash: hashToken(token), userId, lastUsedAt: new Date(), failedLoginAttempts: 0 })
  );
  res.cookie(cookieName(DEVICE_COOKIE), token, { ...baseCookieOptions(), expires: new Date(Date.now() + YEAR) });
};

export const recordDeviceFailure = async (device: AdminDevice) => {
  // For UPDATE statements TypeORM returns [rows, affectedCount].
  const [rows] = await AppDataSource.query(
    `UPDATE admin_devices SET "failedLoginAttempts" = "failedLoginAttempts" + 1 WHERE id = $1
     RETURNING "failedLoginAttempts"`,
    [device.id]
  );
  if (Number(rows?.[0]?.failedLoginAttempts ?? 0) >= MAX_DEVICE_FAILURES) {
    await devices().delete(device.id);
  }
};

export const forgetOtherDevices = async (userId: string, keep: AdminDevice | null) => {
  const query = devices().createQueryBuilder().delete().where('"userId" = :userId', { userId });
  if (keep) query.andWhere("id != :keep", { keep: keep.id });
  await query.execute();
};

export const purgeUnusedDevices = async () => {
  await AppDataSource.query(`DELETE FROM admin_devices WHERE "lastUsedAt" < NOW() - INTERVAL '1 year'`);
};
