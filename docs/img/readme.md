# Documentation diagrams

The explanatory PNGs are illustrations, not executable architecture
specifications. README, architecture, configuration, migration, and
public-contract prose is authoritative for details.

## Diagram assets

`architecture.png` is a historical v8 illustration: it depicts a
Plannotator adapter that is no longer part of Pi Sych. Use the
architecture prose for the current package.

The following illustrations are useful for orientation:

- `workflow.png` is the general-audience overview: relevant skills and
  project files may help, workers are optional, and humans retain
  consequential decisions.
- `skills_architecture.png` shows seven public umbrella skills and keeps
  skill-local modules and shared methods in the private building-block
  layer.
- `review_workflow.png` shows a suggested review/revision pattern,
  including a separate debate path and human decisions. It does not make
  Plannotator or any single sequence mandatory.
- `logo.png` is the project logo used by the README and package gallery.
  Its terminal text, including `pi_sych run` and `pew-pew`, is
  decorative and does not describe supported Pi Sych commands or
  integrations.

`supervisors_context.png` is retained as a historical asset only. See
the [compaction design](../compaction-design.md) for current behavior.

All diagrams are compact summaries. They do not replace the detailed
contracts or establish semantic approval, source verification, or
successful tool access.
