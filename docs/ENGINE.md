# Engine notes

dispatch.py discovers asset manifests, verifies digests, resolves dependencies and compiles browser artifacts. styles/ holds palette tokens. briefings/ holds source sequences. library/geo holds base globe and default trail data. Catalog media are loaded by ID. The editor embeds the full catalog. Each audience build includes the referenced catalog files and required base data.

## Where to make changes

| Task | Source |
| --- | --- |
| Change a trip, shot order or tempo | `briefings/<id>/briefing.json` |
| Resolve assets and build offline pages | `dispatch.py` |
| Change playback, editing or controls | `engine/player.js`, `engine/shell.html`, `engine/style.css` |
| Show the offline trip schedule and alternatives | `engine/itinerary.js`, `engine/style.css` |
| Compile shots and sample any time | `engine/timeline.js` |
| Schedule music, speech, selection sounds and effects | `engine/audio.js` |
| Shape stereo wind from camera movement | `engine/wind.js` |
| Capture a region for reuse | `engine/map.js` and `tools/capture.py` |
| Project coordinates, sample terrain and place models on a map | `engine/terrain.js` |
| Place the Sun, grid and satellite tracks | `engine/globe.js` and `library/geo/orbits.json` |
| Stage other shots and move the camera | `engine/scene.js` and `engine/assets.js` |
| Draw labels, sight marks, the route overview and elevation profile | `engine/hud.js` |
| Measure the audio and roll the caption letters | `engine/caption.js` |
| Draw the voice orb, apply lens effects and combine the image with sharp text | `engine/composite.js` |
| Export frames and mix audio | `tools/render.py` |
| Check the offline player and inspect frames | `tools/proof.py` |

The player and exporter both sample absolute seconds. Live playback and export schedule the same Web Audio graph. The exporter renders four-second stereo PCM blocks offline. FFmpeg encodes the resulting track with the frames. Keep animation independent of frame rate. During an overlap, `sample.join` supplies the adjacent frame and the transition phase. The renderer keeps at most two scenes, draws them to separate targets and composites them under a single overlay. It updates transforms and uniforms in place. The flat overlay and camera are specific to screen playback. A future headset view will need its own camera and text placement.

When motion effects are on, `view.prepare(seq)` samples the camera path at up to 30 Hz and stores the wind curves in `seq.wind`. Pass those curves to the player or to `Soundtrack.pcm`. Measure travel, turns and lens changes separately for each scene because world units vary. Blend their contributions during the overlap. Seeded stereo noise follows playback time so seeking and export blocks pick up the same sound. A live drag adds a short directional gust.

The shot compiler saves each dial stop as an absolute time in `shot.stops`. The HUD reads `sample.step` and `sample.snap` from that list. Sound cues use the same list. Keep the camera smooth between stops. The trail cursor, map marker, elevation and local time share the eased route fraction.

For each caption, `Soundtrack.prepareCaptions` decodes its source through the shared audio cache. `Caption.analyze` measures three frequency bands about 60 times a second. The renderer samples them relative to the scheduled clip start. In `voiceOrb`, bass expands the shell, midrange bends the loops and treble adds fine ripples. The shader runs inside the orb bounds after lens effects. Muting playback leaves the animation intact.

Narration takes a direct path to the output. While a line plays, the background drops about 3 dB and two broad filters reduce energy around 145 Hz and 2.55 kHz. These centers suit the demo voice. Check a new narrator against the music and effects by ear. The mix ramps down over 170 ms and returns over 510 ms. Each exported block starts with up to 80 ms of extra audio to restore filter history. The exporter discards that lead before encoding.

## Drive the renderer

In a built page use `await player.ready`, `player.go(seconds)`, `player.play()`, `player.pause()` and `await player.choose(index)`. Listen for the bubbling dispatch:scene event on the document. Its detail contains scene, index, t, u, beat, point and elevation. To drive a custom canvas in the built page use the following.

```js
const seq = Dispatch.compile(DispatchProjects[0])
const view = Dispatch.renderer(canvas)
await view.prepare(seq)
view.draw(Dispatch.sample(seq, 3.5), 0, true)
view.dispose()
```

Set canvas dimensions before constructing the view. Use `view.resize(width, height, seq)` to change the preview aspect and rebuild the camera movement and render targets. Design for 16:10 or 9:16. A scene factory attaches meshes to root and assigns animate, which takes a timeline sample and an orbit angle. Use `sample.t` for absolute seconds, `sample.progress` for the whole shot and `sample.u` for movement. Trail movement pauses at both ends. `sample.localTime` is the optional trip time. Keep network access out of draw. Dispose owned resources on scene changes. For new types update engine/timeline.js, engine/scene.js, defaults in player.js, dispatch.py validation and dependency selection, the schema, a sample and tests.

The browser runtime is bundled locally. It combines three@0.180.0, its GLTFLoader and SkeletonUtils.clone, @mapbox/vector-tile@3.0.0, pbf@5.1.2 and @mapbox/point-geometry@1.1.0. Source for the bundle entry lives in tools/runtime-entry.js. If intentionally upgrading, install pinned dependencies in an isolated copy and run `bun build tools/runtime-entry.js --target=browser --minify --outfile=engine/vendor/runtime.js`. Keep notices in engine/vendor, run proofs and rebuild the studio. Normal authoring needs no JavaScript build tool.

Globe builds also use satellite.js 7.1.0. Bundle the pinned library with `bun build tools/orbit-entry.js --target=browser --minify --outfile=engine/vendor/orbit.js` in an isolated copy. Keep the MIT license. The shader maps longitude from −180° to 180° and latitude from −90° to 90°. The equator and Greenwich intersect on +X. North is +Y and east from Greenwich is −Z. Orbit traces sample Earth-fixed positions every 20 seconds for 32 minutes on each side of the shot time. The markers advance one second per second of playback.
