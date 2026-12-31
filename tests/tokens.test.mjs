import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTokens, createStore, scramble } from "../desktop/tokens.js";
const salt = "s", make = (code, more) => ({ id: code, name: code, reward: 1000, hash: scramble(code, salt), enabled: true, test: false, ...more });
const codes = { salt, list: [make("GOOD-CODE"), make("SECOND-CODE", { reward: 1 }), make("OFF-CODE", { enabled: false }), make("TEST-CODE", { test: true, reward: 100000 })] };
const memory = () => { let kept = null; return { load: () => kept && JSON.parse(kept), save: (d) => { kept = JSON.stringify(d); } }; };
const run = (t, seconds) => { let r; for (let i = 0; i < seconds; i++) r = t.tick(1000); return r; };

test("tokens: 50 an hour, exactly", () => {
  const t = createTokens({ store: memory(), codes });
  assert.equal(t.startSession().active, false, "no tokens, no session");
  assert.equal(t.redeem(" good-code ").status.balance, 1000);
  t.startSession();
  run(t, 60); assert.ok(Math.abs(t.status().sessionTokens - 0.833333) < 1e-5);
  run(t, 1740); assert.equal(t.status().sessionTokens, 25);
  run(t, 1800); assert.equal(t.status().balance, 950); assert.equal(t.status().hoursLeft, 19);
  t.endSession(); run(t, 600);
  assert.equal(t.status().balance, 950, "nothing is used after a session ends");
  assert.deepEqual(t.status().history.map((h) => [h.ms, h.tokens]), [[3600000, 50]]);
});
test("tokens: sleep does not use tokens, and running out ends at zero", () => {
  const t = createTokens({ store: memory(), codes });
  t.redeem("second-code"); t.startSession();
  t.tick(8 * 3600000); assert.equal(t.status().sessionMs, 5000);
  assert.equal(run(t, 66), "on"); assert.equal(run(t, 1), "out");
  assert.equal(t.status().balance, 0); assert.equal(t.status().active, false); assert.equal(t.status().history[0].tokens, 1);
  t.redeem("good-code"); assert.equal(t.startSession().active, true, "a code lets work go on");
});
test("tokens: codes work once, also after a restart, and wrong ones are limited", () => {
  const store = memory(); let clock = 1000;
  const t = createTokens({ store, codes, now: () => clock });
  assert.equal(t.redeem("GOOD-CODE").ok, true);
  assert.match(t.redeem("good-code").reason, /already/);
  assert.match(createTokens({ store, codes }).redeem("GOOD-CODE").reason, /already/);
  assert.match(t.redeem("OFF-CODE").reason, /no longer/);
  assert.equal(t.redeem("TEST-CODE").ok, false, "test codes are refused outside the test version");
  for (let i = 0; i < 4; i++) t.redeem("nope");
  assert.match(t.redeem("SECOND-CODE").reason, /Too many/);
  clock += 31000; assert.equal(t.redeem("SECOND-CODE").ok, true);
  assert.equal(createTokens({ store: memory(), codes, testing: true }).redeem("TEST-CODE").reward, 100000);
});
test("tokens: a code used during a session counts at once", () => {
  const t = createTokens({ store: memory(), codes }); t.redeem("good-code"); t.startSession(); run(t, 3600);
  assert.equal(t.redeem("second-code").status.balance, 951); run(t, 3600); assert.equal(t.status().balance, 901); assert.equal(t.status().sessionTokens, 100);
});
test("tokens: after a crash the balance and the unfinished session are kept", () => {
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), "bw-")), "tokens"), plain = { lock: (s) => Buffer.from(s), unlock: (b) => b.toString() };
  const t = createTokens({ store: createStore(file, plain), codes }); t.redeem("good-code"); t.startSession(); run(t, 3600); t.save(); run(t, 10);
  const again = createTokens({ store: createStore(file, plain), codes }).status();
  assert.equal(again.balance, 950); assert.equal(again.history[0].tokens, 50);
  writeFileSync(file, "broken");
  assert.equal(createTokens({ store: createStore(file, plain), codes }).status().balance, 950, "a damaged file falls back to the copy before it");
});
