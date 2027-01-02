---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Outline
---
# Outline

The structure of the active instance is displayed by the outline in a side panel, as the [requirement on an outline](../requirements.md#^outline) demands. Through the outline, an author can move through a long instance, as through the headings of a note with the core outline of Obsidian.

The panel opens in the right sidebar at the first load of the plugin, so its tab sits beside the outline and the backlinks of Obsidian, and it follows the active form without any command. That first opening is recorded on each machine in the local storage of the vault, outside the data file of the plugin, as the [configuration](configuration.md#^machine-values) states, so the panel opens once per vault and machine. Afterwards, the display of the panel depends on the workspace restored by Obsidian, as for the panels of Obsidian itself. At the next launch, this workspace already holds the panel, so no second panel opens. When the author has closed the panel, it stays closed. The panel is revealed by the command *Show outline*, which opens it again after the author closed it. The panel takes the style of the outline of Obsidian: each entry is drawn as an item of its tree, with the triangle folding its entries, the guide along its nested entries, and the highlight of the focused entry, in the colours and the sizes of the theme.

## Entries

Each group, collection and field of the form appears as an entry, nested under the entry of its parent in the order of the form. An entry carries the label of its field. An item of a sequence appears under the value of its first field of kind `label` or `text` when that field is filled, and under its position otherwise. The items of a list of scalars carry no entries, since each such item is a value rather than a field to reach: the entry of the list counts their issues. The summary of issues still names a scalar item of kind `label` or `text` by its own value. A field of kind `alternatives` holds the entries of the alternative that its value matches. The values checked in a field of kind `choices` form one control, so they carry no entries of their own.

## Navigation

A click on an entry scrolls the form to the field, expands the collapsed groups containing it, and focuses its control. The field reached is outlined briefly in the accent colour. A group or a collection reached focuses the button folding it. The outline follows the active form view, and highlights the entry of the focused field. The outline keeps following the last active view of an instance while another view is active, such as the outline itself. While that view displays the source view, the outline still lists the entries, and a click opens the form view. The entries of a group can be folded in the outline independently of the form. Every entry of the outline can be folded at once by the button *Collapse all*, at the top of the panel, and unfolded by the button *Expand all*. The sections of the form keep their state.

## Issues

The entry of each missing or invalid field carries the marker of its state, in the colours of the form view, and so does the entry of a field holding a warning or an unresolved value. The entry of a group or a collection displays the number of issues within it, so a folded entry still signals them. Through a toggle at the top of the panel, the outline can be restricted to the entries with issues, so that an author can proceed through the remaining work.

## Search

The fields whose name or key holds every word typed are found through a search field at the top of the panel. The search ignores case, and reads underscores and hyphens as spaces, so `epistemic_aim` and `aim epistemic` both find the field *epistemic aim*. While the search field holds text, it can be cleared by a cross at its end. The focus stays in the search field, so the author types the next query at once. While the search field holds text, the panel lists the first 50 results in place of the entries, each with the names of the entries containing it. Choosing a result, by a click or by the key Enter for the first one, moves the form to its field and shows its instructions, as the help button of the field does. Therefore, an author finds a field and reads its instructions in one step. To open the panel with the focus in the search field, use the command *Search the fields*.
