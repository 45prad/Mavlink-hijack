// server.js (Corrected)
import express from "express";
import bodyParser from "body-parser";
import { WebSocketServer } from "ws";
import { createServer } from "http";
import WebSocket from "ws";

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

app.use(bodyParser.json());
app.use(express.static("public"));

// Initial state of the drone's telemetry
let currentTelemetry = {
  velocity: { vx: 0, vy: 0, vz: 0 },
  altitude: 15.5,
  battery: 87,
  connection: "Ground Station",
  status: "Connected",
  lastUpdate: new Date().toISOString(),
  isCompromised: false, // Start in a secure state
};

// --- WebSocket connection to Unity ---
const unityWss = new WebSocketServer({ port: 9000 });
let unitySocket = null;

unityWss.on('connection', (ws) => {
  console.log('✅ Unity connected to WebSocket server (port 9000)');
  unitySocket = ws;
  ws.on('close', () => {
    console.log('🔴 Unity disconnected');
    unitySocket = null;
  });
  ws.on('error', (err) => {
    console.error('⚠️ Unity connection error:', err.message);
  });
});

// Function to send a "hijack" alert to Unity
function sendHijackToUnity() {
  const payload = "hijack";
  if (unitySocket && unitySocket.readyState === WebSocket.OPEN) {
    unitySocket.send(payload);
    console.log(`📤 Sent '${payload}' to Unity`);
  } else {
    console.warn("⚠️ Unity socket not open — cannot send 'hijack'.");
  }
}

// Function to broadcast the latest telemetry to all dashboard clients
function broadcastTelemetry() {
  const data = JSON.stringify({
    type: "telemetry_update",
    data: currentTelemetry,
  });
  wss.clients.forEach((client) => {
    if (client.readyState === client.OPEN) {
      client.send(data);
    }
  });
}

// --- MAVLink Telemetry Endpoint ---
// This is the core logic that processes data from mav_relay.py
// Enhanced attack detection in server.js
app.post("/api/telemetry", (req, res) => {
    const incomingData = req.body;

    // Enhanced attack detection
    const isAttack = incomingData.is_attack;
    const attackType = incomingData.attack_type;

    if (isAttack && !currentTelemetry.isCompromised) {
        currentTelemetry.isCompromised = true;
        currentTelemetry.attackType = attackType;
        console.log(`🚨 SECURITY BREACH: ${attackType} from System ID ${incomingData.sysid}`);
        sendHijackToUnity();
    }

    // Update telemetry with real data
    currentTelemetry = {
        ...currentTelemetry,
        velocity: {
            vx: incomingData.vx || currentTelemetry.velocity.vx,
            vy: incomingData.vy || currentTelemetry.velocity.vy, 
            vz: incomingData.vz || currentTelemetry.velocity.vz,
        },
        connection: isAttack ? "ATTACK IN PROGRESS" : "Ground Station",
        status: isAttack ? `COMPROMISED: ${attackType}` : "Connected",
        lastUpdate: new Date().toISOString(),
    };

    broadcastTelemetry();
    res.sendStatus(200);
});


// --- Periodic Dummy Updates (for visual feedback) ---
// This interval now ONLY updates non-critical visual data like altitude.
// It will RESPECT the compromised state set by the API endpoint.
setInterval(() => {
  currentTelemetry.altitude = 10 + Math.random() * 10;
  currentTelemetry.battery = Math.max(10, currentTelemetry.battery - 0.1);
  broadcastTelemetry();
}, 2000);


// --- Standard Server Setup ---
app.get("/", (req, res) => {
  res.sendFile(process.cwd() + "/public/index.html");
});

wss.on("connection", (ws) => {
  console.log("📡 New dashboard client connected");
  ws.send(JSON.stringify({ type: "telemetry_update", data: currentTelemetry }));
});

server.listen(3000, () => {
  console.log("✅ Dashboard running on http://localhost:3000");
  console.log("🔌 Unity client should connect to ws://localhost:9000");
});