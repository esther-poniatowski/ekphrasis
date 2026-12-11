/**
 * The projection of a configuration `ekphrasis:configuration@1` onto the settings keys of the
 * Ekphrasis plugin, which it stores in the data file of the plugin. The configuration writes its
 * paths relative to the root of the repository, and the plugin reads them relative to the vault;
 * the root is the vault or one of its folders. The module imports no schema, so that the tests of
 * the plugin import it alone.
 */

/** Error raised when a configuration cannot be projected. */
export class ConfigurationError extends Error {
  override readonly name = "ConfigurationError";
}

type Json = Record<string, unknown>;

/** Each key of the configuration and the settings key that it projects onto, in order. */
export const SETTINGS_KEYS: Readonly<Record<string, string>> = {
  schema_registry: "schemaRegistry",
  binding_key: "bindingKey",
  anagraphe_configuration: "anagrapheConfiguration",
  path_rules: "pathRules",
  excluded_paths: "excludedPaths",
  commit_delay: "commitDelay",
  custom_checker_timeout: "customCheckerTimeout",
  custom_checkers: "customCheckers",
  primary_view_command: "primaryViewCommand",
  post_creation_command: "postCreationCommand",
  graph_presentation_overrides: "graphPresentationOverrides",
};

/**
 * The value that the plugin takes for each setting of the projection when its data file omits the
 * setting. The plugin declares the same values in its own defaults, and a test of the plugin
 * compares the two.
 */
export const SETTINGS_DEFAULTS: Readonly<Record<string, unknown>> = Object.freeze({
  schemaRegistry: "",
  bindingKey: "_schema",
  anagrapheConfiguration: "",
  pathRules: Object.freeze([]),
  excludedPaths: Object.freeze([]),
  commitDelay: 1000,
  customCheckerTimeout: 10_000,
  customCheckers: Object.freeze([]),
  primaryViewCommand: Object.freeze([]),
  postCreationCommand: Object.freeze([]),
  graphPresentationOverrides: Object.freeze([]),
});

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Whether `record` holds the key `key` itself, not through its prototype. */
function holds(record: Json, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

/** Whether two JSON values are equal, the order of the keys of an object aside. */
function sameJson(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) || Array.isArray(right)) {
    return (
      Array.isArray(left) &&
      Array.isArray(right) &&
      left.length === right.length &&
      left.every((item, index) => sameJson(item, right[index]))
    );
  }
  if (isObject(left) || isObject(right)) {
    if (!isObject(left) || !isObject(right)) return false;
    const keys = Object.keys(left);
    return (
      keys.length === Object.keys(right).length &&
      keys.every((key) => holds(right, key) && sameJson(left[key], right[key]))
    );
  }
  return left === right;
}

/** The value of a setting of the projection in `data`, its default when `data` omits it. */
function effectiveValue(data: Json, setting: string): unknown {
  return holds(data, setting) ? data[setting] : SETTINGS_DEFAULTS[setting];
}

/**
 * Return each setting of the projection whose value in `stored`, the data file of the plugin,
 * differs from its value in `projected`, in the order of `SETTINGS_KEYS`. A setting that one side
 * omits takes its default, so that a stored default equals its absence. A key that the projection
 * does not own, such as a setting of one machine or the state of the interface, is not compared.
 *
 * @param stored The JSON object that the data file of the plugin holds.
 * @param projected The settings that `projectConfiguration` returns.
 */
export function driftedSettings(stored: Json, projected: Json): string[] {
  return Object.values(SETTINGS_KEYS).filter(
    (setting) => !sameJson(effectiveValue(stored, setting), effectiveValue(projected, setting)),
  );
}

/**
 * Return the data file of the plugin with the settings of the projection replaced by `projected`.
 * A setting of the projection that `projected` omits is removed, so that the plugin takes its
 * default; every key that the projection does not own is kept with its value.
 *
 * @param stored The JSON object that the data file of the plugin holds, empty when it has none.
 * @param projected The settings that `projectConfiguration` returns.
 */
export function mergeProjection(stored: Json, projected: Json): Json {
  const owned = new Set(Object.values(SETTINGS_KEYS));
  return {
    ...projected,
    ...Object.fromEntries(Object.entries(stored).filter(([key]) => !owned.has(key))),
  };
}

/**
 * Return the rewriting of a path relative to the root into a path relative to the vault. The root
 * is the folder `root` of the vault, written with `/` and empty for the vault itself.
 */
export function vaultPath(root: string): (path: string) => string {
  const folder = (root === "." ? "" : root.replace(/^\.\//, "")).replace(/\/+$/, "");
  if (folder.startsWith("/") || folder.split("/").includes("..")) {
    throw new ConfigurationError(
      `the root must be the vault or one of its folders, not ${JSON.stringify(root)}`,
    );
  }
  return (path) => (folder === "" ? path : `${folder}/${path}`);
}

/**
 * Return the overrides of graphs in the form that the plugin stores: each override holds its
 * `categories`, `nodeKinds` and `edgeKinds`, empty when the file omits them, and no empty
 * `layouts`.
 */
function overrides(value: unknown): unknown {
  if (!Array.isArray(value)) return value;
  return (value as unknown[]).map((entry) => {
    if (!isObject(entry)) return entry;
    const { layouts, categories, node_kinds: nodeKinds, edge_kinds: edgeKinds, ...rest } = entry;
    return {
      ...rest,
      ...(layouts === undefined || (isObject(layouts) && Object.keys(layouts).length === 0)
        ? {}
        : { layouts }),
      categories: categories ?? {},
      nodeKinds: nodeKinds ?? {},
      edgeKinds: edgeKinds ?? {},
    };
  });
}

/**
 * Project a configuration onto the settings of the plugin. Each key present in the configuration
 * yields its settings key; a key absent stays absent, so that the plugin keeps its default. Each
 * override of graphs takes the form in which the plugin stores it, so that the data file that the
 * plugin writes back matches the projection under `driftedSettings`. The paths of the registry, of the configuration of Anagraphe, of the path rules and of the excluded
 * paths are rewritten from the root of the repository into the vault.
 *
 * @param configuration A configuration that the schema of `ekphrasis:configuration@1` accepts.
 * @param root The folder of the root of the repository in the vault, empty for the vault itself.
 */
export function projectConfiguration(configuration: Json, root = ""): Json {
  const toVault = vaultPath(root);
  const settings: Json = {};
  for (const [key, setting] of Object.entries(SETTINGS_KEYS)) {
    if (!(key in configuration)) continue;
    const value = configuration[key];
    if (
      (key === "schema_registry" || key === "anagraphe_configuration") &&
      typeof value === "string"
    )
      settings[setting] = toVault(value);
    else if (key === "excluded_paths" && Array.isArray(value))
      settings[setting] = (value as unknown[]).map((path) =>
        typeof path === "string" ? toVault(path) : path,
      );
    else if (key === "path_rules" && Array.isArray(value))
      settings[setting] = (value as unknown[]).map((rule) =>
        isObject(rule) && typeof rule["pattern"] === "string" && typeof rule["schema"] === "string"
          ? { pattern: toVault(rule["pattern"]), schema: toVault(rule["schema"]) }
          : rule,
      );
    else if (key === "graph_presentation_overrides") settings[setting] = overrides(value);
    else settings[setting] = value;
  }
  return settings;
}
