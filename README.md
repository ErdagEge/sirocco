# SIROCCO

Survey Khepri from orbit, land in six desert regions and manage a fleet of harvesters. When a sandworm breaches, dispatch a carryall to lift the rig out of its path.

![SIROCCO orbital dashboard](docs/orbital-view.jpg)

## Explore

- **Orbital view** — Drag the globe or focus it and use the arrow keys. Pinch, scroll or press + and − to zoom. Home resets the camera. Use the camera toolbar for automatic rotation and focus view.
- **Survey sites** — Select one of the beacons or use the next and previous arrows to travel between six sites, including those on the far side. Open a dossier to read the field notes and check local time, elevation, temperature and wind.
- **Solar clock** — Drag the bottom ruler to move the sun. The clock uses prime-meridian time. A sol lasts 24 hours. At 3,600× one hour passes per second. Reset returns to Sol 184.
- **Site atlas and mission log** — Browse all six sites and locate them on the globe. The log tracks dossiers read in this browser session. A reload clears the read state.
- **Sound** — The speaker toggles synthesized wind. Sound is off by default.

## Surface expeditions

![A mineral scan at Aster Ridge](docs/surface.jpg)

1. Choose a survey site and select **Descend to surface**. The flight banks from the orbital globe into a 3D reconstruction of the region. **Skip descent** jumps to the ground. The orbital clock pauses during fieldwork. Each surface uses the same low sun for consistent relief lighting.
2. Drag to turn and tilt the camera. Pinch, scroll or use the zoom controls. Switch to **Overhead** to see the full sector. You can collapse the operations panel to expose the terrain behind it.
3. Select **Scan minerals**. The expanding pulse reveals five deposits. Select a numbered marker or a row to examine grade, depth and radius. The same site always produces the same terrain and reserves.
4. Select **Place settlement** for a suggested plot near the chosen deposit. Tap another location or focus the map and use the arrow keys to move in 10 m steps. The preview checks the 940 m survey boundary, slope, clearance from reserves, the survey relay and other settlements. Name your settlement and confirm to build it.
5. Select a settlement on the map or in the panel to inspect it or confirm its removal. Each region supports up to 12 settlements. **Return to orbit** resumes the orbital view. The dossier lists the scan status and settlement count.

Scan results and named settlements are stored in this browser for each site. Clearing site data removes them. Opening a different copy of the offline file may give you a separate save. Reduced motion skips both the flight and the pulse animation. Devices without WebGL 2 get a pannable topographic map with the same scanning and construction rules.

## Harvest operations

![An Aurelite harvester on the move at Aster Ridge](docs/harvester.jpg)

1. Scan a region, open **Harvest**, choose a deposit and select **Deploy harvester**. The survey relay can receive shipments immediately. To shorten the journey, build a settlement near a reserve and choose it as your supply depot.
2. Use **Follow** to ride with a crew. A crawler travels out, extracts up to 12 tonnes, returns and unloads. The deposit loses material as the hopper fills. Only unloaded cargo enters the regional stockpile. Open **Stockpile by mineral** to review the totals.
3. Deploy one crew per deposit, up to five at once. **View network** shows the active routes. Select a route to follow the crew. **Recall** returns a crew with its current load and closes the route after unloading. Recall every crew assigned to a settlement before removing it.
4. The top bar pauses the simulation or cycles between 1×, 2× and 5× speed. The clock advances only while you are on the surface with the tab visible. Active routes, cargo, remaining reserves and delivered stock resume from browser storage. The orbital dossier shows the last route count and stockpile.

## Storms and seismic contacts

![A sandstorm approaches the Aster Ridge supply network](docs/sandstorm.jpg)

Open **Signals** for wind, the storm countdown and the live seismograph. **Simulate storm** brings the next front in early. At peak winds the crews secure their loads and wait. **Clear storm** ends this weather event and resets the forecast.

A passing dune leviathan leaves a moving ridge and concentric pressure waves. **Track creature** follows the contact and shows depth and distance to the nearest rig, or to the relay when the fleet is idle. During a quiet interval, **Send seismic pulse** draws a creature toward the active field. A crew within 110 m cuts its engines. Once a contact passes without breaching, work resumes automatically.

## Sandworm rescue

![A carryall lifting a harvester clear of a sandworm at Aster Ridge](docs/rescue.jpg)

To practice, choose **Descend to surface** and then **Rescue drill** in Survey or Signals. A drill uses a separate harvester with an 8.4 t load. You can exit or repeat it without changing the live fleet, clock or inventory.

- **Live encounters** can start when an underground contact passes within 135 m of a loaded harvester during its approach. To trigger a live mission yourself, select an active rig in Harvest and choose **Lure sandworm**. New encounters wait for clear weather.
- **Dispatch carryall** launches Kestrel. The launch window lasts 11 seconds. Auto-dispatch is enabled at the start of every encounter and launches at 8 seconds. Turn it off to practice manual timing. The emergency clock runs at 1× even when normal operations are accelerated.
- **Wide view** shows the breach zone from above. **Flight camera** follows the approach, four-point pickup, climb, return and release. Pause the simulation to inspect the scene. The topographic fallback shows the worm, aircraft and rig on a map.
- **Mission results** close the affected route. A successful pickup banks the cargo exactly once. A missed launch loses the rig and its load, which stays deducted from the deposit. You can deploy a replacement. Other crews wait until you close the report. The orbital dossier records recoveries and losses.

The browser saves live rescues with the regional survey. If you return to orbit mid-flight, descending at the same site resumes the emergency. A practice drill is temporary.

## Local development

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

```sh
npm test
npm run build
npm run preview
```

The production site in `dist/` can be served by a static host. To build one file that works offline, run `npm run portable` and open `portable/index.html` in a browser. No API keys, account or external services are required.

## Simulation notes

React, TypeScript, Vite, Three.js and React Three Fiber power the interface. An orthographic sphere uses a custom GLSL material for land color, relief shading, atmospheric scattering and day/night transitions. The orbit is a guide overlay. The same coordinate model drives marker placement and the solar clock. A Canvas 2D renderer provides basic interaction when WebGL 2 is unavailable.

All mission data is invented. Solar direction uses a fixed northern declination of 21 degrees. Temperature and wind follow simple periodic curves. The site illustrations are fixed survey images, independent of the clock. The globe texture and dossier illustrations were generated for this project.

The surface renderer builds a mesh with 7 m spacing at the landing site and coarser cells toward the horizon. Regional profiles mix wind-shaped dunes, escarpments and distant ridges. The same terrain sampler drives relief lighting, building height and the slope test at eight points around each plot. The orbital texture and the local height fields use separate models. Each supply route uses an A* search over a 21 m grid. It favors gentle slopes and accounts for nearby structures. A fixed 30 Hz simulation keeps track of travel, extraction, weather and encounters. Mineral grade determines extraction rate. Depleted deposits remain exhausted in that browser save. The local weather and seismic events follow simulated cycles independent of the orbital clock.

Fonts are Space Grotesk, Cormorant Garamond and IBM Plex Mono via Fontsource. Interface icons are from Lucide. Attribution and license notices for bundled dependencies are in [NOTICES](NOTICES.txt).
