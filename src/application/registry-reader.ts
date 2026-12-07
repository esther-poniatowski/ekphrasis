/**
 * Reader of the schema registry named by the settings. The binding reads its logical contract
 * identifiers, and the schema loader reads its absolute resources through the port
 * `SchemaResources`.
 *
 * Ekphrasis locates the registry and reads its file; the reader of Kleisis, `@kleisis/registry`,
 * reads its content, since Kleisis owns the format of the registry.
 */
import { readRegistry, RegistryError, type Registry } from "@kleisis/registry";
import { isUri, resolveVaultPath } from "../domain";
import type { FileSource, ResourceMapping, SchemaResources } from "./protocols";
import type { EkphrasisSettings } from "./settings";

/** Outcome of reading the configured registry. */
export type RegistryState =
  /** The settings name no registry. */
  | { readonly status: "unconfigured" }
  | { readonly status: "read"; readonly path: string; readonly registry: Registry }
  /** The registry cannot be read; `path` is absent when the setting names no vault file. */
  | {
      readonly status: "invalid";
      readonly reason: string;
      readonly defect: RegistryStateDefect;
      readonly path?: string;
    };

/**
 * Why the configured registry cannot be read: the setting names no vault file, the file is
 * absent, or the reader of Kleisis rejects its content, whose defect the reason names.
 */
export type RegistryStateDefect = "location" | "absent" | "format";

export class RegistryReader implements SchemaResources {
  constructor(
    private readonly files: FileSource,
    private readonly settings: () => EkphrasisSettings,
  ) {}

  /** Reads the registry named by the current settings. */
  async read(): Promise<RegistryState> {
    const reference = this.settings().schemaRegistry.trim();
    if (reference === "") return { status: "unconfigured" };
    if (isUri(reference)) {
      return {
        status: "invalid",
        reason: "the schema registry must be a vault file",
        defect: "location",
      };
    }
    const path = resolveVaultPath("", reference);
    if (path === null || path === "") {
      return {
        status: "invalid",
        reason: "the schema registry path leaves the vault",
        defect: "location",
      };
    }
    const source = await this.files.read(path);
    if (source === null) {
      return {
        status: "invalid",
        reason: `the registry \`${path}\` is absent`,
        defect: "absent",
        path,
      };
    }
    try {
      // The messages of the reader open on this name, so each reason names the registry path.
      return { status: "read", path, registry: readRegistry(source, `the registry \`${path}\``) };
    } catch (error) {
      if (!(error instanceof RegistryError)) throw error;
      return { status: "invalid", reason: error.message, defect: "format", path };
    }
  }

  async resources(): Promise<ResourceMapping> {
    const state = await this.read();
    if (state.status === "read") {
      const { schemas, resources } = state.registry;
      return {
        status: "available",
        registryPath: state.path,
        resources: new Map(Object.entries(resources)),
        schemaPaths: [...Object.values(schemas), ...Object.values(resources)]
          .map((target) => (isUri(target) ? null : resolveVaultPath("", target)))
          .filter((path): path is string => path !== null && path !== ""),
      };
    }
    if (state.status === "unconfigured") {
      return { status: "unavailable", reason: "no schema registry is configured" };
    }
    return {
      status: "unavailable",
      reason: state.reason,
      ...(state.path === undefined ? {} : { registryPath: state.path }),
    };
  }
}
