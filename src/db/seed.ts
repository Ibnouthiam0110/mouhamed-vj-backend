import "reflect-metadata";
import bcrypt from "bcrypt";
import { AppDataSource } from "../data-source";
import { passwordProblem } from "../lib/password";
import { AdminUser } from "../models/AdminUser";

// Creates the first administrator account from ADMIN_EMAIL / ADMIN_PASSWORD.
async function seedDatabase() {
  const email = (process.env.ADMIN_EMAIL || "admin@mouhamedev.sn").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  try {
    await AppDataSource.initialize();
    const adminRepository = AppDataSource.getRepository(AdminUser);

    const existingAdmin = await adminRepository
      .createQueryBuilder("user")
      .where("LOWER(user.email) = :email", { email })
      .getOne();

    if (existingAdmin) {
      console.log(`Un compte existe déjà pour ${existingAdmin.email} (${existingAdmin.role}).`);
      console.log("Pour changer son mot de passe : npm run admin:password");
    } else {
      const problem = password ? passwordProblem(password, email) : "ADMIN_PASSWORD est absent du fichier .env.";
      if (problem) throw new Error(`Impossible de créer le compte administrateur. ${problem}`);

      await adminRepository.save(
        adminRepository.create({
          email,
          passwordHash: await bcrypt.hash(password!, 12),
          role: "admin",
          // Temporary: a personal password is chosen at the first sign-in.
          passwordChangedAt: null,
        })
      );
      console.log(`Compte administrateur créé pour ${email}.`);
      console.log("Connectez-vous sur /admin avec le mot de passe défini dans ADMIN_PASSWORD :");
      console.log("un mot de passe personnel sera demandé à la première connexion.");
    }

    await AppDataSource.destroy();
    process.exit(0);
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

seedDatabase();
