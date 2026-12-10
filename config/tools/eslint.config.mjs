// =================================================================================================
// ESLint Configuration for Ekphrasis (flat config)
//
// Sections
// --------
// - Type-aware TypeScript rules
// - Architectural boundaries: enforces the inward dependency rule of docs/architecture/layers.md
//     domain         -> the pure readers of the owners listed in DOMAIN_PACKAGES
//     application    -> domain, and the packages listed in APPLICATION_PACKAGES
//     infrastructure -> domain, application, third-party libraries and Node
//     adapters       -> all layers (composition root, Obsidian integration, Preact components)
//   The host libraries `obsidian`, `preact` and CodeMirror are admitted in the adapters layer only.
//   tests/toolchain/layer-rule.test.ts plants one import of each forbidden kind.
// =================================================================================================
import { fileURLToPath } from "node:url";
import tseslint from "typescript-eslint";

const rootDir = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Libraries bound to the host interface, forbidden in every layer except the adapters. Each
 * pattern follows the gitignore syntax, so `preact` also matches `preact/hooks`.
 */
const HOST_LIBRARIES = ["obsidian", "preact", "@codemirror/*", "@lezer/*"];

/**
 * Packages admitted in the domain: the pure readers of the formats that other tools own. Every
 * other package, Node built-ins included, is forbidden there, so a new dependency of the domain
 * is a change of this list and of the table of layers.md.
 */
const DOMAIN_PACKAGES = ["@anagraphe/read", "@kleisis/registry"];

/** Packages admitted in the application, beside those of the domain. */
const APPLICATION_PACKAGES = [...DOMAIN_PACKAGES, "@elenchos/profile"];

/** Globs of the source files of one layer, TypeScript and TSX alike. */
const layer = (name) => [`src/${name}/**/*.ts`, `src/${name}/**/*.tsx`];

/** Escapes a package name for a regular expression. */
const literal = (name) => name.replace(/[.*+?^${}()|[\]\\/]/gu, "\\$&");

/**
 * Pattern of the relative imports that reach one of the given layer folders. A segment equal to
 * the folder name matches, whether a module follows it or the import names the barrel of the layer
 * itself, as `../application` does.
 */
const outerLayers = (...names) => ({
  regex: `^\\.{1,2}/(?:.*/)?(?:${names.join("|")})(?:/|$)`,
  message: "Violates layer boundaries: an inner layer imports an outer layer.",
});

/**
 * Pattern of the package imports outside an allow-list: every import that is not relative and
 * names no admitted package, or a module of one.
 */
const packagesOutside = (layerName, admitted) => ({
  regex: `^(?!\\.{1,2}/)(?!(?:${admitted.map(literal).join("|")})(?:/|$))`,
  message: `Violates layer boundaries: the ${layerName} layer admits only ${admitted.join(", ")}.`,
});

/** Pattern of the host libraries, forbidden in every layer but the adapters. */
const hostLibraries = {
  group: HOST_LIBRARIES,
  message: "Violates layer boundaries: the host libraries belong to the adapters layer.",
};

/** Builds a `no-restricted-imports` rule forbidding the given patterns. */
const forbid = (...patterns) => ({ "no-restricted-imports": ["error", { patterns }] });

export default tseslint.config(
  { ignores: ["main.js", "node_modules/", "coverage/", "examples/"] },
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { project: "./tsconfig.json", tsconfigRootDir: rootDir },
    },
    rules: {
      "@typescript-eslint/consistent-type-imports": "error",
      "@typescript-eslint/explicit-module-boundary-types": "error",
    },
  },
  // --- Architectural Boundaries ------------------------------------------------------------------
  {
    files: layer("domain"),
    rules: forbid(
      packagesOutside("domain", DOMAIN_PACKAGES),
      outerLayers("application", "infrastructure", "adapters"),
    ),
  },
  {
    files: layer("application"),
    rules: forbid(
      packagesOutside("application", APPLICATION_PACKAGES),
      outerLayers("infrastructure", "adapters"),
    ),
  },
  {
    files: layer("infrastructure"),
    rules: forbid(hostLibraries, outerLayers("adapters")),
  },
);
