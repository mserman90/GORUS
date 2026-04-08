import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import axios from "axios";
import path from "path";

const PORT = 3000;
const SOURCES = {
  ADSB_LOL: "https://api.adsb.lol/v2/lat/39.0/lon/35.0/dist/500",
  OPENSKY: "https://opensky-network.org/api/states/all?lamin=35.0&lomin=25.0&lamax=43.0&lomax=45.0"
};

async function startServer() {
  const app = express();
  const server = createServer(app);
  const wss = new WebSocketServer({ server });

  // API routes
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok" });
  });

  // WebSocket handling
  let cachedData: any = null;
  let currentSource = "ADSB_LOL";
  let errorCount = 0;

  const fetchFromADSB_LOL = async () => {
    const response = await axios.get(SOURCES.ADSB_LOL, {
      timeout: 10000,
      headers: { 'User-Agent': 'TurkSky-Intel-Dashboard/1.0' }
    });
    if (response.data && response.data.ac) {
      return response.data.ac.map((ac: any) => ({
        id: ac.hex,
        callsign: ac.flight?.trim() || "UNKN",
        origin: ac.t || "ADS-B",
        lon: ac.lon,
        lat: ac.lat,
        alt: ac.alt_baro || ac.alt_geom || 0,
        vel: ac.gs || 0,
        hdg: ac.track || 0,
        sqk: ac.squawk || "0000",
        status: ac.squawk === "7700" ? "EMRG" : "OK",
      }));
    }
    throw new Error("Invalid ADSB.lol response");
  };

  const fetchFromOpenSky = async () => {
    const response = await axios.get(SOURCES.OPENSKY, { timeout: 10000 });
    if (response.data && response.data.states) {
      return response.data.states.map((s: any) => ({
        id: s[0],
        callsign: s[1]?.trim() || "UNKN",
        origin: s[2] || "OpenSky",
        lon: s[5],
        lat: s[6],
        alt: s[7] || s[13] || 0,
        vel: s[9] || 0,
        hdg: s[10] || 0,
        sqk: s[14] || "0000",
        status: s[14] === "7700" ? "EMRG" : "OK",
      }));
    }
    throw new Error("Invalid OpenSky response");
  };

  const fetchAircraftData = async () => {
    try {
      // Try ADSB.lol first
      try {
        const data = await fetchFromADSB_LOL();
        cachedData = data;
        currentSource = "ADSB_LOL";
        errorCount = 0;
      } catch (e: any) {
        console.warn("ADSB.lol failed, trying OpenSky...", e.message);
        const data = await fetchFromOpenSky();
        cachedData = data;
        currentSource = "OPENSKY";
        errorCount = 0;
      }
    } catch (error: any) {
      errorCount++;
      console.error("All data sources failed:", error.message);
      // Keep cachedData but mark it as STALE
    }
    
    if (cachedData) {
      broadcast(cachedData, currentSource, errorCount > 0);
    }
  };

  const broadcast = (data: any, source: string, isStale: boolean) => {
    const payload = JSON.stringify({ 
      type: "AIRCRAFT_UPDATE", 
      data,
      meta: {
        source,
        timestamp: new Date().toISOString(),
        status: isStale ? "STALE" : "OPTIMAL"
      }
    });
    wss.clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  };

  // Poll every 10 seconds
  setInterval(fetchAircraftData, 10000);
  fetchAircraftData();

  wss.on("connection", (ws) => {
    console.log("Client connected to WebSocket");
    if (cachedData) {
      ws.send(JSON.stringify({ 
        type: "AIRCRAFT_UPDATE", 
        data: cachedData,
        meta: {
          source: currentSource,
          timestamp: new Date().toISOString(),
          status: errorCount > 0 ? "STALE" : "OPTIMAL"
        }
      }));
    }
    ws.on("close", () => console.log("Client disconnected"));
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
