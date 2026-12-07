// Checks that the version fields of the repository agree: every field listed in
// `scripts/version-fields.mjs` names one version, and the version map `versions.json` holds a key
// for that version, as the Obsidian plugin registry requires.
//
// Usage: node scripts/check-version.mjs [root]
//
// - The version of `package.json` is the reference, against which every other field is reported.
// - Exits with status 1 when a field disagrees or the key is missing, after listing every defect.
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";

import { VERSION_FIELDS, VERSION_MAP } from "./version-fields.mjs";

const root = resolve(process.argv[2] ?? ".");
const values = VERSION_FIELDS.flatMap((field) =>
  field.read(readFileSync(join(root, field.file), "utf8")).map((value) => ({ ...field, value })),
);

const reference = values[0].value;
if (typeof reference !== "string") {
  console.log(`${values[0].file}: names no version`);
  process.exit(1);
}
const defects = values
  .filter(({ value }) => value !== reference)
  .map(({ file, value }) => `${file}: names ${value ?? "no version"}, not ${reference}`);
const versions = JSON.parse(readFileSync(join(root, VERSION_MAP), "utf8"));
if (!Object.hasOwn(versions, reference)) {
  defects.push(`${VERSION_MAP}: holds no key ${reference}`);
}

for (const defect of defects) console.log(defect);
if (defects.length > 0) process.exit(1);
console.log(`Every version field names ${reference}.`);
