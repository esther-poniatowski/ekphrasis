---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Graph presentation profile
---
# Graph presentation profile

The drawing of the categories, the kinds of node and the kinds of edge of a generated graph is stated by a presentation profile, embedded once in the graph by its producer. The recipes of the rendering are owned by Ekphrasis, so the profile is published by Ekphrasis as the JSON Schema [graph-presentation.schema.json](../../specs/schemas/graph-presentation.schema.json), under the absolute `$id` `https://github.com/esther-poniatowski/ekphrasis/specs/schemas/graph-presentation.schema.json`. A producer refers to that schema by its `$id`, and receives it through the registry of Ekphrasis, where it is listed as a resource.

A profile holds:

- `profile` and `version`, which name it and to which a vault binds its local overrides;
- `layouts`: the layout applied first, and the layouts that the graph admits;
- `categories`: each category with its `id`, `title`, `shape`, `marker` and `style`;
- `node_kinds`: each kind of node with its `id`, `category`, `title`, `icon`, `marker` and `style`;
- `edge_kinds`: each kind of edge with its `id`, `title`, `layer` and `style`, and the recipes `arrow` (`arrow`, `diamond`, `circle` or `none`, `arrow` by default) and `caption` (`show` or `hide`, `show` by default).

In a vault, these recipes can be changed for one profile through the setting *Graph presentation overrides*, without changing the generated files. The category of a kind of node and the layer of a kind of edge stay those of the producer, and the admitted layouts can only be narrowed.
