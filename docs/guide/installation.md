---
tags:
  - guide
index: "[User guide](docs/guide/_index.md)"
aliases:
  - Installation
---
# Installation

Ekphrasis can be installed into the plugin folder of a vault by one of three routes: a published release, the BRAT plugin, or the source code.

## Prerequisites

The plugin requires Obsidian 1.8.7 or later, since the values of one machine are kept in the local storage of the vault, which is available to plugins from that version. Two further conditions apply to the vault:

- The vault must not enable another plugin that opens the files with the extension `.yaml` or `.yml`, such as YAML Editor or YAML Databases, because of the [conflict on these extensions](../adr/plain-yaml-instances.md#^extension-conflict). When such a plugin is loaded before Ekphrasis, the conflict is reported by a notice at startup, and a YAML file can still be opened in the form by the command *Open in ekphrasis*.
- Custom checkers require the desktop application of Obsidian and a Python interpreter declared in the settings of the plugin, as specified for [custom checkers](../features/custom-checkers.md).

Once the settings are entered, the registry, the schemas, an opened record and the Python checkers can be checked by the command *Diagnose setup*, which states what to repair, as specified for the [setup diagnostic](../features/setup-diagnostic.md).

## Installation from a release

To install a release by hand, the author must copy its three files into the plugin folder of the vault:

1. Download the plugin bundle `main.js`, the manifest `manifest.json` and the style sheet `styles.css` from the latest release.
2. Copy the three files into the folder `.obsidian/plugins/ekphrasis/` of the vault.
3. Enable *Ekphrasis* in *Settings → Community plugins*.

## Installation with BRAT

To receive each new release without copying its files, the author can install ekphrasis through the BRAT plugin. Ekphrasis is then installed from the releases published in its repository, and kept updated by BRAT. The installation takes three steps:

1. Install and enable the BRAT plugin.
2. Add the repository `https://github.com/esther-poniatowski/ekphrasis` as a beta plugin in the settings of BRAT.
3. Enable *Ekphrasis* in *Settings → Community plugins*.

## Installation from source

To modify the plugin, the author must build the bundle from the source code and link it into a vault, following the [development setup](../../CONTRIBUTING.md).
