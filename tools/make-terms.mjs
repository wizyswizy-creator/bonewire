// Copies build/terms.txt into src/terms.js, so Setup and the app always show the same words.
import { readFileSync, writeFileSync } from "node:fs";
export const made = () => `// Made from build/terms.txt by tools/make-terms.mjs. Change the text there.\nglobalThis.Bonewire.TERMS = ${JSON.stringify(readFileSync(new URL("../build/terms.txt", import.meta.url), "utf8"))};\n`;
if (process.argv[1] && process.argv[1].endsWith("make-terms.mjs")) writeFileSync(new URL("../src/terms.js", import.meta.url), made());
