# SIROCCO

An interactive orbital survey of Khepri, a fictional desert world in the Nemer system.

![SIROCCO orbital dashboard](docs/orbital-view.jpg)

## Explore

- **Orbital view** — Drag the globe or focus it and use the arrow keys. Pinch, scroll or press + and − to zoom. Home resets the camera. Use the camera toolbar for automatic rotation and focus view.
- **Survey sites** — Select one of the beacons or use the next and previous arrows to travel between six sites, including those on the far side. Open a dossier to read the field notes and check local time, elevation, temperature and wind.
- **Solar clock** — Drag the bottom ruler to move the sun. The clock uses prime-meridian time. A sol lasts 24 hours. At 3,600× one hour passes per second. Reset returns to Sol 184.
- **Site atlas and mission log** — Browse all six sites and locate them on the globe. The log tracks dossiers read in this browser session. A reload clears the read state.
- **Sound** — The speaker toggles synthesized wind. Sound is off by default.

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

## Phase 1 scope

React, TypeScript, Vite, Three.js and React Three Fiber power the interface. An orthographic sphere uses a custom GLSL material for land color, relief shading, atmospheric scattering and day/night transitions. The orbit is a guide overlay. The same coordinate model drives marker placement and the solar clock. A Canvas 2D renderer provides basic interaction when WebGL 2 is unavailable.

All mission data is invented. Solar direction uses a fixed northern declination of 21 degrees. Temperature and wind follow simple periodic curves. The site illustrations are fixed survey images, independent of the clock. The terrain texture and landscape illustrations were generated for this project. Procedural terrain, resource simulation and dynamic weather are future work.

Fonts are Space Grotesk, Cormorant Garamond and IBM Plex Mono via Fontsource. Interface icons are from Lucide. Attribution and license notices for bundled dependencies are in [NOTICES](NOTICES.txt).
