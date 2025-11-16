


// // server.js — Express + WebSocket dashboard
// import express from "express";
// import bodyParser from "body-parser";
// import { WebSocketServer } from 'ws';
// import { createServer } from 'http';

// const app = express();
// const server = createServer(app);
// const wss = new WebSocketServer({ server });

// app.use(bodyParser.json());
// app.use(express.static('public')); // Serve frontend files

// // Store current telemetry state
// let currentTelemetry = {
//   velocity: { vx: 0, vy: 0, vz: 0 },
//   altitude: 15.5,
//   direction: "North",
//   battery: 87,
//   connection: "Ground Station", // Start with Ground Station
//   position: { lat: 37.7749, lng: -122.4194 },
//   status: "Connected", // Start as Connected
//   lastUpdate: new Date().toISOString(),
//   isCompromised: false // Track if we've ever seen an attacker
// };

// // Broadcast to all connected WebSocket clients
// function broadcastTelemetry() {
//   const data = JSON.stringify({
//     type: 'telemetry_update',
//     data: currentTelemetry
//   });
  
//   wss.clients.forEach(client => {
//     if (client.readyState === client.OPEN) {
//       client.send(data);
//     }
//   });
// }

// // Generate realistic dummy telemetry
// function generateDummyTelemetry() {
//   // Once compromised, always show Unknown, regardless of current system ID
//   const isCompromised = currentTelemetry.isCompromised;
//   const connectionStatus = isCompromised ? "Unknown" : "Ground Station";
//   const statusText = isCompromised ? "Unauthorized" : "Connected";
  
//   return {
//     velocity: {
//       vx: (Math.random() * 2 - 1).toFixed(2),
//       vy: (Math.random() * 2 - 1).toFixed(2), 
//       vz: (Math.random() * 0.5 - 0.25).toFixed(2)
//     },
//     altitude: 10 + Math.random() * 10,
//     direction: ["North", "East", "South", "West"][Math.floor(Math.random() * 4)],
//     battery: Math.max(10, Math.min(100, currentTelemetry.battery - 0.1)),
//     connection: connectionStatus,
//     position: {
//       lat: 37.7749 + (Math.random() * 0.001 - 0.0005),
//       lng: -122.4194 + (Math.random() * 0.001 - 0.0005)
//     },
//     status: statusText,
//     lastUpdate: new Date().toISOString(),
//     isCompromised: isCompromised // Preserve the compromised state
//   };
// }

// // MAVLink telemetry endpoint
// app.post("/api/telemetry", (req, res) => {
//   const data = req.body;
  
//   // 🔒 CRITICAL: If we see ANY system ID other than 20, mark as compromised FOREVER
//   if (data.sysid !== 20) {
//     currentTelemetry.isCompromised = true;
//     console.log(`🚨 SYSTEM COMPROMISED! Attacker detected with System ID: ${data.sysid}`);
//   }
  
//   // Update telemetry based on incoming MAVLink data
//   currentTelemetry = {
//     ...currentTelemetry,
//     ...generateDummyTelemetry(data.sysid),
//     velocity: {
//       vx: data.vx || 0,
//       vy: data.vy || 0, 
//       vz: data.vz || 0
//     },
//     // Connection and status are now determined by generateDummyTelemetry based on isCompromised
//   };

//   // Console log with colors
//   const color = currentTelemetry.isCompromised ? "\x1b[31m" : "\x1b[32m";
//   const statusIndicator = currentTelemetry.isCompromised ? "[COMPROMISED]" : "[SECURE]";
//   console.log(`${color}${statusIndicator} [SYS ${data.sysid}] ${data.source} → VX:${data.vx} VY:${data.vy} VZ:${data.vz}\x1b[0m`);
  
//   // Broadcast to all WebSocket clients
 
  
//   res.sendStatus(200);
// });

// // Auto-update telemetry every 2 seconds (even without MAVLink data)
// setInterval(() => {
//   currentTelemetry = {
//     ...currentTelemetry,
//     ...generateDummyTelemetry(currentTelemetry.systemId),
//     lastUpdate: new Date().toISOString()
//   };
//   broadcastTelemetry();
// }, 2000);

// // Serve dashboard page
// app.get("/", (req, res) => {
//   res.sendFile(process.cwd() + '/public/index.html');
// });

// // WebSocket connection handler
// wss.on('connection', (ws) => {
//   console.log('📡 New dashboard client connected');
//   // Send current telemetry immediately to new client
//   ws.send(JSON.stringify({
//     type: 'telemetry_update',
//     data: currentTelemetry
//   }));
// });

// server.listen(3000, () => {
//   console.log("✅ Dashboard running on http://localhost:3000");
//   console.log("🔒 Initial status: Connected to Ground Station (System ID 20)");
//   console.log("🚨 Will switch to 'Unknown' permanently if any other System ID appears");
// });

// server.js — Express + WebSocket dashboard (persistent Unity client)
import express from "express";
import bodyParser from "body-parser";
import { WebSocketServer } from "ws";
import { createServer } from "http";
import WebSocket from "ws"; // used to connect TO Unity

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

app.use(bodyParser.json());
app.use(express.static("public"));

let currentTelemetry = {
  velocity: { vx: 0, vy: 0, vz: 0 },
  altitude: 15.5,
  direction: "North",
  battery: 87,
  connection: "Ground Station",
  position: { lat: 37.7749, lng: -122.4194 },
  status: "Connected",
  lastUpdate: new Date().toISOString(),
  isCompromised: false,
};

// -------------------
// UNITY WebSocket connection (client)
// -------------------
const unityWss = new WebSocketServer({ port: 9000 });
let unitySocket = null;

unityWss.on('connection', (ws) => {
  console.log('✅ Unity connected to WebSocket server (port 9000)');
  unitySocket = ws;
  
  ws.on('message', (message) => {
    console.log('[Unity] ->', message.toString());
  });
  
  ws.on('close', () => {
    console.log('🔴 Unity disconnected');
    unitySocket = null;
  });
  
  ws.on('error', (err) => {
    console.error('⚠️ Unity connection error:', err.message);
    unitySocket = null;
  });
});


// -------------------
// Send hijack only (no telemetry to Unity)
// -------------------
function sendHijackToUnity() {
  const payload = "hijack";
  if (unitySocket && unitySocket.readyState === WebSocket.OPEN) {
    try {
      unitySocket.send(payload);
      console.log(`📤 Sent '${payload}' to Unity`);
    } catch (e) {
      console.error("⚠️ Failed to send hijack:", e.message);
    }
  } else {
    console.warn("⚠️ Unity socket not open — cannot send 'hijack'. Will retry when reconnected.");
  }
}

// -------------------
// Dashboard broadcast
// -------------------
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

// -------------------
// Dummy telemetry
// -------------------
function generateDummyTelemetry() {
  const isCompromised = currentTelemetry.isCompromised;
  const connectionStatus = isCompromised ? "Unknown" : "Ground Station";
  const statusText = isCompromised ? "Unauthorized" : "Connected";

  return {
    velocity: {
      vx: (Math.random() * 2 - 1).toFixed(2),
      vy: (Math.random() * 2 - 1).toFixed(2),
      vz: (Math.random() * 0.5 - 0.25).toFixed(2),
    },
    altitude: 10 + Math.random() * 10,
    direction: ["North", "East", "South", "West"][Math.floor(Math.random() * 4)],
    battery: Math.max(10, Math.min(100, currentTelemetry.battery - 0.1)),
    connection: connectionStatus,
    position: {
      lat: 37.7749 + (Math.random() * 0.001 - 0.0005),
      lng: -122.4194 + (Math.random() * 0.001 - 0.0005),
    },
    status: statusText,
    lastUpdate: new Date().toISOString(),
    isCompromised,
  };
}

// -------------------
// MAVLink telemetry endpoint
// -------------------
app.post("/api/telemetry", (req, res) => {
  const data = req.body;
  const seenCompromise = data.sysid !== 20;

  if (seenCompromise) {
    currentTelemetry.isCompromised = true;
    console.log(`🚨 SYSTEM COMPROMISED! Attacker detected with System ID: ${data.sysid}`);
    sendHijackToUnity();
  } else if (currentTelemetry.isCompromised) {
    sendHijackToUnity(); // keep sending while compromised
  }

  currentTelemetry = {
    ...currentTelemetry,
    ...generateDummyTelemetry(),
    velocity: { vx: data.vx || 0, vy: data.vy || 0, vz: data.vz || 0 },
  };

  const color = currentTelemetry.isCompromised ? "\x1b[31m" : "\x1b[32m";
  const tag = currentTelemetry.isCompromised ? "[COMPROMISED]" : "[SECURE]";
  console.log(`${color}${tag} [SYS ${data.sysid}] VX:${data.vx} VY:${data.vy} VZ:${data.vz}\x1b[0m`);

//   broadcastTelemetry();
  res.sendStatus(200);
});

// -------------------
// Periodic updates for dashboard
// -------------------
setInterval(() => {
  currentTelemetry = {
    ...currentTelemetry,
    ...generateDummyTelemetry(),
  };
  broadcastTelemetry();
}, 2000);

// -------------------
// Serve dashboard + WebSocket
// -------------------
app.get("/", (req, res) => {
  res.sendFile(process.cwd() + "/public/index.html");
});

wss.on("connection", (ws) => {
  console.log("📡 New dashboard client connected");
  ws.send(JSON.stringify({ type: "telemetry_update", data: currentTelemetry }));
});

// -------------------
// Start server
// -------------------
server.listen(3000, () => {
  console.log("✅ Dashboard running on http://localhost:3000");
  console.log("🔌 Unity client attempt started (ws://localhost:9000)");
  console.log("🚨 'hijack' will be sent to Unity on any compromised telemetry (sysid ≠ 20)");
});
