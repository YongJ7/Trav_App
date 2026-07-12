import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import fs from "fs";
import path from "path";

const storePath = path.resolve(process.cwd(), "shared-trip-store.json");

const defaultTrip = {
  id: "trip-1",
  title: "여행을 시작하세요",
  startDate: "2026-05-16",
  endDate: "2026-05-19",
  participants: [
    { id: "you", name: "나" },
    { id: "partner", name: "여자친구" },
  ],
  visitPlaces: [],
  expenses: [],
};

function loadSharedTrip() {
  try {
    if (!fs.existsSync(storePath)) {
      fs.writeFileSync(storePath, JSON.stringify({ trip: defaultTrip }, null, 2), "utf8");
      return defaultTrip;
    }
    const raw = fs.readFileSync(storePath, "utf8");
    const parsed = JSON.parse(raw);
    return parsed?.trip ?? defaultTrip;
  } catch {
    return defaultTrip;
  }
}

function saveSharedTrip(trip: unknown) {
  try {
    fs.writeFileSync(storePath, JSON.stringify({ trip }, null, 2), "utf8");
  } catch {
    // ignore write failure in dev mode
  }
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: "shared-trip-api",
      configureServer(server) {
        let sharedTrip = loadSharedTrip();

        server.middlewares.use(async (req, res, next) => {
          if (!req.url?.startsWith("/api/shared-trip")) {
            return next();
          }

          if (req.method === "GET") {
            res.setHeader("Content-Type", "application/json");
            res.end(JSON.stringify({ trip: sharedTrip }));
            return;
          }

          if (req.method === "POST") {
            let body = "";
            req.on("data", (chunk) => {
              body += chunk;
            });
            req.on("end", () => {
              try {
                const parsed = JSON.parse(body || "{}");
                if (parsed?.trip) {
                  sharedTrip = parsed.trip;
                  saveSharedTrip(sharedTrip);
                  res.setHeader("Content-Type", "application/json");
                  res.end(JSON.stringify({ trip: sharedTrip }));
                  return;
                }
              } catch {
                // fall through to bad request
              }
              res.statusCode = 400;
              res.end(JSON.stringify({ error: "Invalid payload" }));
            });
            return;
          }

          res.statusCode = 405;
          res.end(JSON.stringify({ error: "Method Not Allowed" }));
        });
      },
    },
  ],
  server: {
    host: true,
    allowedHosts: [
      "september-dehydrate-that.ngrok-free.dev",
      "localhost",
      "127.0.0.1",
    ],
  },
});
