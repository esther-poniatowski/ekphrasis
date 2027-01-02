# @ekphrasis/configuration

The package `@ekphrasis/configuration` implements the configuration of Ekphrasis in TypeScript, for a tool that writes the settings of the plugin from a repository. The content of a file `ekphrasis.yml` of format `ekphrasis:configuration@1` is checked against its schema, and projected onto the settings keys of the plugin. The specification is the [configuration](../../docs/features/configuration.md) page, and the verdicts are fixed by the [cases](../../specs/cases/configuration.yml).

| Name | Value |
| --- | --- |
| `configurationIssues(document)` | each `ConfigurationIssue` of a document: the JSON Pointer of the node and the rule broken; empty when the document conforms |
| `projectConfiguration(document, root)` | the settings of the plugin, the paths rewritten from the root of the repository into the vault, `root` being the folder of the root in the vault |
| `SETTINGS_KEYS` | each key of the configuration and the setting that it projects onto |
| `SETTINGS_DEFAULTS` | each setting owned by the projection and the value taken by the plugin when its data file omits the setting |
| `driftedSettings(stored, projected)` | each owned setting whose value in the data file of the plugin differs from the projection, a setting omitted by one side counting at its default; empty when the two agree |
| `mergeProjection(stored, projected)` | the data file with its owned settings replaced by the projection and every other key kept |
| `vaultPath(root)` | the function that rewrites a path from the root of the repository into the vault |
| `ConfigurationError` | the error raised when `root` leaves the vault |
| `CONFIGURATION_FORMAT`, `CONFIGURATION_SCHEMA_ID` | the contract identifier and the absolute `$id` of the schema |
