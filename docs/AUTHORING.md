# Briefing contract v1

Run commands from the folder containing `dispatch.py`. If you followed the [movie setup](../README.md#render-the-mp4), use `.venv/bin/python` (Windows PowerShell `.venv\Scripts\python.exe`) for `python3` below so the map tools can find Playwright.

A briefing is a UTF-8 JSON object at `briefings/<id>/briefing.json`. Give the folder and id the same lowercase slug. Each style is a four-colour JSON file under styles/. Copy a style to a new slug to introduce a different palette.

```json
{
  "$schema": "../../docs/briefing.schema.json",
  "version": 1, "id": "test-flight", "style": "polar",
  "name": "Test Flight", "code": "TF-01", "bpm": 80,
  "scenes": [
    {"type":"model","model":"orbiter","title":"Relay 04","camera":"orbit","beats":8,"sound":"lock"},
    {"type":"title","title":"Signal acquired","beats":4,"note":"The line is open."}
  ]
}
```

The example lasts nine seconds. Duration is the sum of beats times 60 divided by BPM. Fractional beats work. A scene requires type, title and beats. Optional note is a single caption, label is the short heading and sound is a library cue ID. point uses [longitude, latitude] in degrees and elevation uses metres. Include physical location numbers only where known. Sample schedules and illustrations are creative examples.

| Type | Inputs and behavior |
| --- | --- |
| intro | A simulated uplink reveals the mission name. Set `point` for a globe or leave it out for a valley. |
| globe | Required point. The globe turns and acquires that point. |
| city | Use map with a saved map ID or a captured city payload. To inherit the coordinate and elevation, omit point and elevation. The scene can override label, note, beats, title, sound, yaw and relief. |
| model | Use model with a GLB ID. camera accepts orbit, profile or push. yaw rotates around the vertical axis in degrees. Without a map, the object is centered and fitted to the display and the first animation clip plays. With a map, the model uses its own origin, meter scale and yaw. The camera moves relative to the surrounding terrain. Both modes play the first animation clip. |
| station | An illustration of Gent-Sint-Pieters. Use a map and yaw to place it. |
| train, tram, bus | Show a vehicle alongside a [route map](#show-a-journey). A saved map gives more detail than the world atlas. |
| flight | Trace a great-circle route on the world atlas. Supply at least two route points. |
| dossier | Set photos to one through five photo IDs. The last is on top. |
| title | Set an optional photo ID. |
| trail | Use map and route together. Supply evenly spaced [longitude, latitude] or [longitude, latitude, elevation] samples from a GeoJSON LineString. Omitting the route loads the demo trail. Legacy custom routes without a map have a flat base. |
| signal | Procedural bars. Use as an abstract visual interlude. |

The editor's pictures arrays override library imagery with inline JPEGs. Use short captions so the portrait version remains readable. Duration, text and camera moves are deterministic at each timestamp.

Adjacent shots share part of a beat for the transition. A photograph can slide over a moving train, and the last print can open into a map. For a continuous pullback into a trail, put a city shot just before it and keep the city focus near the center of the trail map. The city camera eases its yaw toward the route heading. These overlaps preserve the briefing duration.

## Open a mission

In **Edit briefing**, select the first scene, choose **intro**, click **Insert after**, then **Move earlier**. Set **Section label** to “Operation” and **Scene title** to the mission name. Enter both coordinates for a globe, or clear both for an abstract valley. The progress bar and signals follow the shot clock and work offline.

```json
{
  "type": "intro", "title": "Encore", "label": "Operation",
  "point": [-73.7789, 40.639447], "beats": 8, "energy": 0,
  "note": "This is Control. You have one night."
}
```

At 72 BPM, eight beats last 6.67 seconds. For a two-sentence opening, the second caption appears 40% of the way through. The name settles halfway through. See [Operation Encore](../briefings/encore/briefing.json).

For a longer opening, try ten beats. Separate the greeting, mission name and objective with a period and a space. The second caption starts when the uplink connects, one third of the way through. The objective appears at 55% and stays until the cut.

Use the same point in a following `globe` shot to align the two views. The incoming arcs are illustrative. They do not represent satellite tracks.

## Show a journey

The top compass follows the camera on terrain and globe shots. The accent needle points north. Flat route maps keep north at the top. Hide the HUD to hide the compass.

In **Edit briefing**, select a train, tram, bus or flight and click **Insert after**. Replace the sample title, label and endpoint names. Enter one longitude, latitude pair per line in **Route points**. Choose a vehicle under **Library model** and click **Apply changes**. Drag the vehicle to inspect it. The map stays north-up.

| Scene | Available models, default first |
| --- | --- |
| train | `train-intercity`, `train-double-deck` |
| tram | `tram-articulated` |
| bus | `bus-city` |
| flight | `airbus-a320neo`, `boeing-737-max-8`, `boeing-747-400` |

The camera follows five connected train cars through a tunnel, a tram along city rails, a bus past trees or an aircraft above clouds. The scenery illustrates the mode of travel. Use the map to follow the geographic route. The vehicle keeps moving during the short map holds at departure and arrival.

For ground travel, choose a saved area that contains every point. Supply bends in travel order. Two points draw a straight connection. A ground shot without a map uses the world atlas, which has little detail at street level. Ground shots without routes keep the moving scene and omit the map. Keep source and license information for adapted paths in `routeCredit`.

For flights, enter airport coordinates. The player draws the shortest arc between each pair, including across the date line. These arcs illustrate a journey and do not predict the flight plan. See [Westbound](../briefings/westbound/briefing.json).

```json
{
  "type": "flight", "title": "Dublin", "beats": 9,
  "model": "boeing-737-max-8",
  "endpoints": ["Brussels", "Dublin"],
  "route": [[4.48444, 50.901402], [-6.262121, 53.428713]]
}
```

The dashed line shows the remaining distance. The bright line follows the vehicle, and the pale line shows earlier legs, including walks. The player fits the current route and earlier legs on the same map. It adds a small overview when a wider previous capture covers the local leg. Use **Optional leg only** (`"alternative": true`) for each detour scene to keep it off later maps. The itinerary has its own text field for alternatives.

Set `localTime` and `arriveAt` with numeric UTC offsets to advance the trip clock with distance. Times between stops are illustrative. The scene length still comes from beats and tempo.

## Reusable assets

The four catalog kinds are models (.glb), photos (.jpg, .jpeg, .png, .webp), sounds (.wav, .mp3) and maps (.json). Each file has an adjacent `<id>.asset.json`. Run dispatch.py add to create both from a source file outside the destination. Use assets you have rights to use.

```sh
python3 dispatch.py add models drone-v1 /path/to/drone.glb --source "Designer and date" --rights "Usage terms"
python3 dispatch.py add photos overlook /path/to/photo.jpg --source "Photographer" --rights "Usage terms"
python3 dispatch.py add sounds north-mix /path/to/master.wav --source "Recording session" --rights "Usage terms"
```

Use a self-contained uncompressed glTF 2.0 binary, Y up, embedded PNG/JPEG textures, no external URIs or compression extensions. Bake transforms. Check scale and orientation in a proof. Keep assets light for browser playback. As a worked example, run `python3 library/sources/orbiter.py /tmp/new-orbiter.glb` with an unused path. The current orbiter is already registered. Register a new ID only when the design changes.

## Trip details

Use `details` for one to four short lines such as an arrival, a departure and the transfer time. The studio takes one entry per line. A city shot can include a library `photo` or one uploaded picture to show the place alongside its map. Keep captions for speech. Preview long text and trail labels in both orientations.

## Captions

Put the words you want on screen in the shot’s `note`. The letters roll into place from left to right in at most 1.32 seconds. Keep each line short and check the two-line wrap in portrait. Leave `note` empty to hide the whole caption box.

The orb follows the shot’s `voice` recording. If there is no narration, it follows the shot’s `sound`, then falls back to the project’s `music` or the first stem of its `score`. A project with a single `mix` uses that recording. The orb drifts during silence. Wide frames also show the last second of audio when space permits.

## Fit a score to the cut

Copy the `score` from [Encore](../briefings/encore/briefing.json) into a briefing without `music` or `mix`. Choose **Edit briefing → Score energy for this shot** in the studio. Encore opens at 0% with just the bass pulse. Try 20% for first light, 60% for transit and 100% for a decision. Apply the edit and save the project. In JSON, `energy` runs from 0 to 1 and defaults to 0.5.

Each stem is one recorded part. Give it a registered `sound`, a loop length in `beats`, and two gain settings from 0 to 1. At zero energy the player uses `quiet`. At maximum energy it uses `full`. A drone can recede as the pulse rises. Set both gains to zero to mute a part.

Record each part from the same downbeat at `score.bpm`. Wrap the instrument tails into the start of the loop. The recording must cover at least the declared beats. Extra audio after the loop end is ignored. Changing the briefing BPM changes playback speed and pitch together. Change shot lengths to keep the original pitch.

Parts keep playing through cuts. The mix moves between shot levels over three beats, shortens the ramps for brief shots and fades at the end. Dispatch centres the low bass, widens upper reflections and rounds peaks before the voice lowers the backing. Check the mix with headphones and in mono. Playback and export use the same processing.

## Sound and narration

Set `motionVolume` on the briefing from 0 to 1, or use **Motion effects (%)** in the studio. Encore uses 0.62. This controls wind, dial clicks, paper contacts, passing trains and woodland recordings together. Faster camera moves build low wind pressure. Turns shift the wind across the stereo field. Enable audio and drag during playback to hear the response. Set `motionVolume` to zero to mute motion effects. A finished master in `mix` excludes this field.

Use `music` for one continuous track and `selectionSound` for the short click as each shot locks into place. A shot can have both a `sound` effect and a `voice` recording. All four fields take registered sound IDs. The studio editor has the same controls. Use `"sound": ""` to silence a map’s default effect. The mix softens music and effects under each voice recording and restores them after it ends. Leave time for the recording to finish, including the 0.45-second lead-in. A finished master in `mix` replaces scene effects and excludes separate music, selection and narration tracks.

Music starts at zero. A shot’s `sound` starts with the shot, the optional `selectionSound` follows 0.12 seconds later, and speech starts 0.45 seconds into the shot. Train and forest ambience can overlap a cut. Leave time for the recording to finish. Clips can overlap. The movie ends at the last beat.

For a new ElevenLabs recording, set `ELEVENLABS_API_KEY` in the local environment. This command previews the request and its character count without sending text.

```sh
python3 tools/narrate.py north-01 --text 'Meet at the station.' --voice onwK4e9ZLuTAKqWW03F9 --style 0.15 --stability 0.55 --rights 'Private demo'
```

To direct a voice with [Eleven v4](https://elevenlabs.io/docs/overview/capabilities/text-to-speech/best-practices), add `--model eleven_v4` and omit `--style` and `--stability`. Put delivery cues just before the relevant words, for example `--text '[focused, clipped] Nine minutes to change.'`. Keep tags out of the caption.

After approval to spend credits, repeat with `--generate`. Only the specified line and voice settings go to [ElevenLabs](https://elevenlabs.io/docs/api-reference/text-to-speech/convert). The tool registers an MP3. Set `"voice": "north-01"` on the shot and rebuild. Keep the key outside the project. If a request fails, check provider usage before retrying.

## Maps

Run `python3 dispatch.py studio` before using the map tools. Inside Dispatch.html choose Map scene and select a saved area or New area. Enter coordinates and zoom 6–16 and choose Load map. Click the preview to recenter. Insert it directly, or Save map asset to preserve a reusable capture. An agent can capture the same data through the browser engine from the command line.

```sh
.venv/bin/python tools/capture.py berdorf.json --lon 6.3494 --lat 49.8214 --zoom 14
python3 dispatch.py add maps berdorf-v1 berdorf.json --source "OpenFreeMap and Mapterhorn" --rights "Retain data and layer attribution"
```

Use `{"type":"city","map":"berdorf-v1","title":"Berdorf","beats":10,"relief":1}` as a scene. Loading new tiles sends the selected tile coordinates to public providers. Online access, CORS and provider availability are required. If a browser blocks file-origin requests, serve this folder locally with `python3 -m http.server 8110 --bind 127.0.0.1` and open http://127.0.0.1:8110/Dispatch.html. If elevation is unavailable, choose flat explicitly or use a saved area.

To put a station, model or trail on the map, select **Map under scene** in the editor or set the map ID in JSON. Use a square capture from the current importer. It records `city.center` in longitude and latitude. Without an explicit `point`, a model sits at that center. Use `yaw` to align the model with the street or track. Reuse one map when the framing allows. A route overview may need a wider capture than a valley close-up.

```json
[
  {"type":"city","title":"Berdorf","map":"berdorf-v1","beats":5},
  {"type":"trail","title":"Illustrative walk","map":"berdorf-v1","relief":2,"beats":12,
   "endpoints":["Start","Finish"],
   "route":[[6.348,49.821],[6.3494,49.8214],[6.35,49.822]]}
]
```

Capture an area with space around all route points for camera movement. Check the first, middle and last views, including portrait framing. A route outside the area fails validation. Use a lower zoom number to capture more ground. Terrain height comes from a 257 × 257 grid. The profile uses recorded elevations when supplied. Vertical scale runs from 0 to 6. Use 1 for natural scale. The surface and the trail use the same height samples.

Up to 2,000 nearby building outlines use available height data or a six-meter fallback. The station and other models are illustrations. Use these maps for storytelling. Check current travel and navigation information separately. Older city snapshots without a geographic center still work as standalone city shots.

## Trip time and pacing

Set `sampleItinerary` to true for illustrative schedules. Use the date and local UTC offset at each stop in `localTime`, for example `2026-10-22T08:56:00+02:00`. Without it the overlay shows playback time. A globe uses the shot time for the Sun and for estimated satellite positions. Without a date it uses the saved observation time. Tracks disappear more than three days from their orbital elements. See [Sources](SOURCES.md) for the observation date.

For a walk, give `endpoints` in route order and optionally add `arriveAt`. The time estimate advances uniformly through the recorded samples. If the UTC offset changes, the display switches offsets on arrival. Check actual travel and walking times before using it.

At 72 BPM, a 12-beat trail holds the starting position for 1.25 seconds, traces the route for 3.75 seconds and leaves the completed route on screen for five seconds. The line slows as it reaches the destination. The marker and trip clock stop there while the camera continues a slow orbit. Shorter shots reserve half their time for the overview. Longer shots add time to the overview. Check both endpoints in the target format before exporting.

## Add an itinerary

Add an optional `itinerary` array to the project in `briefing.json`. Write the steps in travel order. A film can open on the destination and show several alternatives. The itinerary follows one route. Keep other choices in `alternative` so they never appear as required steps.

```json
{
  "sampleItinerary": true,
  "itinerary": [
    {
      "localTime": "2030-05-01T10:00:00+02:00",
      "until": "2030-05-01T10:30:00+02:00",
      "tripType": "BusTrip",
      "title": "Bus to the museum",
      "description": "Meet at the station. Get off at the museum.",
      "alternative": "Walk along the river if the weather is fine."
    }
  ]
}
```

Every step needs a `title`, a `description` and a `localTime` with a numeric UTC offset. Add `until` to highlight the step from its start up to that time. A step without an end is a checkpoint. Times must increase and steps cannot overlap. Add an HTTPS `url` for current departures or trail information. Mark example projects with `sampleItinerary: true` to turn off clock highlights and export only the example guide and player.

For a journey with a known departure and arrival, add `tripType` and use the arrival time for `until`. The build writes these legs to `trip.jsonld` as [Schema.org Trip](https://schema.org/Trip) entries under `subTrip`. Use `TrainTrip` for rail, `BusTrip` for buses and `Trip` for other travel. Transfers, checkpoints and alternative routes stay in the guide. Dispatch reads its own project JSON. The JSON-LD file is for export.

The studio preserves the itinerary when you edit the film. Editing or appending scenes leaves the trip schedule unchanged. Update both when the plan changes. Check the saved guide against the trip notes before departure.
