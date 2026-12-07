// Lists the version fields of the repository: each file that names the version of Ekphrasis, with
// the reading and the writing of its fields. The version-bump script writes these fields at each
// release, and the version check compares them, so that both scripts read one list.
//
// - A field reader returns every value that its file holds, and `undefined` for a missing field.
// - A field writer throws when its file lacks the field, instead of adding it.
// - The version map `versions.json` is no version field: it gains one key per release, which
//   `VERSION_MAP` names for both scripts.

/** File that maps each version of the plugin to the minimum Obsidian version that it requires. */
export const VERSION_MAP = "versions.json";

/** Fields of the version, in the order in which the version check reports them. */
export const VERSION_FIELDS = [
  jsonField("package.json", ["version"]),
  jsonField("package-lock.json", ["version"], ["packages", "", "version"]),
  jsonField("manifest.json", ["version"]),
  jsonField("packages/configuration/package.json", ["version"]),
  jsonField("packages/configuration/package-lock.json", ["version"], ["packages", "", "version"]),
  citationField("CITATION.cff"),
];

/** Fields of a JSON file, each named by its key path, written back as npm writes the file. */
function jsonField(file, ...keyPaths) {
  return {
    file,
    read(text) {
      const data = JSON.parse(text);
      return keyPaths.map((path) => path.reduce((node, key) => node?.[key], data));
    },
    write(text, version) {
      const data = JSON.parse(text);
      for (const path of keyPaths) {
        const parent = path.slice(0, -1).reduce((node, key) => node?.[key], data);
        const key = path[path.length - 1];
        if (typeof parent?.[key] !== "string") {
          throw new Error(`${file} holds no version at ${JSON.stringify(path)}.`);
        }
        parent[key] = version;
      }
      return `${JSON.stringify(data, null, 2)}\n`;
    },
  };
}

/** The top-level key `version` of a citation file, written as a quoted string on its own line. */
function citationField(file) {
  const line = /^version: "([^"]*)"$/gm;
  return {
    file,
    read(text) {
      const values = [...text.matchAll(line)].map((match) => match[1]);
      return values.length > 0 ? values : [undefined];
    },
    write(text, version) {
      const count = [...text.matchAll(line)].length;
      if (count !== 1) {
        throw new Error(`${file} holds ${count} lines \`version: "…"\` instead of one.`);
      }
      return text.replace(line, `version: "${version}"`);
    },
  };
}
