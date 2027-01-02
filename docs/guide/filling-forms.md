---
tags:
  - guide
index: "[User guide](docs/guide/_index.md)"
aliases:
  - Filling a form
---
# Filling a form

Follow the [installation steps](installation.md) to install Ekphrasis in the vault. Keep the schema in the same vault. The schema of a record can be resolved through the configured registry, a modeline or a path rule. Their order is specified under [binding sources](../features/instance-files.md#^binding-sources). Follow the guide on [writing a schema](writing-schemas.md) to define the schema.

## Creating a record

To start a record, its writable contract must be registered in the configured schema registry. Then, the record can be created in three steps:

1. Run the command *Create instance* from the command palette.
2. Choose the titled contract and verify its logical identifier.
3. Enter the path of the new file, with the extension `.yaml` or `.yml`.

An existing path is refused, so no record can be overwritten. The new file opens in the form view. Its initial content is fixed by the [skeleton rules](../features/instance-creation.md#^skeleton).

## Filling the fields

The fields displayed at first are the required fields and the fields already stated in the record. Another field can become applicable after a choice, and is then revealed in the form. Likewise, an absent field is revealed when an issue is reported at it, so that the issue can be corrected there. If the choice changes before a value is entered, the field revealed by that choice disappears. A field holding an authored value remains visible. For an unrelated optional field, select it from *+ Add a field*. The control is then displayed without any change to the file. The field is added to the file by its first committed value. An uncommitted field selected manually can be closed by the action *Discard*.

Enter the value of each displayed field in its control. The value is saved as specified under [saving](../features/saving.md). A text field is saved when the focus leaves its control. The field is also saved after a pause in typing that lasts the configured *commit delay*. Therefore, the author can close the file and resume after reopening the record.

Four aids for filling the fields are available in the [form view](../features/form-view.md):

- the instructions and the examples of a field are displayed by the help button beside its label;
- a Markdown or LaTeX value is displayed rendered, and its text can be edited after a click on it;
- a group or a table can be collapsed, so that the form shows the part under work only;
- any field can be reached in one click from the [outline](../features/outline.md) in the side panel, opened by the command *Show outline*, or found by its name through the search of the outline, opened by the command *Search the fields*.

## Correcting issues

Before correcting issues, read any checker context below the schema path. In this context, a project checker can name the completion target applied to the partial record and distinguish later work from current defects. This context is not an issue.

To list the remaining work, the author can restrict the outline to the entries with issues, and follow each entry to its highlighted field. Each field holding an issue is also named in the box *Validation* at the top of the form, and can be reached by a click on its name. To run every rule at once, including the custom checkers of the project, the author can run the command *Validate instance*. The meaning of each issue is specified under [validation](../features/validation.md).

## Opening a generated view

To inspect the view associated with a completion target, configure the project command under the setting *Primary-view command*. For Gnomon, use the following argument list with the Python interpreter of the Gnomon environment:

```json
["-m", "gnomon", "views", "{vault}", "--scope", "{target}", "--output", "{vault}/views", "--result", "json"]
```

Run the command *Open primary view*, enter the completion target, and select *Generate and open*. The primary view is selected by Gnomon, which returns its path. Ekphrasis then opens that generated YAML file, and keeps no other view state. The generic producer contract is defined in the [generated-view specification](../features/generated-views.md#^primary-view-route).

## Editing the YAML text

Some edits are possible in the YAML text only, such as an edit of a key absent from the schema, of a comment, of a locked value or of the order of the keys. To switch to the YAML text of the file, and back to the form, run the command *Toggle form and source view*.
