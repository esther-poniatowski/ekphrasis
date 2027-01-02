/**
 * Settings tab: form behavior, schema binding, and the registered Python checkers.
 */
import { PluginSettingTab, Setting, type App, type Plugin, type TextComponent } from "obsidian";
import {
  COMMIT_DELAY_LIMITS,
  CUSTOM_CHECKER_TIMEOUT_LIMITS,
  graphPresentationOverrideIssues,
  parseGraphPresentationOverrides,
  type CustomCheckerRegistration,
  type EkphrasisSettings,
  type GraphPresentationOverride,
} from "../../application";
import {
  DEFAULT_BINDING_KEY,
  isBindingKey,
  parseSchemaIdentifier,
  type JsonValue,
  type PathRule,
} from "../../domain";

/** Owner of the settings, which stores them and applies them to the open views. */
export interface SettingsHost {
  readonly settings: EkphrasisSettings;
  updateSettings(settings: EkphrasisSettings): Promise<void>;
  /** Opens the report of the setup diagnostic, which checks the settings below and changes none. */
  diagnoseSetup(): void;
}

export class EkphrasisSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    plugin: Plugin,
    private readonly host: SettingsHost,
  ) {
    super(app, plugin);
  }

  override display(): void {
    const { containerEl } = this;
    containerEl.empty();
    new Setting(containerEl)
      .setName("Setup diagnostic")
      .setDesc(
        "Checks the schema registry, the schemas, the opened record and the Python checkers, " +
          "and states what to repair. The diagnostic changes no file and no setting.",
      )
      .addButton((button) =>
        button.setButtonText("Diagnose setup").onClick(() => this.host.diagnoseSetup()),
      );
    new Setting(containerEl)
      .setName("Commit delay")
      .setDesc(
        "Pause of typing, in milliseconds, after which a text field of the form saves its " +
          "value. A field also saves its value when it loses the focus.",
      )
      .addSlider((slider) =>
        slider
          .setLimits(COMMIT_DELAY_LIMITS.min, COMMIT_DELAY_LIMITS.max, COMMIT_DELAY_LIMITS.step)
          .setValue(this.host.settings.commitDelay)
          .setDynamicTooltip()
          .onChange((commitDelay) =>
            this.host.updateSettings({ ...this.host.settings, commitDelay }),
          ),
      );
    new Setting(containerEl)
      .setName("Schema registry")
      .setDesc(
        "Vault path of the YAML registry that maps logical schema identifiers to schema files. " +
          "Records naming their contract under the binding key use this registry before " +
          "compatibility bindings.",
      )
      .addText((text) =>
        text
          .setPlaceholder("specs/schema-registry.yml")
          .setValue(this.host.settings.schemaRegistry)
          .onChange((schemaRegistry) =>
            this.host.updateSettings({ ...this.host.settings, schemaRegistry }),
          ),
      );
    new Setting(containerEl)
      .setName("Binding key")
      .setDesc(
        "Root property through which a record names its contract, as the schema registry of " +
          "the repository binds it: letters, digits, _ and -, not opening on a digit or -.",
      )
      .addText((text) =>
        text
          .setPlaceholder(DEFAULT_BINDING_KEY)
          .setValue(this.host.settings.bindingKey)
          .onChange((value) => {
            const bindingKey = value.trim() === "" ? DEFAULT_BINDING_KEY : value.trim();
            text.inputEl.toggleClass("mod-invalid", !isBindingKey(bindingKey));
            if (isBindingKey(bindingKey)) {
              return this.host.updateSettings({ ...this.host.settings, bindingKey });
            }
          }),
      );
    new Setting(containerEl)
      .setName("Anagraphe configuration")
      .setDesc(
        "Vault path of the configuration anagraphe.yml of the vault. Its section records names " +
          "the record registry, and its section repository the identity of the vault, which " +
          "logical targets name. Empty when the vault declares no configuration of Anagraphe.",
      )
      .addText((text) =>
        text
          .setPlaceholder("anagraphe.yml")
          .setValue(this.host.settings.anagrapheConfiguration)
          .onChange((anagrapheConfiguration) =>
            this.host.updateSettings({ ...this.host.settings, anagrapheConfiguration }),
          ),
      );
    const graphOverrideSetting = new Setting(containerEl)
      .setName("Graph presentation overrides")
      .setDesc(
        "Optional JSON list of vault-local visual overrides, each keyed by a producer profile " +
          "and version. " +
          "Safe titles, markers, Lucide icon names, style tokens and layout preferences replace " +
          "producer defaults without changing generated files.",
      );
    const graphOverrideFeedback = graphOverrideSetting.controlEl.createDiv({
      cls: "ekphrasis-setting-feedback",
    });
    graphOverrideSetting.addTextArea((area) => {
      area.inputEl.rows = 8;
      return area
        .setPlaceholder(
          '[{"profile":"lab-workflow","version":1,"nodeKinds":{"task":{"icon":"circle-help"}}}]',
        )
        .setValue(JSON.stringify(this.host.settings.graphPresentationOverrides, null, 2))
        .onChange((value) => {
          const overrides = graphOverridesOfText(value);
          area.inputEl.toggleClass("mod-invalid", overrides.issues.length > 0);
          graphOverrideFeedback.setText(overrides.issues.slice(0, 3).join(" "));
          if (overrides.issues.length === 0) {
            return this.host.updateSettings({
              ...this.host.settings,
              graphPresentationOverrides: overrides.value,
            });
          }
        });
    });
    new Setting(containerEl)
      .setName("Null as a value")
      .setDesc(
        "Enter one contract identifier per line, including its major version. " +
          "For these contracts, a present null is an answer unless x-unfilled reserves it.",
      )
      .addTextArea((area) =>
        area.setValue(this.host.settings.nullValueContracts.join("\n")).onChange((value) => {
          const ids = value
            .split("\n")
            .map((line) => line.trim())
            .filter(Boolean);
          const invalid = ids.some((id) => parseSchemaIdentifier(id) === null);
          area.inputEl.toggleClass("mod-invalid", invalid);
          if (!invalid)
            return this.host.updateSettings({ ...this.host.settings, nullValueContracts: ids });
        }),
      );
    new Setting(containerEl)
      .setName("Excluded paths")
      .setDesc(
        "Glob patterns, one per line, such as templates/**. A file whose path matches one binds " +
          "to no schema, whatever it declares, and opens in the source view.",
      )
      .addTextArea((area) =>
        area
          .setPlaceholder("templates/**")
          .setValue(this.host.settings.excludedPaths.join("\n"))
          .onChange((value) =>
            this.host.updateSettings({
              ...this.host.settings,
              excludedPaths: value.split("\n").filter((line) => line.trim() !== ""),
            }),
          ),
      );
    new Setting(containerEl)
      .setName("Path rules")
      .setDesc(
        "Each rule binds the files matched by a glob pattern, such as records/**/*.yml, to a " +
          "schema given by its path from the vault root. A file without a binding key or a modeline takes the " +
          "schema of the first matching rule.",
      )
      .setHeading();
    this.host.settings.pathRules.forEach((rule, index) => this.ruleSetting(rule, index));
    new Setting(containerEl).addButton((button) =>
      button.setButtonText("Add a path rule").onClick(async () => {
        await this.setRules([...this.rules, { pattern: "", schema: "" }]);
        this.display();
      }),
    );
    new Setting(containerEl)
      .setName("Python integration")
      .setDesc(
        "Interpreter and commands supplied by the project. Python integration is available in " +
          "the desktop app only.",
      )
      .setHeading();
    new Setting(containerEl)
      .setName("Python interpreter")
      .setDesc(
        "Absolute path of the Python interpreter for the project environment. Leave empty to " +
          "keep Python checkers and generated-view commands disabled. The path is stored for " +
          "this vault on this computer, outside the data file of the plugin.",
      )
      .addText((text) =>
        text
          .setPlaceholder("/absolute/path/to/bin/python")
          .setValue(this.host.settings.pythonInterpreter)
          .onChange((pythonInterpreter) =>
            this.host.updateSettings({ ...this.host.settings, pythonInterpreter }),
          ),
      );
    new Setting(containerEl)
      .setName("Command timeout")
      .setDesc(
        "Maximum duration of one Python checker call or generated-view command, in milliseconds. " +
          "A timed-out operation stops its process.",
      )
      .addSlider((slider) =>
        slider
          .setLimits(
            CUSTOM_CHECKER_TIMEOUT_LIMITS.min,
            CUSTOM_CHECKER_TIMEOUT_LIMITS.max,
            CUSTOM_CHECKER_TIMEOUT_LIMITS.step,
          )
          .setValue(this.host.settings.customCheckerTimeout)
          .setDynamicTooltip()
          .onChange((customCheckerTimeout) =>
            this.host.updateSettings({ ...this.host.settings, customCheckerTimeout }),
          ),
      );
    new Setting(containerEl)
      .setName("Primary-view command")
      .setDesc(
        "JSON list of arguments passed to the Python interpreter. {vault} names the vault root, " +
          "and {target} names the completion target entered by the researcher. The producer must " +
          "return one JSON object with the generated YAML path.",
      )
      .addText((text) =>
        text
          .setPlaceholder(
            '["-m", "tool", "views", "{vault}", "--target", "{target}", "--result", "json"]',
          )
          .setValue(JSON.stringify(this.host.settings.primaryViewCommand))
          .onChange((value) => {
            const command = commandOfText(value);
            text.inputEl.toggleClass("mod-invalid", command === null);
            if (command !== null) {
              return this.host.updateSettings({
                ...this.host.settings,
                primaryViewCommand: command,
              });
            }
          }),
      );
    new Setting(containerEl)
      .setName("Post-creation command")
      .setDesc(
        "Optional JSON list of arguments passed to the Python interpreter after a new instance " +
          "is written. {vault} names the vault root, {path} the new vault-relative path, and " +
          "{schema} its logical schema identifier. The record remains created when the command fails.",
      )
      .addText((text) =>
        text
          .setPlaceholder('["-m", "tool", "register", "{vault}/{path}"]')
          .setValue(JSON.stringify(this.host.settings.postCreationCommand))
          .onChange((value) => {
            const command = commandOfText(value);
            text.inputEl.toggleClass("mod-invalid", command === null);
            if (command !== null) {
              return this.host.updateSettings({
                ...this.host.settings,
                postCreationCommand: command,
              });
            }
          }),
      );
    new Setting(containerEl)
      .setName("Custom checkers")
      .setDesc(
        "Registered Python functions that schemas may invoke by checker name. Only complete " +
          "registrations are supplied to the Python process.",
      )
      .setHeading();
    this.checkers.forEach((checker, index) => this.checkerSetting(checker, index));
    new Setting(containerEl).addButton((button) =>
      button.setButtonText("Add a custom checker").onClick(async () => {
        await this.setCheckers([...this.checkers, { name: "", module: "", function: "" }]);
        this.display();
      }),
    );
  }

  private get rules(): readonly PathRule[] {
    return this.host.settings.pathRules;
  }

  private ruleSetting(rule: PathRule, index: number): void {
    new Setting(this.containerEl)
      .setName(`Rule ${index + 1}`)
      .addText((text) =>
        labelInput(text, "Glob pattern")
          .setPlaceholder("records/**/*.yml")
          .setValue(rule.pattern)
          .onChange((pattern) => this.replaceRule(index, { ...this.ruleAt(index), pattern })),
      )
      .addText((text) =>
        labelInput(text, "Schema path")
          .setPlaceholder("schemas/record.schema.yaml")
          .setValue(rule.schema)
          .onChange((schema) => this.replaceRule(index, { ...this.ruleAt(index), schema })),
      )
      .addExtraButton((button) =>
        button
          .setIcon("arrow-up")
          .setTooltip("Apply this rule before the previous one")
          .setDisabled(index === 0)
          .onClick(async () => {
            const rules = [...this.rules];
            [rules[index - 1], rules[index]] = [this.ruleAt(index), this.ruleAt(index - 1)];
            await this.setRules(rules);
            this.display();
          }),
      )
      .addExtraButton((button) =>
        button
          .setIcon("trash")
          .setTooltip("Remove this rule")
          .onClick(async () => {
            await this.setRules(this.rules.filter((_, position) => position !== index));
            this.display();
          }),
      );
  }

  private ruleAt(index: number): PathRule {
    return this.rules[index] ?? { pattern: "", schema: "" };
  }

  private async replaceRule(index: number, rule: PathRule): Promise<void> {
    await this.setRules(
      this.rules.map((current, position) => (position === index ? rule : current)),
    );
  }

  private async setRules(pathRules: readonly PathRule[]): Promise<void> {
    await this.host.updateSettings({ ...this.host.settings, pathRules });
  }

  private get checkers(): readonly CustomCheckerRegistration[] {
    return this.host.settings.customCheckers;
  }

  private checkerSetting(checker: CustomCheckerRegistration, index: number): void {
    new Setting(this.containerEl)
      .setName(`Checker ${index + 1}`)
      .addText((text) =>
        labelInput(text, "Checker name")
          .setPlaceholder("declared-symbols")
          .setValue(checker.name)
          .onChange((name) => this.replaceChecker(index, { ...this.checkerAt(index), name })),
      )
      .addText((text) =>
        labelInput(text, "Module or file")
          .setPlaceholder("project.checks")
          .setValue(checker.module)
          .onChange((module) => this.replaceChecker(index, { ...this.checkerAt(index), module })),
      )
      .addText((text) =>
        labelInput(text, "Function")
          .setPlaceholder("declared_symbols")
          .setValue(checker.function)
          .onChange((func) =>
            this.replaceChecker(index, { ...this.checkerAt(index), function: func }),
          ),
      )
      .addExtraButton((button) =>
        button
          .setIcon("trash")
          .setTooltip("Remove this checker")
          .onClick(async () => {
            await this.setCheckers(this.checkers.filter((_, position) => position !== index));
            this.display();
          }),
      );
    new Setting(this.containerEl)
      .setDesc(
        "To check every instance of some schemas without a rule declared in them, list the " +
          "patterns of their identifiers, and give the arguments of each call as a JSON object.",
      )
      .addText((text) =>
        labelInput(text, "Instance schemas")
          .setPlaceholder("project:*, other:record@2")
          .setValue((checker.schemas ?? []).join(", "))
          .onChange((value) => {
            const schemas = value
              .split(",")
              .map((pattern) => pattern.trim())
              .filter((pattern) => pattern !== "");
            return this.replaceChecker(index, { ...this.checkerAt(index), schemas });
          }),
      )
      .addText((text) =>
        labelInput(text, "Arguments")
          .setPlaceholder('{"command": ["-m", "tool", "check", "{folder}"]}')
          .setValue(checker.arguments === undefined ? "" : JSON.stringify(checker.arguments))
          .onChange((value) => {
            const parsed = argumentsOfText(value);
            text.inputEl.toggleClass("mod-invalid", parsed === null);
            if (parsed === null) return;
            const { name, module, function: func, schemas } = this.checkerAt(index);
            return this.replaceChecker(index, {
              name,
              module,
              function: func,
              ...(schemas === undefined ? {} : { schemas }),
              ...(parsed === undefined ? {} : { arguments: parsed }),
            });
          }),
      );
  }

  private checkerAt(index: number): CustomCheckerRegistration {
    return this.checkers[index] ?? { name: "", module: "", function: "" };
  }

  private async replaceChecker(index: number, checker: CustomCheckerRegistration): Promise<void> {
    await this.setCheckers(
      this.checkers.map((current, position) => (position === index ? checker : current)),
    );
  }

  private async setCheckers(customCheckers: readonly CustomCheckerRegistration[]): Promise<void> {
    await this.host.updateSettings({ ...this.host.settings, customCheckers });
  }
}

/** Command arguments written as a JSON list of strings; `null` marks invalid input. */
function commandOfText(text: string): readonly string[] | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return Array.isArray(parsed) && parsed.every((item) => typeof item === "string")
      ? parsed
      : null;
  } catch {
    return null;
  }
}

/** Vault-local graph overrides written as a JSON list, with rejected-unit diagnostics. */
function graphOverridesOfText(text: string): {
  readonly value: readonly GraphPresentationOverride[];
  readonly issues: readonly string[];
} {
  try {
    const parsed: unknown = JSON.parse(text);
    const issues = graphPresentationOverrideIssues(parsed);
    return {
      value: issues.length === 0 ? parseGraphPresentationOverrides(parsed) : [],
      issues,
    };
  } catch {
    return { value: [], issues: ["The value must be valid JSON."] };
  }
}

/**
 * Arguments written as a JSON object: `undefined` for an empty text, and `null` for a text that
 * is no JSON object, which the input then marks without storing.
 */
function argumentsOfText(text: string): Readonly<Record<string, JsonValue>> | undefined | null {
  if (text.trim() === "") return undefined;
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Readonly<Record<string, JsonValue>>)
      : null;
  } catch {
    return null;
  }
}

/** Places a label above the input of `text`, naming the role of the input. */
function labelInput(text: TextComponent, label: string): TextComponent {
  const wrapper = createDiv({ cls: "ekphrasis-labelled-input" });
  text.inputEl.replaceWith(wrapper);
  wrapper.createEl("label", { text: label });
  wrapper.appendChild(text.inputEl);
  return text;
}
