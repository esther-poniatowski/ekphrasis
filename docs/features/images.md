---
tags:
  - feature
index: "[Features](docs/features/_index.md)"
aliases:
  - Images
---
# Images

The images of a record, such as SVG and PNG files of the vault, are displayed by its form, as the [requirement on images](../requirements.md#^images) demands. An image reaches the form in one of two ways.

## Images embedded in values

An image can be embedded in a value of kind `markdown-line` or `markdown`, as in a note, by an embed such as `![[diagram.svg]]` or `![diagram](figures/diagram.png)`. The value renders through the Markdown renderer of Obsidian, as the [form view](form-view.md) specifies, with the instance as the source of its links. Therefore, the image is expected to display inside the rendered value, resolved as in a note located at the instance. This display is verified for SVG and PNG files by the first step of the milestone *Images*.

## Fields holding an image

An image is held by a field of kind `image`. The value of this field gives the path of an image file, which must be written from the folder of the instance, as the path of a modeline is, such as `figures/diagram.svg`. That image is displayed by the form in place of the text of the value, and another file of the vault can be chosen through a control next to the image. The formats admitted are those that Obsidian displays natively: SVG, PNG, JPEG, GIF and WebP.

A path written from the folder of the instance stays valid when the folder of a project moves to another vault, and can be read by a custom checker outside Obsidian. The links of a renamed file are rewritten by Obsidian in notes only, so the value of a field is not rewritten when its image is renamed.

Two sources set the width of a displayed image, the second overriding the first:

- the keyword `x-image-width` of the field sets the width of each of its images, in pixels or as a percentage of the width of the field, such as `320px` or `50%`. Without it, an image takes the width of the field, and never exceeds its own width;
- a value written as a mapping holding the keys `path` and `width` sets the width of its own image, in the same units. A value written as a plain path takes the width of the field.

```yaml
figure: figures/diagram.svg
detail:
  path: figures/detail.png
  width: 320px
```

Both forms of the value are admitted by the schema of a field of kind `image`, so that the width is validated by JSON Schema, and the path and the width can be read directly by a custom checker.
