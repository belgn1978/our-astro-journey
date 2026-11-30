# Astro migration notes

The original three-route prototype is superseded by the full route-coverage work on this branch. Current implementation, validation and deployment boundaries are tracked in:

- [ASTRO_MIGRATION_PROGRESS.md](ASTRO_MIGRATION_PROGRESS.md)
- [ASTRO_PAGE_INVENTORY.md](ASTRO_PAGE_INVENTORY.md)

The original prototype commit history remains available on `astro-migration`. The current branch is based on the latest production source and includes an isolated build workflow. It does not change the production GitHub Pages workflow, DNS, IONOS, PHP services or Content Control.

Astro's static build currently renders the three initially prototyped pages from the latest production HTML and generates the remaining existing routes through a compatibility adapter. That preserves current copy and SEO exactly while the reusable Astro page templates are developed and compared. This adapter is a migration bridge, not the final content architecture.
