/**
 * APEX PRIME — Full-Stack Server Entry Point
 * Express server + WebSocket market state broadcaster + Vite dev middleware
 */

import express from "express";
import http from "http";
import { WebSocketServer, WebSocket } from "ws";
import path from "path";
import { fileURLToPath } from "url";
import { apiRouter } from "./src/server/routes/apiRouter.ts";
import { AnalysisCoordinator } from "./src/server/analysis/index.ts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const server = http.createServer(app);
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json());

  // Mount API router
  app.use("/api", apiRouter);

  // WebSocket Server for streaming live APEX analysis state to frontend clients
  const wss = new WebSocketServer({ server, path: "/ws/market" });
  const coordinator = AnalysisCoordinator.getInstance();

  wss.on("connection", (ws: WebSocket) => {
    // Send immediate snapshot upon client connect
    try {
      ws.send(JSON.stringify({ type: "state", data: coordinator.getState() }));
    } catch {
      // Ignored
    }

    ws.on("message", async (raw: string) => {
      try {
        const msg = JSON.parse(raw.toString());
        if (msg.type === "ping") {
          ws.send(JSON.stringify({ type: "pong" }));
        } else if (msg.type === "select_market") {
          await coordinator.selectMarket(msg.symbol, msg.timeframe);
        }
      } catch {
        // Ignored
      }
    });
  });

  // Subscribe coordinator updates and broadcast to connected UI clients
  coordinator.subscribe((state) => {
    const payload = JSON.stringify({ type: "state", data: state });
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        try {
          client.send(payload);
        } catch {
          // Client might be disconnecting
        }
      }
    }
  });

  // Initialize default market selection in IDLE mode
  try {
    await coordinator.selectMarket("BTCUSD", "1m");
  } catch (err) {
    console.warn("[Server] Initial market select notice:", err);
  }

  // Vite middleware in dev or static files in production
  if (process.env.NODE_ENV === "production") {
    app.use(express.static(path.resolve(__dirname, "dist")));
    app.get("*", (_req, res) => {
      res.sendFile(path.resolve(__dirname, "dist", "index.html"));
    });
  } else {
    const { createServer } = await import("vite");
    const vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  }

  server.listen(port, "0.0.0.0", () => {
    console.log(`[APEX PRIME] Server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error("[APEX PRIME] Server failed to start:", err);
  process.exit(1);
});
