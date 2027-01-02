---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Generated views
---
# Generated views

Through the primary-view route, a researcher can open the generated YAML view for an explicit completion target. For this route, the target vocabulary and the target-to-view rule must be defined by the project, which also generates the view content. Then, the target is passed by Ekphrasis to the configured command. Finally, the returned file is opened. ^primary-view-route

## Configuration

The command arguments must be entered in the setting *Primary-view command*, as a JSON array. When the command runs, two placeholders are replaced with values:

- `{vault}`: the absolute path of the vault root;
- `{target}`: the completion target entered by the researcher.

The command must print one JSON object on standard output. The object's `path` field must name an existing `.yml` or `.yaml` file inside the vault. An invalid result is rejected, as are a non-YAML file and a path outside the vault. However, other output fields may be added by the producer.

## Interaction

The completion target is requested by the command *Open primary view*. The target and the vault path are substituted into each configured argument, without a shell. After the producer exits successfully, the reported file opens in the form view. After a command failure, the current view stays unchanged, and the failure reason appears in a notice.

The generated YAML file remains the only source of the displayed view. Accordingly, the target is not retained as view state. Moreover, no target is inferred from authored records or mapped to a filename by Ekphrasis.

Since the configured Python interpreter is invoked by the command, a view can be requested in the desktop app only. By contrast, a generated view already present in the vault remains available on mobile.
