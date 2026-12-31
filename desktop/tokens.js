// Tokens: the balance and redeem codes. Drawing never uses tokens and is never timed. This runs in the Windows
// program, not in the page, and the file it keeps is locked to the Windows account.
// It is a local version. Before tokens are sold, the balance and the codes must be
// checked by a server, because someone determined can change what is on their own computer.
// A server version only needs the same functions: status, redeem.
import { scryptSync, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync, renameSync, mkdirSync } from "node:fs";
import path from "node:path";

const TRIES = 5, WAIT = 30000;
const neat = (n) => Math.round(n * 1e6) / 1e6;
export const cleanCode = (text) => String(text).trim().toUpperCase().slice(0, 100);
// Slow on purpose, so the scrambled codes can't be turned back quickly.
export const scramble = (code, salt) => scryptSync(cleanCode(code), salt, 32, { N: 16384 }).toString("hex");

// Keeps one JSON value in a file. lock and unlock turn text into protected bytes and back.
export function createStore(file, { lock, unlock }) {
  const read = (name) => JSON.parse(unlock(readFileSync(name)));
  return {
    load() {
      for (const name of [file, file + ".old"]) { try { return read(name); } catch { /* Try the copy from before. */ } }
      return null;
    },
    save(data) {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file + ".new", lock(JSON.stringify(data)));
      try { renameSync(file, file + ".old"); } catch { /* The first save has nothing to keep. */ }
      renameSync(file + ".new", file);
    },
  };
}

// codes: { salt, list: [{ id, name, reward, hash, enabled, test }] }. Test codes work only when testing is true.
export function createTokens({ store, codes, testing = false, now = Date.now }) {
  const saved = store.load(), good = saved && saved.version === 1 && Number.isFinite(saved.balance) && saved.balance >= 0 && Array.isArray(saved.redeemed);
  const data = good ? saved : { version: 1, balance: 0, redeemed: [] };
  let wrong = 0, blockedUntil = 0;
  // Version 0.7 charged for time and could leave an unfinished session behind. That is over.
  if (data.open) { delete data.open; store.save(data); }
  const status = () => ({ balance: data.balance, redeemed: data.redeemed.map(({ name, reward, at }) => ({ name, reward, at })).reverse() });
  return {
    status,
    redeem(text) {
      const fail = (reason) => ({ ok: false, reason });
      if (now() < blockedUntil) return fail(`Too many wrong codes. Try again in ${Math.ceil((blockedUntil - now()) / 1000)} seconds.`);
      if (!cleanCode(text)) return fail("Type a code first.");
      const hash = Buffer.from(scramble(text, codes.salt), "hex");
      const code = codes.list.find((c) => timingSafeEqual(Buffer.from(c.hash, "hex"), hash));
      if (!code || (code.test && !testing)) {
        if (++wrong >= TRIES) { wrong = 0; blockedUntil = now() + WAIT; }
        return fail("That code isn't right. Check the spelling, including the dashes, and try again.");
      }
      if (!code.enabled) return fail("That code is no longer in use.");
      if (data.redeemed.some((r) => r.id === code.id)) return fail("That code has already been used here. Each code works once.");
      wrong = 0;
      data.redeemed.push({ id: code.id, name: code.name, reward: code.reward, at: now() });
      data.balance = neat(data.balance + code.reward);
      store.save(data);
      return { ok: true, reward: code.reward, status: status() };
    },
  };
}
