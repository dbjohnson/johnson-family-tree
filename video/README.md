# Documentary build pipeline

Scripts and artifacts used to generate `Johnson_Family_History.mp4` (`1920x1080`, `30 fps`, `26:44`, H.264/AAC) from the family archive in `media/`, `data/`, `src/lib/migration.ts`, and `video/shenandoah.mp3`.

## Directory layout

- `build_documentary.py`: Assembles all 26 chapters (flat text cards, static document overlays, Ken Burns historical photos, animated maps, and 10 June 2002 grandmother interview clips), mixes narration and the looped `shenandoah.mp3` background track with sidechain ducking, generates single-box `.ass` subtitles, and outputs `../Johnson_Family_History.mp4`. Intermediate clips and decoded WAVs are cached inside `../.cache/video_build/` (gitignored).
- `build_themed_cards.ts`: Renders the 18 themed text and GeoJSON inset-map slides (SVG and PNG) into `cards/` using the 4-line color palette and US/Europe map geometry.
- `render_maps.ts`: Renders the 5 animated migration map videos (`maps/map_01_chesapeake.mp4` through `maps/map_05_illinois.mp4`) using `US_STATES_GEO` and `projectLonLat` from `../src/lib/migration.ts`.
- `gen_narration_eleven.py`: Generates or updates the ElevenLabs v4 narration MP3 parts in `narration/` and aligns per-sentence caption timestamps in `narration/meta.json` (requires `OPENROUTER_API_KEY` in `../.env` only when synthesizing missing or modified MP3 parts).
- `shenandoah.mp3`: Acoustic guitar background track looped across the documentary.
- `gen_shenandoah.mjs`: Optional procedural acoustic guitar/piano generator for "Oh Shenandoah" (superseded by `shenandoah.mp3` in the final render).
- `cards/`: All 87 rendered slide PNGs, SVG sources, composite document cards, family/grandparent portrait collages, and color-coded overlay plaques referenced by `build_documentary.py`.
- `maps/`: Pre-rendered migration map MP4 clips for Acts I through V.
- `narration/`: Cached ElevenLabs MP3 narration parts (`22` files) and `meta.json` with full scripts and sentence timestamps.
- `documentary_v3.ass` and `v3_chapter_starts.json`: Final single-box subtitle track and chapter start timestamps produced by `build_documentary.py`.
- `ancestor_history.md`: Historical research synthesis compiled from the archive before scripting the documentary.

## Prerequisites

- `ffmpeg` and `ffprobe` (with `libx264`, `libass`, and `aac`)
- `rsvg-convert` (`librsvg`)
- `python3` with `pycairo`
- Node.js / `pnpm` (`npx --yes tsx` for TypeScript scripts)

## Rebuild commands

Run all commands from the repository root:

```bash
# Rebuild the 17 themed slides and inset maps into video/cards/
npx --yes tsx video/build_themed_cards.ts

# Rebuild the 5 animated migration maps into video/maps/
npx --yes tsx video/render_maps.ts

# Optional: synthesize missing narration MP3 parts and refresh video/narration/meta.json
python3 video/gen_narration_eleven.py

# Assemble the full documentary -> Johnson_Family_History.mp4
python3 video/build_documentary.py
```

To force a clean rebuild of cached chapter clips or mixed audio, remove `.cache/video_build/` before running `python3 video/build_documentary.py`.
