// =================================================================================================
// Version Bump Script for Ekphrasis
//
// Invoked by `npm version <version>` (see the `version` script in `package.json`), both by a local
// release and by the build command of the release workflow. npm writes the new version into
// `package.json` and `package-lock.json`, then runs this script, which:
// - writes the new version into every version field listed in `scripts/version-fields.mjs`;
// - records the minimum Obsidian version compatible with this release in `versions.json`, as
//   required by the Obsidian plugin registry;
// - stages every file that it names, so that the release commit holds every version field.
// =================================================================================================
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";

import { VERSION_FIELDS, VERSION_MAP } from "./version-fields.mjs";

const version = process.env.npm_package_version;
if (!version) {
  throw new Error("npm_package_version is undefined: run this script through `npm version`.");
}

for (const field of VERSION_FIELDS) {
  const text = readFileSync(field.file, "utf8");
  const stamped = field.write(text, version);
  if (stamped !== text) writeFileSync(field.file, stamped);
}

const manifest = JSON.parse(readFileSync("manifest.json", "utf8"));
const versions = JSON.parse(readFileSync(VERSION_MAP, "utf8"));
versions[version] = manifest.minAppVersion;
writeFileSync(VERSION_MAP, `${JSON.stringify(versions, null, 2)}\n`);

execFileSync("git", ["add", "--", ...VERSION_FIELDS.map((field) => field.file), VERSION_MAP], {
  stdio: "inherit",
});
