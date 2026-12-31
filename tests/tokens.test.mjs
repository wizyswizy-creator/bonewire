import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createTokens, createStore, scramble } from "../desktop/tokens.js";
const salt = "s", make = (code, more) => ({ id: code, name: code, reward: 1000, hash: scramble(code, salt), enabled: true, test: false, ...more });
const codes = { salt, list: [make("GOOD-CODE"), make("SECOND-CODE", { reward: 1 }), make("OFF-CODE", { enabled: false }), make("TEST-CODE", { test: true, reward: 100000 })] };
const memory = () => { let kept = null; return { load: () => kept && JSON.parse(kept), save: (d) => { kept = JSON.stringify(d); } }; };

test("tokens: a code adds tokens, and time never takes any away", () => {
  let clock = 0;
  const t = createTokens({ store: memory(), codes, now: () => clock });
  assert.equal(t.redeem(" good-code ").status.balance, 1000);
  clock += 500 * 3600000;
  assert.equal(t.status().balance, 1000);
  assert.equal(t.startSession, undefined, "there is no timer");
});
test("tokens: a 0.7 file keeps its balance, also with an unfinished session", () => {
  const store = memory(); store.save({ version: 1, balance: 950, redeemed: [{ id: "GOOD-CODE", name: "GOOD-CODE", reward: 1000, at: 1 }], sessions: [{ start: 1, ms: 5, tokens: 1 }], open: { start: 1, ms: 5, tokens: 1 } });
  const t = createTokens({ store, codes });
  assert.equal(t.status().balance, 950); assert.equal(store.load().open, undefined);
  assert.match(t.redeem("GOOD-CODE").reason, /already/);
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
test("tokens: a damaged file falls back to the copy before it", () => {
  const file = path.join(mkdtempSync(path.join(os.tmpdir(), "bw-")), "tokens"), plain = { lock: (s) => Buffer.from(s), unlock: (b) => b.toString() };
  const t = createTokens({ store: createStore(file, plain), codes }); t.redeem("good-code"); t.redeem("second-code");
  assert.equal(createTokens({ store: createStore(file, plain), codes }).status().balance, 1001);
  writeFileSync(file, "broken");
  assert.equal(createTokens({ store: createStore(file, plain), codes }).status().balance, 1000);
});
