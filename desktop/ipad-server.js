// Lets one iPad on the same Wi-Fi open a drawing page and send its lines here.
// It only runs after the user asks for it, serves only the files listed below, and
// accepts drawing only from a device that has the code AND was allowed on this computer.
// The connection is not encrypted yet, so it is meant for a home network.
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { readFile } from "node:fs/promises";
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { WebSocketServer } from "ws";

const FILES = {
  "/": ["ipad/index.html", "text/html; charset=utf-8"],
  "/ipad.css": ["ipad/ipad.css", "text/css; charset=utf-8"],
  "/ipad.js": ["ipad/ipad.js", "text/javascript; charset=utf-8"],
  "/math.js": ["src/math.js", "text/javascript; charset=utf-8"],
  "/render.js": ["src/render.js", "text/javascript; charset=utf-8"],
};
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // No I, O, 0 or 1, which look alike.
const WRONG_LIMIT = 10;
const makeCode = () => Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
const same = (a, b) => typeof a === "string" && a.length === b.length && Buffer.byteLength(a) === Buffer.byteLength(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));

// This computer's addresses on the network, with the most likely one first.
export function addresses(all = os.networkInterfaces()) {
  const unlikely = /vethernet|virtual|vmware|vbox|hyper-v|wsl|docker|tailscale|zerotier|vpn|tun|tap|bluetooth/i;
  const rank = (n) => (unlikely.test(n) ? 2 : /wi-?fi|wlan|wireless/i.test(n) ? 0 : 1);
  return Object.entries(all)
    .flatMap(([name, list]) => list.map((a) => ({ name, ...a })))
    .filter((a) => (a.family === "IPv4" || a.family === 4) && !a.internal && !a.address.startsWith("169.254."))
    .sort((a, b) => rank(a.name) - rank(b.name))
    .map((a) => ({ name: a.name, address: a.address }));
}

// tell(event) reports to the app: ask, connected, lost, message, code, stopped.
export function createIpadServer({ root, tell, port = 47830, local = false }) {
  let server = null, sockets = null, code = "", token = "", wrong = 0, active = null, beat = 0;
  const waiting = new Map(); // Devices with the right code that nobody has allowed yet.
  const send = (ws, data) => { if (ws && ws.readyState === 1) ws.send(typeof data === "string" || data instanceof Uint8Array ? data : JSON.stringify(data)); };
  const known = (host) => {
    const name = String(host || "").replace(/:\d+$/, "");
    return addresses().some((a) => a.address === name) || (local && name === "127.0.0.1");
  };

  async function answer(req, res) {
    const file = known(req.headers.host) && req.method === "GET" && FILES[req.url.split("?")[0]];
    if (!file) { res.writeHead(404); return res.end(); }
    try {
      const body = await readFile(path.join(root, file[0]));
      res.writeHead(200, {
        "Content-Type": file[1], "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; connect-src 'self' ws://${req.headers.host}; frame-ancestors 'none'; base-uri 'none'`,
      });
      res.end(body);
    } catch { res.writeHead(500); res.end(); }
  }

  function accept(ws) {
    if (active && active !== ws) { active.isActive = false; active.close(4001, "replaced"); }
    active = ws;
    ws.isActive = true;
    send(ws, { type: "welcome", token });
    tell({ type: "connected" });
  }
  function hello(ws, msg) {
    if (token && same(msg.token, token)) return accept(ws);
    if (msg.token) return ws.close(4004, "scan again");
    if (!same(String(msg.code || "").toUpperCase(), code)) {
      wrong++;
      ws.close(4003, "wrong code");
      if (wrong >= WRONG_LIMIT) { stop(); tell({ type: "stopped", reason: "Too many wrong codes were tried, so the connection was turned off." }); }
      return;
    }
    if (waiting.size) return ws.close(4005, "busy");
    const id = randomBytes(8).toString("hex");
    waiting.set(id, ws);
    ws.waitingId = id;
    send(ws, { type: "waiting" });
    tell({ type: "ask", id, address: ws.from });
  }
  function onSocket(ws, req) {
    ws.from = String(req.socket.remoteAddress || "").replace(/^::ffff:/, "");
    ws.alive = true;
    const slow = setTimeout(() => { if (!ws.isActive && !ws.waitingId) ws.close(4000, "no code"); }, 10000);
    ws.on("pong", () => { ws.alive = true; });
    ws.on("error", () => ws.terminate());
    ws.on("message", (data, binary) => {
      if (binary) return ws.close(1003);
      let msg;
      try { msg = JSON.parse(data.toString()); } catch { return ws.close(1007); }
      if (!msg || typeof msg !== "object") return ws.close(1007);
      if (ws.isActive) return tell({ type: "message", msg });
      if (msg.type === "hello" && !ws.waitingId) hello(ws, msg);
    });
    ws.on("close", () => {
      clearTimeout(slow);
      if (ws.waitingId && waiting.delete(ws.waitingId)) tell({ type: "gone", id: ws.waitingId });
      if (ws === active) { active = null; tell({ type: "lost" }); }
    });
  }

  const listen = (p) => new Promise((resolve, reject) => {
    const s = http.createServer(answer);
    s.once("error", reject);
    s.listen(p, "0.0.0.0", () => { s.off("error", reject); s.on("error", () => {}); resolve(s); });
  });
  const details = () => ({ addresses: addresses(), port: server.address().port, code });

  async function start() {
    if (server) return details();
    try { server = await listen(port); } catch { server = await listen(0); } // Another program has the usual port.
    code = makeCode(); token = ""; wrong = 0;
    sockets = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });
    server.on("upgrade", (req, socket, head) => {
      // Only the page served above may connect, not another website open on some device.
      const ok = req.url === "/live" && known(req.headers.host) && req.headers.origin === `http://${req.headers.host}` && sockets.clients.size < 8;
      if (!ok) return socket.destroy();
      sockets.handleUpgrade(req, socket, head, (ws) => onSocket(ws, req));
    });
    beat = setInterval(() => {
      for (const ws of sockets.clients) {
        if (!ws.alive) { ws.terminate(); continue; }
        ws.alive = false;
        ws.ping();
      }
    }, 5000);
    return details();
  }
  function stop() {
    if (!server) return;
    clearInterval(beat);
    for (const ws of sockets.clients) { ws.close(4002, "turned off"); setTimeout(() => ws.terminate(), 300).unref(); }
    server.close();
    server.closeAllConnections?.();
    server = null; active = null; token = ""; code = "";
    waiting.clear();
  }
  // The user's answer on this computer.
  function decide(id, yes) {
    const ws = waiting.get(id);
    if (!ws) return false;
    waiting.delete(id);
    ws.waitingId = null;
    if (!yes) { ws.close(4006, "refused"); return true; }
    token = randomBytes(24).toString("hex");
    code = makeCode(); // Each code works for one device only.
    accept(ws);
    return true;
  }
  return { start, stop, decide, send: (data) => send(active, data), running: () => !!server };
}
