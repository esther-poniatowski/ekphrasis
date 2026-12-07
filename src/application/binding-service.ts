/** Resolves schema bindings, loading a configured logical-identifier registry when required. */
import {
  exclusionOf,
  parseSchemaIdentifier,
  readSchemaDeclaration,
  resolveBinding,
  type BindingResult,
} from "../domain";
import type { BindingResolver, FileSource } from "./protocols";
import { RegistryReader } from "./registry-reader";
import type { EkphrasisSettings } from "./settings";

export class BindingService implements BindingResolver {
  private readonly registry: RegistryReader;

  constructor(
    files: FileSource,
    private readonly settings: () => EkphrasisSettings,
  ) {
    this.registry = new RegistryReader(files, settings);
  }

  async resolve(path: string, text: string): Promise<BindingResult> {
    const excludedBy = exclusionOf(path, this.settings().excludedPaths);
    if (excludedBy !== null) return { status: "unbound", excludedBy };
    const { pathRules: rules, bindingKey } = this.settings();
    const unregistered = (): BindingResult =>
      resolveBinding(path, text, rules, null, undefined, bindingKey);
    const declaration = readSchemaDeclaration(text, bindingKey);
    if (declaration.status === "absent") return unregistered();
    if (declaration.value === null || parseSchemaIdentifier(declaration.value) === null) {
      return unregistered();
    }
    const identifier = declaration.value;
    const state = await this.registry.read();
    if (state.status === "unconfigured") return unregistered();
    if (state.status === "invalid") {
      return {
        status: "invalid",
        source: "schema-field",
        reference: identifier,
        reason: state.reason,
        ...(state.path === undefined ? {} : { registryPath: state.path }),
      };
    }
    const schemas = new Map(Object.entries(state.registry.schemas));
    return resolveBinding(path, text, rules, schemas, state.path, bindingKey);
  }
}
