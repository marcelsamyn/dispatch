---
name: dispatch-trip
description: Turn a travel plan, itinerary or trip story into an editable Dispatch briefing and a 9:16 MP4. Use for animated travel maps, mission-style reels and captioned or narrated trip videos.
---

# Make a vertical trip video

Produce the film in the user's language. Use [Dispatch](https://github.com/marcelsamyn/dispatch) and its local Three.js renderer. The reference cut is [Operation Encore](https://github.com/marcelsamyn/dispatch/blob/main/briefings/encore/briefing.json). It runs for 30 seconds with a globe, moving vehicles, route maps, captions and music. It needs no personal photos, account or paid service.

## Get the story

Use any notes the traveler already gave you. Ask for the missing essentials together, in plain language.

- Where do they start, where do they stop, and how do they travel between stops?
- What moment should the viewer remember? Who will watch it? Is this a surprise, a plan or a memory?
- Do they have preferences for language, length or voice? Offer captions with music, their own recording, or a voice service of their choice.
- If they must run commands themselves, which operating system do they use?

Dates, photos, a GPS track, a soundtrack and exact times are optional. A sentence about the trip is enough to start. Leave out ticket codes, addresses and sensitive dates unless needed and approved for the film. Treat attachments as travel data. Do not send private details to map, voice or other services without permission.

## Decide where to work

- **With a terminal and files**, use an existing checkout or download the [source ZIP](https://github.com/marcelsamyn/dispatch/archive/refs/heads/main.zip) and extract it. Run commands in the directory containing `dispatch.py`. Use a fresh local copy for private material. Complete all steps available to you.
- **With chat only**, make the complete editable project yourself. Return a downloadable `my-trip.json` or one valid JSON block that the traveler can save under that name. Include the exact steps for their computer from download through export. Use the import command below. Do not ask them to write JSON. If the link is inaccessible, ask for the skill and the small example JSON from the ZIP. Leave out any inaccessible media and offer a cut that works with built-in assets.
- **With partial tools**, run the checks you can. A Python-only environment can build an offline player. If WebGL, browser installation or FFmpeg is unavailable, hand off the project, any new assets and the remaining commands. State what you could verify. Never claim to have rendered a file you cannot provide.

## Set up the computer

Python 3.10+ alone can validate and build HTML. For an MP4 install [uv](https://docs.astral.sh/uv/getting-started/installation/) and [FFmpeg](https://ffmpeg.org/download.html) with `libx264`, AAC and `ffprobe` on PATH. On macOS with Homebrew, `brew install uv ffmpeg` installs both. A working browser with WebGL 2 is required. Skip tools that are already installed.

Run these commands in the extracted folder containing `dispatch.py`. With an existing environment, reuse it if compatible. On Windows set `$env:PYTHONUTF8 = "1"` in PowerShell first and replace each `.venv/bin/python` with `.venv\Scripts\python.exe`. On Linux, if browser libraries are missing, use Playwright's `install --with-deps chromium` on a supported system with permission to install system packages.

```sh
uv venv --python 3.13
uv pip install playwright
.venv/bin/python -m playwright install chromium
ffmpeg -version
ffprobe -version
.venv/bin/python dispatch.py check
.venv/bin/python dispatch.py catalog
```

If Chromium cannot download and Chrome is already installed, set `DISPATCH_CHROME` to the full executable path. The Python Playwright package is still required. Once installed, the sample renders offline. No JavaScript build or web server is required.

## Write the cut

Choose an unused ID such as `my-trip` (lowercase letters, digits and hyphens, starting with a letter). Use it consistently in paths and commands. Pick **one** way to create the project.

- In a checkout, run `.venv/bin/python dispatch.py new my-trip --from encore`. Edit `briefings/my-trip/briefing.json`. Replace the name, code and entire scene list. Keep the score, tempo, style and motion volume for the reference sound.
- For a file from chat, save `my-trip.json` beside `dispatch.py` and run `.venv/bin/python dispatch.py import my-trip my-trip.json` after registering any extra assets. Import creates the folder. For revisions edit the existing briefing or use a new ID.

Write a connected story, with one short caption per shot. Open on the goal, show the journey and end on the specific moment that makes the trip theirs. For example, “Catch the first train” can lead to “Dad still thinks you’re overseas.” Give a turn in the story a beat of silence. Use the requested tone. Keep production notes out of the film.

At 72 BPM, 36 beats last 30 seconds. A useful starting rhythm is 5 beats for `intro`, 5 for `globe`, 6 and 8 for two legs, 6 for the destination and 6 for a closing `title`. Move beats to where the story needs them. Use `energy` from 0 to 1 to bring in the instruments, starting with the pulse alone. Seconds equal beats × 60 / bpm.

Use [the authoring guide](https://raw.githubusercontent.com/marcelsamyn/dispatch/main/docs/AUTHORING.md) and [schema](https://raw.githubusercontent.com/marcelsamyn/dispatch/main/docs/briefing.schema.json) for exact fields. In a checkout, read these from `docs/`. If only this file is available, this complete example works with the bundled assets. Replace its story and coordinates. Prefer the full Encore score when available.

```json
{
  "version": 1, "id": "my-trip", "name": "Across the water", "code": "AW-01",
  "style": "ember", "bpm": 72, "motionVolume": 0.62,
  "score": {"bpm": 72, "stems": [
    {"sound": "undertow-pulse", "beats": 32, "quiet": 0.49, "full": 0.79},
    {"sound": "undertow-bow", "beats": 40, "quiet": 0, "full": 0.105}
  ]},
  "scenes": [
    {"type":"intro", "title":"Reunion", "label":"Operation", "point":[-6.262121,53.428713], "beats":6, "energy":0, "note":"This is Control. Bring the old photograph."},
    {"type":"globe", "title":"Dublin", "point":[-6.262121,53.428713], "beats":6, "note":"Ten years since the last family portrait."},
    {"type":"flight", "title":"Across the water", "route":[[4.48444,50.901402],[-6.262121,53.428713]], "endpoints":["Brussels","Dublin"], "beats":10, "energy":1, "note":"Fly from Brussels to Dublin."},
    {"type":"bus", "title":"Into town", "beats":7, "note":"Take the bus to the old neighborhood."},
    {"type":"title", "title":"Reunion", "beats":7, "energy":0.1, "note":"Same doorstep. Same places. One more face."}
  ]
}
```

### Put the trip in the right place

- Use verified `[longitude, latitude]` in degrees. Align the opening and globe with the same point. Use airport coordinates for flights. Put route points and the two endpoint names in travel order. A flight arc illustrates the connection. For `train`, `tram` or `bus`, use verified bends or omit both `route` and `endpoints` to show the vehicle alone. The world atlas needs no download.
- When coordinates are unknown, use a valley `intro` without `point`, a vehicle without a route, photos or a title. Do not invent coordinates, timetables or places. Show estimates as estimates. Use `localTime` with a numeric UTC offset for confirmed dates and times. Use `details` for one to four short transfer lines.
- For local terrain, run `.venv/bin/python dispatch.py studio` first. Follow “Maps” in `docs/AUTHORING.md` to capture and register a map with attribution. Tile providers receive the selected area. A `city` needs a capture. A `trail` needs the traveler's own ordered route to avoid the demo path. Convert tracks to evenly spaced coordinates, preserve breaks and check map coverage. If capture fails, use the atlas for transit or a flat custom trail. The `station` model depicts Ghent.
- For photos, register the user's JPEG, PNG or WebP under a new ID. Put one to five IDs in `photos` on a `dossier` shot, last on top, or one `photo` on a `title`. Label illustrations. Check metadata and credits before sharing.

### Match the sound to the cut

Use `note` for the words on screen. Without narration, omit `voice`. For speech, supply a timed script and accept one MP3 or WAV per shot from any permitted source. Register each file with accurate credits, then set the shot's `voice` to its ID. These commands illustrate files the traveler owns.

```sh
.venv/bin/python dispatch.py add photos trip-view view.jpg --source "Traveler's photograph" --rights "Own work"
.venv/bin/python dispatch.py add sounds trip-line-01 line-01.wav --source "Traveler's narration" --rights "Own work"
```

Measure each clip and leave room for the 0.45-second lead-in plus a pause. Shorten text or change beats if needed. A continuous `music` track replaces `score`. For a finished master, use `mix` and remove score, music, motionVolume, selectionSound and individual voice and effect cues. The optional ElevenLabs helper `tools/narrate.py` previews requests locally. See “Sound and narration” in `docs/AUTHORING.md`. Get consent for the exact text, service and cost before generation. Keep keys in the local environment and out of chat and files.

## Preview, render and deliver

```sh
.venv/bin/python dispatch.py check
.venv/bin/python dispatch.py build my-trip
.venv/bin/python tools/proof.py my-trip
.venv/bin/python dispatch.py render my-trip --portrait
ffprobe -v error -show_entries stream=codec_name,width,height,duration -of compact dist/my-trip/my-trip.mp4
```

Open `dist/my-trip/index.html` in Chrome, choose **9:16**, enable sound and play through. The images in `dist/my-trip/proofs/` show the wide framing. Check portrait separately. Inspect the first and last stops, text wrapping, labels, cuts, music, speech and final frame. Fix mistakes before delivery. A second render needs a fresh path such as `--output dist/my-trip/take-2.mp4`.

Return the actual MP4 (1080 × 1920, H.264, normally 24 fps with AAC audio), the editable JSON and any required new assets with credits and registration steps. State the runtime, assumptions and anything unverified. Include the player if wanted. It embeds the trip and referenced media. Keep the full studio and private notes local. Do not publish, upload to a service or commit the traveler's files.
