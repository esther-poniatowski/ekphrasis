# Test protocol: Research state

This protocol verifies that a schema-declared unresolved value remains valid authored content. The form presents the value apart from validation defects and routes its summary to the field that holds it. A current assessment of a research producer supplies the contract and the record; Ekphrasis supplies no value or path specific to that producer.

## Setup

- [x] Run the production build and prepare the test vault. Materialize the current schema registry of the producer, its assessment contract and its assessment base schema in the vault at the relative paths published by the registry. → The registry resolves the logical contract of the assessment without a schema warning.
- [x] Copy a current assessment of the producer that holds one verdict `pending` into the disposable test vault. Set the Ekphrasis schema-registry setting to the materialized registry, then reload Obsidian without saving. → The assessment opens as a form through its logical contract.

## Distinguish and follow the state

- [x] Read the summaries above the form. → A box titled *Research state* reports one unresolved state. No box titled *Validation* is created for that verdict.
- [x] Read the pending verdict field. → Its value remains `pending`, and its field message states that the field records an epistemically unresolved state.
- [x] Select the field link in *Research state*. → The form moves to *Tests › admissibility › Admissible-explanans › Verdict* and focuses its dropdown.

## Observations

### Run 1 — 2026-11-10

Every item passed inside Obsidian 1.15.0 on macOS. The real assessment of the producer held one pending admissibility verdict. Ekphrasis displayed one unresolved state under *Research state*, displayed no validation summary for that value, and focused the exact pending verdict from the summary link.
