# Test protocol: Controlled findings

This protocol checks the position and the two routes of a controlled finding. The checker names the authored field that activates the issue. The validation summary presents that dependency before its ordinary issue counts and links to the controlling field and the repair target. The test changes only the disposable copy of `research/question.yml` in the generated test vault.

## Setup

The setup runs a Python checker of the test vault against an incomplete question. The checker returns the controlling field under the key `controlled_by` of a located issue, since Ekphrasis reads no controlling field from a findings log.

- [ ] Run the production build and prepare the test vault. Reload Obsidian without saving. → The updated plugin loads in the test vault.
- [ ] Write the file `checkers/controls.py` in the test vault with the function below. → The file holds one function, `requested_relation`.

  ```python
  def requested_relation(value, **context):
      """Report the requested relation that an explanatory aim requires."""
      task = value.get("task") or {}
      if task.get("epistemic_aim") != "explanation" or task.get("requested_relation") not in (None, "", "open"):
          return []
      return [{
          "message": "An explanatory aim requires the requested relation.",
          "severity": "error",
          "pointer": "/task/requested_relation",
          "controlled_by": "/task/epistemic_aim",
      }]
  ```

- [ ] In the plugin settings, select a Python interpreter. Register the checker name `controls` for the module `checkers/controls.py` and the function `requested_relation`, with the instance schema `research/schemas/question.schema.yaml`. → The checker starts for `research/question.yml`.
- [ ] In the disposable test-vault copy of `research/question.yml`, leave the field `task.requested_relation` empty while the field `task.epistemic_aim` holds `explanation`. Reload Obsidian without saving and wait for the checker. → The form reports that the explanatory aim requires the requested relation.

## Read and follow the group

The summary must expose the dependency without removing the ordinary issue report.

- [ ] Read the validation summary. → A group labelled *Controlled by task › epistemic aim* contains the finding at *task › requested relation* and its message.
- [ ] Read the summary from top to bottom. → The controlling-field group precedes the line for the missing fields, which precedes the line for the invalid values.
- [ ] Compare the group with the ordinary issue counts and the field issue. → The missing-field count and the issue at the requested relation remain present; independent findings remain in their ordinary places.
- [ ] Select the controlling-field link. → The form moves to the field *epistemic aim* and focuses its control.
- [ ] Return to the summary and select the repair-target link. → The form moves to the field *requested relation* and focuses its control.

## Observations

### Run 1 — 2026-11-10

Every item passed inside Obsidian 1.15.0 on macOS. A property of the findings log of a research producer supplied the group; Ekphrasis no longer reads that property, so the setup above replaces the log by a Python checker. Both links opened the expected field, and the complete validation report remained visible. The fixture contained no warning; the component regression supplies an intentionally scrambled warning and error to verify that warnings follow errors.
