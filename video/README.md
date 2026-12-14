# Documentary build pipeline

The documentary `Johnson_Family_History.mp4` runs 27:47 at 1920 by 1080 and 30 fps. The narrator is Bill using ElevenLabs v4 through OpenRouter.

Run `python3 video/gen_narration_eleven.py` before rendering the revision. This can incur charges. The generator checks the model, voice and spoken wording against `video/narration/speech_hashes.json`. It saves each new recording in `.cache/speech/` and waits for all parts before replacing the previous set. If synthesis stops, rerun the command to reuse completed recordings. The film builder checks the script against the recorded set and refreshes caption timing.

The final build writes the root MP4. Preserve the previous edition before replacing it and verify the new film before updating the media library.

## Directory layout

- `build_documentary.py`: Assembles all 26 chapters (flat text cards, static document overlays, Ken Burns historical photos, animated maps, and 10 June 2002 grandmother interview clips), syncs the chapter-anchored `johnson_library_score.mp3` automatically to `v3_chapter_starts.json` (falling back to looped `shenandoah.mp3`), mixes narration and interviews with sidechain ducking, generates single-box `.ass` subtitles, and outputs `../Johnson_Family_History.mp4`. Pass `--audio-only` to remix audio into the existing rendered video track without re-encoding video. Intermediate clips and decoded WAVs are cached inside `../.cache/video_build/` (gitignored).
- `build_johnson_library_score.py`: Combines Bill Frisell's *Shenandoah* (`shenandoah.mp3`) as the central 3-part theme with 6 Americana and Baroque chamber tracks from `nas.local:/volume1/music`, loudness-normalizes them to `-18.0 LUFS`, and adapts every cue boundary automatically from `v3_chapter_starts.json`.
- `build_themed_cards.ts`: Renders the 18 themed text and GeoJSON inset-map slides (SVG and PNG) into `cards/` using the 4-line color palette and US/Europe map geometry.
- `render_maps.ts`: Renders the 5 animated migration map videos (`maps/map_01_chesapeake.mp4` through `maps/map_05_illinois.mp4`) using `US_STATES_GEO` and `projectLonLat` from `../../family-tree-app/src/lib/migration.ts`.
- `gen_narration_eleven.py`: Generates or updates the ElevenLabs v4 narration MP3 parts in `narration/` and aligns per-sentence caption timestamps in `narration/meta.json` (requires `OPENROUTER_API_KEY` in `../.env` only when synthesizing missing or modified MP3 parts).
- `johnson_library_score.mp3`: Chapter-anchored 27:35 score assembled by `build_johnson_library_score.py` (with `shenandoah.mp3` as central theme).
- `shenandoah.mp3`: Bill Frisell's *Shenandoah (For Johnny Smith)*, used as the central recurring motif in `johnson_library_score.mp3` and as standalone fallback score.
- `gen_shenandoah.mjs`: Optional procedural acoustic guitar/piano generator for "Oh Shenandoah" (superseded by `shenandoah.mp3` in the final render).
- `cards/`: All 87 rendered slide PNGs, SVG sources, composite document cards, family/grandparent portrait collages, and color-coded overlay plaques referenced by `build_documentary.py`.
- `maps/`: Pre-rendered migration map MP4 clips for Acts I through V.
- `narration/`: Cached ElevenLabs MP3 narration parts (`26` files) and `meta.json` with full scripts and sentence timestamps.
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
# Rebuild the themed slides and inset maps into video/cards/
npx --yes tsx video/build_themed_cards.ts
python3 video/build_new_archive_cards.py

# Rebuild the 5 animated migration maps into video/maps/
npx --yes tsx video/render_maps.ts

# Record changed passages and refresh narration metadata
python3 video/gen_narration_eleven.py

# Assemble the full documentary -> Johnson_Family_History.mp4
python3 video/build_documentary.py
```

To force a clean rebuild of cached chapter clips or mixed audio, remove `.cache/video_build/` before running `python3 video/build_documentary.py`.
