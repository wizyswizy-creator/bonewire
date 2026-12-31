// For the owner of Bone Wire: adds a redeem code, or turns one off. Then build the installer again.
//   node tools/make-code.mjs add "Name shown in history" 5000 MY-SECRET-CODE [test]
//   node tools/make-code.mjs off code-id        node tools/make-code.mjs list
// Only a scrambled form is saved in desktop/codes.json. Write the real code down somewhere safe.
import { readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { cleanCode, scramble } from "../desktop/tokens.js";
const file = new URL("../desktop/codes.json", import.meta.url);
let codes;
try { codes = JSON.parse(readFileSync(file)); } catch { codes = { salt: randomBytes(16).toString("hex"), list: [] }; }
const [what, a, b, c, kind] = process.argv.slice(2);
const save = () => writeFileSync(file, JSON.stringify(codes, null, 2) + "\n");
if (what === "add" && a && Number(b) > 0 && cleanCode(c || "").length >= 8) {
  const hash = scramble(c, codes.salt);
  if (codes.list.some((x) => x.hash === hash)) throw new Error("That code is already in the list");
  const id = randomBytes(4).toString("hex");
  codes.list.push({ id, name: a, reward: Number(b), hash, enabled: true, test: kind === "test" });
  save(); console.log(`Added ${id}: ${a}, ${b} tokens${kind === "test" ? ", test version only" : ""}`);
} else if (what === "off" && codes.list.some((x) => x.id === a)) {
  codes.list.find((x) => x.id === a).enabled = false; save(); console.log("Turned off " + a);
} else if (what === "list") for (const x of codes.list) console.log(x.id, x.enabled ? "on " : "off", x.test ? "test" : "    ", x.reward, x.name);
else { console.log("Use: add <name> <tokens> <code of 8 or more letters> [test]  |  off <id>  |  list"); process.exitCode = 1; }
