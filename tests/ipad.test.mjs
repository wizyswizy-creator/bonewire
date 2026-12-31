import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import http from "node:http";
import { fileURLToPath } from "node:url";
import WebSocket from "ws";
import { createIpadServer, addresses } from "../desktop/ipad-server.js";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

async function setup() {
  const events = [], waits = [];
  const s = createIpadServer({ root, port: 0, local: true, tell: (e) => { events.push(e); waits.splice(0).forEach((f) => f()); } });
  const info = await s.start(), host = `127.0.0.1:${info.port}`;
  const until = async (type) => { for (;;) { const e = events.find((x) => x.type === type); if (e) { events.splice(events.indexOf(e), 1); return e; } await new Promise((r) => waits.push(r)); } };
  const join = (hello, origin = `http://${host}`) => new Promise((resolve) => {
    const ws = new WebSocket(`ws://${host}/live`, { origin }), got = [];
    ws.on("open", () => hello && ws.send(JSON.stringify(hello)));
    ws.on("message", (d) => { got.push(JSON.parse(d)); resolve({ ws, got }); });
    ws.on("close", (c) => resolve({ ws, got, closed: c }));
    ws.on("error", () => resolve({ ws, got, closed: "error" }));
  });
  const get = (url, h = host) => new Promise((r) => http.get({ host: "127.0.0.1", port: info.port, path: url, headers: { host: h } }, (x) => { x.resume(); r(x.statusCode); }));
  return { s, info, host, events, until, join, get };
}

test("iPad: only its own page files are served, and only at this computer's address", async () => {
  const t = await setup();
  for (const f of ["/", "/ipad.js", "/ipad.css", "/math.js", "/render.js"]) assert.equal(await t.get(f), 200, f);
  for (const f of ["/package.json", "/src/lock.js", "/../package.json", "/%2e%2e/package.json"]) assert.equal(await t.get(f), 404, f);
  assert.equal(await t.get("/", "evil.example"), 404);
  t.s.stop();
});

test("iPad: needs the code and a yes on the computer, and a code works once", async () => {
  const t = await setup();
  assert.equal((await t.join({ type: "hello", code: "WRONG" })).closed, 4003);
  assert.equal((await t.join({ type: "hello", code: t.info.code }, "http://evil.example")).closed, "error");
  const a = await t.join({ type: "hello", code: t.info.code });
  assert.equal(a.got[0].type, "waiting");
  a.ws.send(JSON.stringify({ type: "stroke", id: "early" })); // Not allowed yet, so it must be ignored.
  const { id } = await t.until("ask");
  await new Promise((r) => setTimeout(r, 50));
  assert.ok(!t.events.some((e) => e.type === "message"));
  t.s.decide(id, true);
  await t.until("connected");
  a.ws.send(JSON.stringify({ type: "stroke", id: "x" }));
  assert.equal((await t.until("message")).msg.id, "x");
  assert.equal((await t.join({ type: "hello", code: t.info.code })).closed, 4003, "the used code no longer works");
  const token = a.got.find((g) => g.type === "welcome").token;
  a.ws.terminate();
  await t.until("lost");
  assert.equal((await t.join({ type: "hello", token })).got[0].type, "welcome", "the same iPad gets back in by itself");
  t.s.stop();
});

test("iPad: refusing, and too many wrong codes", async () => {
  const t = await setup();
  const p = t.join({ type: "hello", code: t.info.code });
  const { id } = await t.until("ask"), a = await p, closed = new Promise((r) => a.ws.on("close", r));
  t.s.decide(id, false);
  assert.equal(await closed, 4006);
  for (let i = 0; i < 10; i++) await t.join({ type: "hello", code: "AAAAAAAA" });
  await t.until("stopped");
  assert.equal(t.s.running(), false);
});

test("iPad: Wi-Fi addresses come before virtual ones", () => {
  const a = (address) => [{ family: "IPv4", internal: false, address }];
  const list = addresses({ "vEthernet (WSL)": a("172.20.0.1"), "Wi-Fi": a("192.168.1.5"), Ethernet: a("192.168.1.6"), Odd: a("169.254.1.1"), lo: [{ family: "IPv4", internal: true, address: "127.0.0.1" }] });
  assert.deepEqual(list.map((x) => x.address), ["192.168.1.5", "192.168.1.6", "172.20.0.1"]);
});
