import "reflect-metadata";
import fs from "fs";
import path from "path";
import cookieParser from "cookie-parser";
import cors from "cors";
import express from "express";
import helmet from "helmet";
import { AppDataSource } from "./data-source";
import { HttpError } from "./lib/http";
import { adminPageHeaders, publicCorsOrigins } from "./middleware/security";
import adminRoutes from "./routes/admin";
import mediaRoutes from "./routes/media";
import publicRoutes from "./routes/public";
import { markPastConcerts } from "./services/concerts";
import { purgeUnusedDevices } from "./services/devices";
import { prepareMediaStorage, purgeOrphanMedia } from "./services/media";
import { purgeExpiredSessions } from "./services/sessions";
import { numberAlbumTracks } from "./services/tracks";

export { AppDataSource };

const isProd = process.env.NODE_ENV === "production";
const PORT = process.env.PORT || 3000;

const app = express();

// Render (like most hosts) puts a proxy in front of the app. TRUST_PROXY is the number
// of proxies between the visitor and the app: it decides which address is taken as the
// visitor's IP (sign-in limits, list of connected devices) and lets Express see HTTPS.
// A list of addresses or subnets is also accepted, or "false" when there is no proxy.
const trustProxySetting = (value = "1"): number | string | false => {
  const setting = value.trim().toLowerCase();
  if (/^\d+$/.test(setting)) return Number(setting);
  if (setting === "false" || setting === "") return false;
  if (setting === "true") {
    // Trusting every proxy would let anyone choose the IP address the app sees.
    console.warn("TRUST_PROXY=true is not supported, using 1. Set the number of proxies instead.");
    return 1;
  }
  return value;
};
app.set("trust proxy", trustProxySetting(process.env.TRUST_PROXY));
app.disable("x-powered-by");

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: "same-site" },
  })
);
app.use(cookieParser());

// Admin API: same origin only, no CORS.
app.use("/api/admin", adminRoutes);

// Public API read by the showcase site.
app.use(
  "/api",
  cors({ origin: publicCorsOrigins(), methods: ["GET", "HEAD", "OPTIONS"] }),
  express.json({ limit: "100kb" }),
  publicRoutes
);

app.use("/media", mediaRoutes);

// Legacy local uploads folder.
app.use(
  "/uploads",
  express.static(path.join(__dirname, "../uploads"), {
    dotfiles: "deny",
    index: false,
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
    },
  })
);

// Admin interface (built by `npm run build:admin` into admin/dist).
const adminDist = path.resolve(__dirname, "..", "admin", "dist");
if (fs.existsSync(path.join(adminDist, "index.html"))) {
  const adminHeaders = adminPageHeaders();
  app.use(
    "/admin",
    adminHeaders,
    express.static(adminDist, {
      index: false,
      setHeaders: (res, filePath) => {
        const hashed = filePath.includes(`${path.sep}assets${path.sep}`);
        res.setHeader("Cache-Control", hashed ? "public, max-age=31536000, immutable" : "no-cache");
      },
    })
  );
  app.get(["/admin", "/admin/*"], adminHeaders, (req, res) => {
    if (req.path.startsWith("/admin/assets/")) return res.status(404).end();
    res.setHeader("Cache-Control", "no-store");
    res.sendFile(path.join(adminDist, "index.html"));
  });
} else if (isProd) {
  console.warn("Admin interface not found in admin/dist. Run `npm run build` to include it.");
}

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "OK", timestamp: new Date() });
});

app.use((_req, res) => {
  res.status(404).json({ error: "Not found" });
});

// Error handling middleware
app.use((err: any, req: express.Request, res: express.Response, _next: express.NextFunction) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, ...(err.fields ? { fields: err.fields } : {}) });
  }
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Requête invalide." });
  }
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ error: "Requête trop volumineuse." });
  }

  console.error(`${req.method} ${req.originalUrl}`, err);
  const isAdmin = req.originalUrl.startsWith("/api/admin");
  res.status(500).json({
    error: isAdmin ? "Une erreur inattendue est survenue. Réessayez dans un instant." : "Internal Server Error",
  });
});

const runMaintenance = async () => {
  try {
    await purgeExpiredSessions();
    await purgeUnusedDevices();
    await markPastConcerts();
    const numbered = await numberAlbumTracks();
    if (numbered > 0) console.log(`Gave a track number to ${numbered} song(s).`);
    const removed = await purgeOrphanMedia();
    if (removed > 0) console.log(`Removed ${removed} unused uploaded file(s).`);
  } catch (err) {
    console.error("Maintenance task failed:", err);
  }
};

// Initialize database and start server
AppDataSource.initialize()
  .then(async () => {
    console.log("Database connected");
    await prepareMediaStorage();

    const server = app.listen(PORT, () => {
      console.log(`Server running at http://localhost:${PORT}`);
    });
    // Large audio files can take a while to upload on a mobile connection.
    server.requestTimeout = 15 * 60 * 1000;

    void runMaintenance();
    setInterval(runMaintenance, 6 * 60 * 60 * 1000).unref();
  })
  .catch((err) => {
    console.error("Database connection failed:", err);
    process.exit(1);
  });
