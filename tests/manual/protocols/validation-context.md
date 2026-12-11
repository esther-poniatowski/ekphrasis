# Test protocol: Validation context

This presentation protocol verifies that a configured project checker can state the target and the bounded meaning of its current run without creating an issue. A clean run of the checker command of a producer supplies both contexts; that run does not check the synthetic record opened in the test vault. The placeholders `<checker-python>`, `<checker-command>`, `<example>` and `<context-property>` name the interpreter of the producer, its checker command, the absolute path of an example folder that it checks, and the run property that holds its contexts. Automated component tests separately cover context returned with an empty issue list.

## Setup

- [x] Run `npm run build` and `npm run test-vault` from the Ekphrasis repository root. Restart Obsidian, or run *Reload app without saving*. → The plugin loads successfully.
- [ ] Run `<checker-python> <checker-command>` on `<example>`, so that the command writes a findings log. → The log holds one run, zero results and the run property `<context-property>` with a *Completion target* followed by a *Clean result*.
- [ ] In the settings tab of the test vault, set *Python interpreter* to `<checker-python>`, since the plugin stores the interpreter in the local storage of the vault on this machine, not in its data file. In the generated test-vault settings, register `ekphrasis_findings.findings_log` with `schemas` equal to `["research/schemas/trial.schema.yaml"]`. Set `command` to the command from the preceding step, `root` to `<example>` and `context_property` to `<context-property>`. Reload Obsidian. → `research/trial.yml` begins loading through the checker without a configuration warning.

## Read the target and findings

- [x] Open `research/trial.yml`. → A block labelled *Completion target* appears after the schema path and states `question-typed`.
- [ ] Read the rest of that block. → It shows the description that the producer gives to the target. Each further property of the context follows as a line `name: value`, under the name that the producer writes.
- [x] Read the block labelled *Clean result*. → It states *structural and method conformance only* and says that the check establishes no truth, warrant or acceptance for the research claims.
- [x] Compare the block with the box *Validation*. → The completion target is neutral and separate. The validation box counts only current findings.
- [x] Inspect the root report after the checker returns. → No checker-start error appears, and the form displays its controls.

## Observations

### Run 1 — 2026-11-10

Every item passed inside Obsidian 1.15.0 on macOS. The displayed target came from a real findings log of a research producer, run at the scope `question-typed`. Separately, the validation box reported one missing field. The first run exposed a bundle defect: Electron tried to fetch `node:child_process` as a dynamic module. The corrected build lowered lazy dynamic imports to lazy CommonJS loads. Therefore, the repeated protocol passed without the root error.

### Run 2 — 2026-11-10

The clean-result extension passed inside Obsidian 1.15.0 on macOS. A real run of that producer returned zero results and two ordered context objects. The form displayed *Completion target* followed by *Clean result*, including the statements *structural and method conformance only* and *The check establishes no truth, warrant or acceptance for the research claims.* The validation box separately reported one missing field from the synthetic record, so the context neither suppressed nor counted that issue.
