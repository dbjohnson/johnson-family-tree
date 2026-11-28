---
name: publish-cloudflare
description: >-
  Build, publish, and two-way sync the Johnson Family Tree web app on Cloudflare
  R2 and Cloudflare Workers, supporting both password-protected editable mode
  (with edits, media uploads, and --pull sync back to local ./data and ./media)
  and static read-only R2 hosting. Use when the user asks to publish, deploy,
  update, sync back, pull remote edits, share, password-protect, or unpublish
  the family tree on Cloudflare.
---

# Publish and sync Johnson Family Tree on Cloudflare

This skill builds the family tree (`VITE_STATIC_EXPORT=1`) and syncs it with Cloudflare R2 using a single `CLOUDFLARE_API_TOKEN`. It supports two modes:

1. **Editable password-protected mode (`--editable`)**: Deploys [worker.js](file:///home/bryan/code/johnson-family-tree/cloudflare/worker.js) bound directly to the private R2 bucket (`r2.dev` stays disabled so nobody can bypass authentication). Family members with the password can edit people, relationships, notes, and thumbnail crops, and upload photos or videos (including chunked multipart uploads for files over 80 MB). Every remote save uses `ETag` / `If-Match` optimistic concurrency checks and writes a backup snapshot under `_history/` in R2. Changes sync back into local `./data/*.json` and `./media/*` with `--pull`.
2. **Static read-only R2 mode (default without `--editable`)**: Static R2 hosting with optional PBKDF2-SHA256 `100,000`-round secret folder protection, matching `exif-db`'s R2 export workflow.

## Prerequisites

Collect credentials securely before running a live publish or pull. If `CLOUDFLARE_API_TOKEN` is not in the environment, request it using the secret prompt tool (`delivery: "file"`) rather than asking the user to paste tokens into chat.

| Environment variable | Required | Purpose |
| :--- | :--- | :--- |
| `CLOUDFLARE_API_TOKEN` | Yes (live calls) | API token with `Account -> Workers R2 Storage: Edit` (and `Account -> Workers Scripts: Edit` for `--editable`) |
| `CLOUDFLARE_ACCOUNT_ID` | Only if token spans multiple accounts | Cloudflare account ID (auto-detected when the token sees one account) |
| `R2_BUCKET` | No | R2 bucket name (defaults to `johnson-family-tree`; created automatically if missing) |
| `R2_WORKER` | No | Cloudflare Worker script name in `--editable` mode (defaults to bucket name) |
| `R2_SLUG` | No | Optional folder prefix inside a shared bucket |
| `R2_PUBLIC_URL` | No | Custom domain URL (defaults to `workers.dev` in editable mode or `r2.dev` in read-only mode) |
| `PUBLISH_PASSWORD` | No | Shared family password (or pass `--password`) |

## Step-by-step workflow

### 1. Verify tests and data integrity first

Run the local test suite before publishing:

```bash
pnpm test && pnpm typecheck
```

### 2. Verify the bundle locally (dry build)

Run `--build-only` to verify the production build and inspect the staged file count and total size:

```bash
node --experimental-strip-types .agents/skills/publish-cloudflare/scripts/publish-r2.ts --editable --build-only
```

### 3. Publish in editable password-protected mode

Deploy the R2 bucket contents and the authenticating Cloudflare Worker in one command:

```bash
node --experimental-strip-types .agents/skills/publish-cloudflare/scripts/publish-r2.ts \
  --editable \
  --password "<shared-password>"
```

Safety checks built into publish:

- Before uploading `tree.json`, the publisher checks the live remote `tree.json` `ETag` against the last synced `ETag` in `.cache/r2-publish.json`. If a family member edited the tree since the last sync, publish stops and instructs you to run `--pull` first (pass `--force` only to intentionally overwrite remote).
- `_history/` backup snapshots in R2 are preserved and never deleted during publish cleanup.
- Public `r2.dev` access is kept disabled in `--editable` mode so all traffic passes through Worker password verification.

### 4. Check for remote family edits (`--status`)

Inspect whether relatives made edits or uploaded new photos/videos on Cloudflare without changing any local files:

```bash
node --experimental-strip-types .agents/skills/publish-cloudflare/scripts/publish-r2.ts --status
```

This reports remote `ETag` drift, added/updated/deleted records, any field conflicts, new media files ready to download, and the latest `_history/` snapshots in R2.

### 5. Pull remote edits and media back to local (`--pull`)

Preview the merge and media download plan first:

```bash
node --experimental-strip-types .agents/skills/publish-cloudflare/scripts/publish-r2.ts --pull --dry-run
```

Then pull and merge remote changes into `./data/*.json` and `./media/*`:

```bash
node --experimental-strip-types .agents/skills/publish-cloudflare/scripts/publish-r2.ts --pull
```

How `--pull` merges safely:

- Downloads any newly uploaded or changed media files from R2 into local `./media/`.
- Performs a 3-way merge (`src/lib/treeSync.ts`) against the last synced base snapshot (`.cache/r2-base-tree.json`).
- Automatically remaps colliding newly-created record IDs (for example if both local and remote created `I430` or `M217`) and updates all cross-references so neither side's additions are lost.
- Merges non-overlapping edits on the same person (such as local notes edits combined with remote photo uploads or portrait crops).
- If the exact same field on the same record was edited differently on both sides, `--pull` aborts without touching local files, saves a remote backup to `.cache/r2-conflict-<timestamp>.json`, and lets you re-run with `--pull --prefer=remote` or `--pull --prefer=local`.
- If local also had unpushed edits that merged cleanly with remote, run publish afterward to push the merged tree back up to Cloudflare.

### 6. Read-only static R2 mode or unpublish

For a read-only static R2 publish (no Worker):

```bash
node --experimental-strip-types .agents/skills/publish-cloudflare/scripts/publish-r2.ts \
  --read-only \
  --password "<shared-password>"
```

Useful flags:

- `--exclude-videos`: Skip `.mp4`/`.mov`/`.webm` files for a fast lightweight publish.
- `--clear-password`: Remove password protection on next publish.
- `--unpublish`: Delete all published objects from R2 (and delete the Worker if in editable mode) and clear `.cache/r2-publish.json` and `.cache/r2-base-tree.json`.

### 7. Verify the live deployment

After publishing:

1. Confirm `site-config.json` returns `HTTP 200` with `editable: true` and `protected: true`.
2. Confirm unauthenticated `GET /api/tree` returns `HTTP 401` (in editable mode) or `<base>/tree.json` returns `404` (in static read-only mode).
3. Report the live URL, bucket, Worker name, password-protection status, and upload summary to the user.
