# Sources and reuse

## What you can use

The [MIT license](../LICENSE) covers original Dispatch code, documentation and the public example projects Encore, Westbound, Night Relay and Signal Room. Media and third-party material have separate terms.

Marcel Samyn grants you permission to use the original Dispatch models, illustrations, music and sound effects supplied in the public kit in finished videos, including videos you publish or sell. This permission does not cover redistribution of the individual media files or private demo recordings. Third-party materials retain their own licenses. For interactive pages that embed media files, check redistribution rights separately.

Run `python3 dispatch.py catalog` to review each asset’s source and usage notes. Review `dist/<id>/credits.txt` after building. The player embeds credits. An MP4 does not carry that text file, so add required attribution to the video or its accompanying description as applicable.

## Software and geography

- The renderer uses [Three.js](https://threejs.org/) r180. See engine/vendor/THREE-LICENSE.txt. The bundle exposes the package namespace as window.THREE.
- Bebas Neue, DM Mono and Barlow Condensed have SIL Open Font Licenses in their respective library/fonts directories.
- Globe land and boundaries come from [Natural Earth](https://www.naturalearthdata.com/), public domain. The atlas is a stylized reduction. For relief, resize the [Natural Earth 1:50m shaded relief raster](https://www.naturalearthdata.com/downloads/50m-raster-data/50m-shaded-relief/) with `magick SR_50M.tif -resize 4096x2048 -strip -quality 91 library/geo/relief.jpg`.
- The eight satellite tracks use [CelesTrak visual elements](https://celestrak.org/NORAD/elements/) saved in Vantage on 22 October 2026 at 12:40 UTC. The saved source URL, fetch time in Unix milliseconds and two-line elements are in `library/geo/orbits.json`. [satellite.js](https://github.com/shashwatak/satellite-js) computes approximate positions with SGP4. For another date, supply matching elements and preserve records used by earlier projects. The star field is decorative.
- The sample terrain uses [Terrain Tiles on AWS Open Data](https://registry.opendata.aws/terrain-tiles/) in Terrarium format. The included sample is a small local extract at zoom 12. See the dataset for underlying sources and attribution.
- The native Three.js map borrows its styling and layer choices from [VANTAGE](https://github.com/marcelsamyn/vantage). Captured maps may contain [OpenFreeMap](https://openfreemap.org/), © [OpenMapTiles](https://openmaptiles.org/), © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), © [Mapterhorn](https://mapterhorn.com/) and other layers. Retain the appropriate attribution and supply any additional credits required for your footage or interactive page. The map exporter embeds a default credit that can be edited in city.credit.
- The dossier images are generated illustrations of the briefing locations. Vehicles and the station are stylized models. Treat them as production art.
- The orbiter is a new procedural model. Rebuild it with library/sources/orbiter.py. The samples combine synthesized sounds and field recordings. The public kit includes no voice recordings.
- Bundled JavaScript notices include Three.js, Mapbox Vector Tile, Point Geometry and pbf. Retain the accompanying licenses. Online map shots include default credits. Verify all applicable usage and credit requirements before distributing.

## Models, illustrations and sound

- The station without the surrounding illustrative blocks comes from the original Quiet geometry. Rebuild with `python3 library/sources/station.py /tmp/station-core.glb`.
- The edited [CC0](https://creativecommons.org/publicdomain/zero/1.0/) recordings come from Freesound. The mechanical clicks use [PotatokingXII’s camera wheel](https://freesound.org/people/PotatokingXII/sounds/352875/). The prints combine [123jorre456’s sliding paper](https://freesound.org/people/123jorre456/sounds/46625/) with three separate [card contacts by HogantheLogan](https://freesound.org/people/HogantheLogan/sounds/466796/).
- The train combines [a carriage by SpinOpel](https://freesound.org/people/SpinOpel/sounds/770044/) with [a passing train by Anya_Media](https://freesound.org/people/Anya_Media/sounds/650709/). The walk uses [a creek by Mjeno](https://freesound.org/people/Mjeno/sounds/405138/) and [woodland ambience by Nox_Sound](https://freesound.org/people/Nox_Sound/sounds/570492/). These recordings illustrate the trip. They were recorded elsewhere.
- Visual studies of Territory Studio’s [Black Ops 6 cinematics](https://territorystudio.com/project/call-of-duty-bo6/) and [Black Ops 7 briefings](https://territorystudio.com/project/call-of-duty-black-ops-7/) informed the staged dossier reveals, contour lighting and brief signal breakup. The project includes no game footage or game assets.
- Undertow is an original 72 BPM composition. Massive X supplies the pulse, low drone and delayed pattern. The bowed layer and drum are synthesized in [undertow.py](../library/sources/undertow.py). To record all five parts, run `python library/sources/undertow.py /tmp/undertow` with an unused output folder, the licensed Massive X VST3, Pedalboard, SciPy, NumPy and FFmpeg. Use the registered recordings for playback and export. The instrument settings and phase can vary between renders.

## Vehicle models and route maps

- The train cabs and passenger coaches, articulated tram, city bus and three aircraft are original illustrations. They share a limited palette. No vehicle assignment is implied. Run `python3 library/sources/ground.py /tmp` and `python3 library/sources/aircraft.py /tmp` to recreate the GLBs. Register revisions under new IDs. Aircraft proportions refer to the [Airbus A320neo](https://www.aircraft.airbus.com/en/aircraft/a320-family/a320neo), [Boeing 737 MAX](https://www.boeing.com/commercial/737max.html) and [747-400 airport planning document](https://www.boeing.com/content/dam/boeing/v2/airports/acaps/747-400_Rev_F.pdf).
- Encore and Westbound are fictional journeys. The demo trail in the public kit is an illustrative line, unsuitable for navigation. Airport coordinates come from [OurAirports](https://ourairports.com/data/), public domain. The world atlas uses Natural Earth.
