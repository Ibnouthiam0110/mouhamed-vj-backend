import "reflect-metadata";
import path from "path";
import dotenv from "dotenv";
import { DataSource } from "typeorm";
import { AdminDevice } from "./models/AdminDevice";
import { AdminSession } from "./models/AdminSession";
import { AdminUser } from "./models/AdminUser";
import { Album } from "./models/Album";
import { Artist } from "./models/Artist";
import { BlogPost } from "./models/BlogPost";
import { Concert } from "./models/Concert";
import { Gallery } from "./models/Gallery";
import { MediaFile } from "./models/MediaFile";
import { Song } from "./models/Song";

dotenv.config();

const isProd = process.env.NODE_ENV === "production";

// Render (and most hosted Postgres) require SSL. DB_SSL lets a developer force it
// on or off, for example to run a script locally against the production database.
const sslOption = () => {
  if (process.env.DB_SSL === "true") return { rejectUnauthorized: false };
  if (process.env.DB_SSL === "false") return false;
  return isProd ? { rejectUnauthorized: false } : false;
};

// ".ts" when running through ts-node, ".js" once compiled to dist/
const ext = path.extname(__filename);

// The schema follows the models automatically (new tables and columns are added at
// startup). DB_SYNCHRONIZE=false turns this off, for example on a copy of the database.
const synchronize = process.env.DB_SYNCHRONIZE !== "false";

export const AppDataSource = new DataSource({
  type: "postgres",
  // Prefer a single DATABASE_URL if provided (Render gives you this),
  // otherwise fall back to individual host/port/user/pass vars.
  ...(process.env.DATABASE_URL
    ? { url: process.env.DATABASE_URL }
    : {
        host: process.env.DB_HOST || "localhost",
        port: parseInt(process.env.DB_PORT || "5432"),
        username: process.env.DB_USERNAME || "postgres",
        password: process.env.DB_PASSWORD || "postgres",
        database: process.env.DB_NAME || "mouhamed_vj",
      }),
  ssl: sslOption(),
  synchronize,
  logging: false,
  entities: [AdminUser, AdminSession, AdminDevice, Artist, Album, Song, BlogPost, Concert, Gallery, MediaFile],
  migrations: [path.join(__dirname, "db", "migrations", `*${ext}`)],
});
