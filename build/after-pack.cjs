// Writes the fingerprint of the packed program, so Setup can check what landed on the disk.
const { createHash } = require("node:crypto"), { readFileSync, writeFileSync } = require("node:fs"), path = require("node:path");
exports.default = async ({ appOutDir }) => {
  const hash = createHash("sha256").update(readFileSync(path.join(appOutDir, "resources", "app.asar"))).digest("hex");
  writeFileSync(path.join(__dirname, "checks.nsh"), `!define PROGRAM_HASH "${hash}"\n`);
};
