# Dispatch

Turn a trip into a vertical mission briefing. A globe locks onto the destination, a route unfolds under a moving plane or train, and the music changes with each scene. Export a **1080 × 1920 MP4** or open the same trip in an interactive, offline player.

[![Four frames from Operation Encore. A globe lights up, the camera finds New York, a jet crosses the Atlantic and a train heads into Manhattan.](docs/encore.jpg)](docs/encore.mp4)

[Download the 30-second preview with sound](https://raw.githubusercontent.com/marcelsamyn/dispatch/main/docs/encore.mp4) · [See the six scenes that make it](briefings/encore/briefing.json)

## Make your own video with ChatGPT

Copy this prompt into ChatGPT. Add a sentence about your trip, or let it ask you. You can start with just the places, how you’ll get there and one moment you care about.

```text
Make a 30-second vertical video of my trip in the style of Dispatch’s
Operation Encore. Read and follow this guide before starting.

https://raw.githubusercontent.com/marcelsamyn/dispatch/main/skills/dispatch-trip/SKILL.md

Ask me for the missing trip details. Use animated maps, short captions
and music. Offer voiceover as an option. Keep my trip private.
If you can run Dispatch, render and check the MP4 and give me the file.
Otherwise give me the complete editable project and walk me through
rendering it on my computer. If the link won’t open, ask me for SKILL.md.
```

For example, *“We’re taking the train from Paris to Lyon, then a bus to the village where we met. It’s a surprise for our tenth anniversary. Tell it in French.”*

If ChatGPT can’t read the link, attach [SKILL.md](skills/dispatch-trip/SKILL.md) and [the example JSON](briefings/encore/briefing.json). Share only details you’re comfortable putting in the chat. You can add photos or recordings locally. No voice subscription or API key is required.

## Try it on your computer

[Download the source ZIP](https://github.com/marcelsamyn/dispatch/archive/refs/heads/main.zip), extract it and open a terminal in the folder containing `dispatch.py`. Or clone with `git clone https://github.com/marcelsamyn/dispatch.git` and run `cd dispatch`.

With [Python 3.10 or later](https://www.python.org/downloads/), you can watch the example without installing anything else. On Windows, use `py -3 -X utf8` in place of `python3`.

```sh
python3 dispatch.py check
python3 dispatch.py build encore
```

Open `dist/encore/index.html` in Chrome with WebGL 2 enabled. Choose **9:16**, turn on audio and press **Play**. Drag to orbit, scrub to replay a shot or swipe up on a phone to advance. The player runs offline.

### Render the MP4

Install [uv](https://docs.astral.sh/uv/getting-started/installation/) and [FFmpeg](https://ffmpeg.org/download.html) with the `libx264` and AAC encoders. On macOS with Homebrew, run `brew install uv ffmpeg`. Then run the following once in a fresh checkout.

On Windows, first run `$env:PYTHONUTF8 = "1"` in PowerShell and replace `.venv/bin/python` with `.venv\Scripts\python.exe` throughout.

```sh
uv venv --python 3.13
uv pip install playwright
.venv/bin/python -m playwright install chromium
ffmpeg -version
```

If Chromium is already installed, you can set `DISPATCH_CHROME` to its executable path instead of downloading another browser.

```sh
.venv/bin/python dispatch.py render encore --portrait
```

Open `dist/encore/encore.mp4`. Export uses the scripted camera at 24 fps. For another take, add `--output dist/encore/take-2.mp4`. The **9:16** button controls preview only. Keep `--portrait` on the render command.

### Use the project ChatGPT gave you

Save `my-trip.json` beside `dispatch.py`. If you added your own media, [register the files](docs/AUTHORING.md#reusable-assets) first. Use an unused name when importing.

```sh
.venv/bin/python dispatch.py import my-trip my-trip.json
.venv/bin/python dispatch.py build my-trip
```

Review `dist/my-trip/index.html` in portrait with sound. Edit `briefings/my-trip/briefing.json` to make changes. When ready, run `.venv/bin/python dispatch.py render my-trip --portrait`. The film lands in `dist/my-trip/my-trip.mp4`.

## Edit a trip yourself

Run `python3 dispatch.py studio` and open `Dispatch.html`. Choose **Operation Encore**, then **Edit briefing**. Apply changes before switching scenes. **Save project** downloads the JSON. Unsaved changes live only in that tab. Import the download under a fresh name to render it.

Prefer a text editor? Run `python3 dispatch.py new weekend --from encore` and open `briefings/weekend/briefing.json`. Replace the story and route. Six beats at 72 BPM give you five seconds. Run `python3 dispatch.py check` to see the duration.

- [Plan the shots](docs/AUTHORING.md) and [trace a route](docs/AUTHORING.md#show-a-journey) by train, tram, bus or plane. [Westbound](briefings/westbound/briefing.json) shows how a route crosses the date line.
- [Add photos](docs/AUTHORING.md#reusable-assets), [capture terrain](docs/AUTHORING.md#maps), [record narration](docs/AUTHORING.md#sound-and-narration) or [change the music](docs/AUTHORING.md#fit-a-score-to-the-cut).
- [Add an itinerary](docs/AUTHORING.md#add-an-itinerary) to build a separate offline `itinerary.html` for the trip. Check live schedules with the operator.
- [Explore the Three.js renderer](docs/ENGINE.md) or inspect the [project schema](docs/briefing.schema.json). Ordinary trips need no JavaScript build.

## Share the film

The MP4 contains the finished picture and sound. The player embeds the trip, source media and any itinerary. **Keep Dispatch.html private.** It contains the entire local catalog. Work in a private copy and keep personal briefings and library files out of public commits.

The original code and public example scripts use the [MIT license](LICENSE). You can use original Dispatch media in finished videos. Third-party terms still apply. Review [sources and media permissions](docs/SOURCES.md) and your build’s `credits.txt` before publishing. Include required credits with the film.
