---
name: publish-cloudflare
description: >-
  Build, publish, and two-way sync the Johnson Family Tree archive on Cloudflare
  R2 and Cloudflare Workers using the shared family-tree-app engine, supporting
  both password-protected editable mode (with edits, media uploads, and --pull
  sync back to local ./data and ./media) and static read-only R2 hosting.
---

# Publish and sync Johnson Family Tree on Cloudflare

Run all commands from `/home/bryan/code/johnson-family-tree`. Publishing delegates to `../family-tree-app/.agents/skills/publish-cloudflare/scripts/publish-r2.ts` with `FAMILY_DIR=$PWD` and reads defaults (`r2Bucket: "johnson-family-tree"`, `r2Worker: "johnson-family-tree"`) from [family.config.json](/home/bryan/code/johnson-family-tree/family.config.json).

For full documentation of flags, conflict resolution, and credentials, see [family-tree-app publish-cloudflare SKILL.md](/home/bryan/code/family-tree-app/.agents/skills/publish-cloudflare/SKILL.md).

## Quick commands

```bash
# Verify archive tests and shared engine typecheck
pnpm test && pnpm typecheck

# Dry build locally
pnpm publish:r2 -- --editable --build-only

# Publish editable password-protected mode
pnpm publish:r2 -- --editable --password "<shared-password>"

# Check remote family edits without touching local files
pnpm publish:r2 -- --status

# Pull and 3-way merge remote edits + uploads into ./data and ./media
pnpm publish:r2 -- --pull --dry-run
pnpm publish:r2 -- --pull
```
