import "reflect-metadata";
import bcrypt from "bcrypt";
import readline from "readline";
import { AppDataSource } from "../data-source";
import { passwordProblem } from "../lib/password";
import { AdminDevice } from "../models/AdminDevice";
import { AdminSession } from "../models/AdminSession";
import { AdminUser } from "../models/AdminUser";

// Gives an administrator account a temporary password, creating the account if needed.
// Every open session is closed, and the password must be replaced by a personal one
// at the next sign-in.
//
//   npm run admin:password
//   npm run admin:password -- artiste@exemple.com

type MutableInterface = readline.Interface & { _writeToOutput?: (text: string) => void; output: NodeJS.WriteStream };

const ask = (question: string, hidden = false) =>
  new Promise<string>((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true }) as MutableInterface;
    let muted = false;
    if (hidden) {
      rl._writeToOutput = (text: string) => {
        if (!muted || text === "\r\n" || text === "\n") rl.output.write(text);
        else rl.output.write("*");
      };
    }
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
    muted = hidden;
  });

const fail = async (message: string) => {
  console.error(message);
  if (AppDataSource.isInitialized) await AppDataSource.destroy();
  process.exit(1);
};

async function main() {
  const email = (process.argv[2] || (await ask("Adresse e-mail du compte : "))).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail("Adresse e-mail invalide.");

  // A maintenance command never changes the structure of the database.
  AppDataSource.setOptions({ synchronize: false });
  await AppDataSource.initialize();
  const [schema] = await AppDataSource.query(`
    SELECT to_regclass('public.admin_sessions') IS NOT NULL
       AND to_regclass('public.admin_devices') IS NOT NULL
       AND EXISTS (
         SELECT 1 FROM information_schema.columns
          WHERE table_schema = 'public' AND table_name = 'admin_users' AND column_name = 'passwordChangedAt'
       ) AS ready`);
  if (!schema?.ready) {
    return fail(
      "La base de données n'est pas encore à jour. Démarrez une première fois le serveur dans cette version " +
        "(npm run dev, ou déploiement sur Render), puis relancez cette commande."
    );
  }
  const users = AppDataSource.getRepository(AdminUser);
  let user = await users.createQueryBuilder("user").where("LOWER(user.email) = :email", { email }).getOne();

  if (!user) {
    const answer = await ask(`Aucun compte pour ${email}. Le créer maintenant ? (o/N) `);
    if (!/^o(ui)?$/i.test(answer)) return fail("Opération annulée.");
    user = users.create({ email, role: "admin" });
  }

  const password = process.env.NEW_ADMIN_PASSWORD || (await ask("Nouveau mot de passe : ", true));
  if (!process.env.NEW_ADMIN_PASSWORD) {
    const confirmation = await ask("Confirmez le mot de passe : ", true);
    if (password !== confirmation) return fail("Les deux mots de passe ne correspondent pas.");
  }

  const problem = passwordProblem(password, email);
  if (problem) return fail(problem);

  user.passwordHash = await bcrypt.hash(password, 12);
  user.passwordChangedAt = null;
  const saved = await users.save(user);
  await AppDataSource.getRepository(AdminSession).delete({ userId: saved.id });
  await AppDataSource.getRepository(AdminDevice).delete({ userId: saved.id });

  console.log(`Mot de passe provisoire enregistré pour ${saved.email}.`);
  console.log("Les appareils connectés devront se reconnecter. À la prochaine connexion,");
  console.log("le titulaire du compte choisira son propre mot de passe.");
  await AppDataSource.destroy();
}

main().catch((error) => fail(error instanceof Error ? error.message : String(error)));
