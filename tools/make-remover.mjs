// Builds dist/Bonewire-UnInstaller-and-Data-Delete.exe with the NSIS that electron-builder downloaded.
import { execFileSync } from "node:child_process"; import { readdirSync, existsSync } from "node:fs"; import path from "node:path"; import os from "node:os"; import { fileURLToPath } from "node:url";
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), base = process.env.LOCALAPPDATA ? path.join(process.env.LOCALAPPDATA, "electron-builder/Cache") : path.join(os.homedir(), ".cache/electron-builder");
const name = process.platform === "win32" ? "makensis.exe" : "makensis", want = process.platform === "win32" ? "Bin" : process.platform === "darwin" ? "mac" : "linux";
const found = readdirSync(base, { recursive: true }).map(String).filter((f) => path.basename(f) === name && path.basename(path.dirname(f)) === want).map((f) => path.join(base, f));
if (!found.length || !existsSync(path.join(root, "dist"))) throw new Error("Run npm run dist first");
execFileSync(found[0], ["-V2", `-DROOT=${root}`, path.join(root, "remover", "remover.nsi")], { stdio: "inherit", env: { ...process.env, NSISDIR: path.dirname(path.dirname(found[0])) } });
