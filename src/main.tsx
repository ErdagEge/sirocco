import notices from '../NOTICES.txt?raw';
import { useMemo, useEffect, useState, useRef, type CSSProperties, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  Orbit,
  BookOpenText,
  Building2,
  Map,
  Volume2,
  VolumeX,
  Signal,
  CircleHelp,
  Thermometer,
  Wind,
  ScanLine,
  Globe2,
  Sun,
  Moon,
  Mountain,
  Activity,
  ChevronLeft,
  ChevronRight,
  X,
  ArrowUpRight,
  Play,
  Pause,
  RotateCcw,
  Check,
  ArrowDownToLine,
  LocateFixed,
  Gauge,
  Clock3,
  Layers,
  Radio,
  ArrowRight,
  SunDim,
} from 'lucide-react';
import '@fontsource-variable/space-grotesk';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import mark from './assets/mark.svg?inline';
import {
  type Camera,
  sites,
  home,
  initialTime,
  day,
  pad,
  clock,
  coords,
  focus,
  telemetry,
  wrap,
  clamp,
} from './model';
import Globe, { type Layers as LayerOptions } from './Globe';
import { paintSky } from './sky';
import { wind } from './wind';
import './style.css';
import Surface from './surface/Surface';
import { readSector, tons } from './surface/operations';
import { readSurvey, deposits } from './surface/terrain';

type Screen = 'Orbital view' | 'Site atlas' | 'Mission log';
const screens = [
  ['Orbital view', Orbit],
  ['Site atlas', Map],
  ['Mission log', BookOpenText],
] as const;
const modes = [1, 60, 600, 3600];
const defaults = { sites: true, orbits: true, grid: false };

function Sky() {
  const sky = useRef<HTMLCanvasElement>(null);
  useEffect(() => paintSky(sky.current!), []);
  return <canvas className="sky" ref={sky} aria-hidden="true" />;
}

function Portrait({ id }: { id: number }) {
  return (
    <div
      className="portrait"
      style={
        {
          '--row': Math.floor(id / 2) * 50 + '%',
          '--col': (id % 2) * 100 + '%',
          '--offset': id === 0 ? '37%' : '50%',
        } as CSSProperties
      }
      aria-hidden="true"
    />
  );
}

function Data({ title, value, icon }: { title: string; value: string; icon: ReactNode }) {
  return (
    <div className="data">
      <dt>
        {icon}
        {title}
      </dt>
      <dd>{value}</dd>
    </div>
  );
}

function Readings({ id, time }: { id: number; time: number }) {
  const info = telemetry(sites[id], time);
  return (
    <div className="readings">
      <div>
        <small>
          <Thermometer />
          Temperature
        </small>
        <strong>
          {info.temperature} <em>°C</em>
        </strong>
      </div>
      <div>
        <small>
          <Wind />
          Wind speed
        </small>
        <strong>
          {info.wind} <em>km/h</em>
        </strong>
      </div>
    </div>
  );
}

function Overview({
  layers,
  toggle,
}: {
  layers: LayerOptions;
  toggle: (key: keyof LayerOptions) => void;
}) {
  return (
    <aside className="overview">
      <div className="eyebrow system">
        <span />
        Nemer system
      </div>
      <h1>Khepri</h1>
      <p className="subtitle">
        Desert planet <b>/</b> Class IV
      </p>
      <dl className="facts">
        <Data icon={<Globe2 />} title="Radius" value="5,842 km" />
        <Data icon={<Gauge />} title="Gravity" value="0.87 g" />
        <Data icon={<Thermometer />} title="Mean temp." value="48 °C" />
        <Data icon={<Clock3 />} title="Day length" value="24 h" />
      </dl>
      <div className="layers">
        <div className="eyebrow">
          <Layers />
          Map layers
        </div>
        {(
          [
            ['sites', 'Survey sites'],
            ['orbits', 'Orbital path'],
            ['grid', 'Coordinate grid'],
          ] as const
        ).map(([key, name]) => (
          <button
            className="layer"
            key={key}
            role="switch"
            aria-checked={layers[key]}
            onClick={() => toggle(key)}
          >
            {name}
            <span />
          </button>
        ))}
      </div>
    </aside>
  );
}

function Timeline({
  time,
  seek,
  play,
  setPlay,
  speed,
  setSpeed,
}: {
  time: number;
  seek: (t: number) => void;
  play: boolean;
  setPlay: (p: boolean) => void;
  speed: number;
  setSpeed: (s: number) => void;
}) {
  const phase = time % day;
  return (
    <footer>
      <div className="solclock">
        {phase > 21600 && phase < 64800 ? <Sun /> : <Moon />}
        <div>
          <small>Sol {pad(time / day, 3)}</small>
          <time>{clock(phase)}</time>
        </div>
      </div>
      <div className="track">
        <div className="ruler" aria-hidden="true">
          <div className="elapsed" style={{ width: (phase / day) * 100 + '%' }} />
          {Array.from({ length: 97 }, (_, i) => (
            <b className={i % 16 === 0 ? 'large' : i % 4 === 0 ? 'medium' : ''} key={i} />
          ))}
          <span className="needle" style={{ left: (phase / day) * 100 + '%' }} />
        </div>
        <div className="ticks">
          {[0, 4, 8, 12, 16, 20, 24].map((n) => (
            <span key={n}>{pad(n)}:00</span>
          ))}
        </div>
        <input
          aria-label="Planetary time"
          aria-valuetext={clock(phase)}
          type="range"
          min={0}
          max={day - 1}
          value={Math.floor(phase)}
          onChange={(e) => {
            setPlay(false);
            seek(time - phase + Number(e.target.value));
          }}
        />
      </div>
      <div className="transport">
        <button
          className="round"
          title={play ? 'Pause clock' : 'Play clock'}
          aria-label={play ? 'Pause clock' : 'Play clock'}
          onClick={() => setPlay(!play)}
        >
          {play ? <Pause /> : <Play />}
        </button>
        <select
          aria-label="Simulation speed"
          value={speed}
          onChange={(e) => {
            setSpeed(Number(e.target.value));
            setPlay(true);
          }}
        >
          {modes.map((m) => (
            <option key={m} value={m}>
              {m}×
            </option>
          ))}
        </select>
        <button
          title="Reset clock"
          aria-label="Reset clock"
          onClick={() => {
            seek(initialTime);
            setSpeed(1);
            setPlay(true);
          }}
        >
          <RotateCcw />
        </button>
      </div>
    </footer>
  );
}

function App() {
  const [onGround, land] = useState(false);
  const [screen, show] = useState<Screen>('Orbital view');
  const [selected, select] = useState(0);
  const [view, setView] = useState<Camera>(home);
  const [time, seek] = useState(initialTime);
  const [speed, setSpeed] = useState(1);
  const [play, setPlay] = useState(true);
  const [layers, setLayers] = useState(defaults);
  const [spin, setSpin] = useState(false);
  const [expanded, expand] = useState(false);
  const [sound, setSound] = useState(false);
  const [mode, setMode] = useState<'help' | 'site'>('site');
  const [visited, visit] = useState<number[]>([]);
  const soundOff = useRef<(() => void) | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const moving = useRef(0);
  const site = sites[selected],
    info = telemetry(site, time);
  const report = useMemo(() => (onGround ? null : readSurvey(selected)), [onGround, selected]);
  const logistics = useMemo(
    () => (report?.scanned ? readSector(selected, report) : null),
    [selected, report],
  );
  const orbital = screen === 'Orbital view';
  function open(which: 'help' | 'site') {
    setMode(which);
    dialog.current?.showModal();
    if (which === 'site') visit((prev) => [selected, ...prev.filter((id) => id !== selected)]);
  }
  function soundToggle() {
    if (sound) {
      soundOff.current?.();
      soundOff.current = null;
    } else soundOff.current = wind();
    setSound(!sound);
  }
  function move(next: Camera) {
    cancelAnimationFrame(moving.current);
    setSpin(false);
    setView(next);
  }
  function fly(to: Camera) {
    setSpin(false);
    cancelAnimationFrame(moving.current);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setView(to);
      return;
    }
    const start = performance.now();
    function step(now: number) {
      const t = clamp((now - start) / 850, 0, 1),
        f = t * t * (3 - 2 * t);
      setView({
        lat: view.lat + (to.lat - view.lat) * f,
        lon: wrap(view.lon + wrap(to.lon - view.lon) * f),
        zoom: view.zoom + (to.zoom - view.zoom) * f,
      });
      if (t < 1) moving.current = requestAnimationFrame(step);
    }
    moving.current = requestAnimationFrame(step);
  }
  function choose(i: number) {
    const id = (i + sites.length) % sites.length;
    select(id);
    fly(focus(sites[id]));
  }
  function inspect(i: number) {
    select(i);
    setMode('site');
    dialog.current?.showModal();
    visit((prev) => [i, ...prev.filter((id) => id !== i)]);
  }
  function locate() {
    dialog.current?.close();
    show('Orbital view');
    choose(selected);
    setLayers((prev) => ({ ...prev, sites: true }));
    window.scrollTo(0, 0);
  }
  function descend() {
    dialog.current?.close();
    show('Orbital view');
    expand(false);
    window.scrollTo(0, 0);
    fly({ lat: site.lat, lon: site.lon, zoom: 1.12 });
    land(true);
  }
  function ascend() {
    land(false);
    fly(focus(site));
    requestAnimationFrame(() => document.getElementById('descend')?.focus({ preventScroll: true }));
  }
  function toggleSpin() {
    cancelAnimationFrame(moving.current);
    setSpin(!spin);
  }
  useEffect(() => {
    if (!play || onGround) return;
    let last = performance.now();
    const timer = setInterval(
      () => {
        const now = performance.now();
        const dt = (now - last) / 1000;
        last = now;
        if (!document.hidden) seek((t) => t + Math.min(dt, 2) * speed);
      },
      speed === 1 ? 1000 : speed === 60 ? 250 : 50,
    );
    return () => clearInterval(timer);
  }, [play, speed, onGround]);
  useEffect(() => {
    if (!spin || !orbital) return;
    let frame: number,
      prev = performance.now();
    function rotate(now: number) {
      const delta = Math.min(now - prev, 50);
      prev = now;
      setView((old) => ({ ...old, lon: wrap(old.lon + delta * 0.005) }));
      frame = requestAnimationFrame(rotate);
    }
    frame = requestAnimationFrame(rotate);
    return () => cancelAnimationFrame(frame);
  }, [spin, orbital]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !dialog.current?.open) expand(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      soundOff.current?.();
      cancelAnimationFrame(moving.current);
    };
  }, []);
  return (
    <>
      <div
        inert={onGround}
        className={'app ' + (onGround ? 'approach ' : '') + (expanded ? 'expanded' : '')}
      >
        <Sky />
        <header>
          <div className="brand">
            <img src={mark} alt="" />
            Sirocco
          </div>
          <nav aria-label="Main navigation">
            {screens.map(([name, Icon]) => (
              <button
                key={name}
                aria-current={screen === name ? 'page' : undefined}
                onClick={() => {
                  show(name);
                  expand(false);
                  window.scrollTo(0, 0);
                }}
              >
                <Icon />
                {name}
              </button>
            ))}
          </nav>
          <div className="tools">
            <small>
              <Signal />
              Link stable
            </small>
            <button
              title="Wind ambience"
              aria-label="Wind ambience"
              aria-pressed={sound}
              onClick={soundToggle}
            >
              {sound ? <Volume2 /> : <VolumeX />}
            </button>
            <button title="About SIROCCO" aria-label="About SIROCCO" onClick={() => open('help')}>
              <CircleHelp />
            </button>
          </div>
        </header>
        {orbital ? (
          <main className="scene">
            {!expanded && (
              <Overview
                layers={layers}
                toggle={(key) => setLayers({ ...layers, [key]: !layers[key] })}
              />
            )}
            <Globe
              {...{ view, move, selected, choose, layers, time, spin, toggleSpin, expanded }}
              reset={() => fly(home)}
              expand={() => expand(!expanded)}
            />
            {!expanded && (
              <aside className="sitePanel">
                <div className="paneltop">
                  <div className="eyebrow">
                    <LocateFixed />
                    Survey site
                  </div>
                  <div className="paging">
                    <button aria-label="Previous site" onClick={() => choose(selected - 1)}>
                      <ChevronLeft />
                    </button>
                    <small>
                      {pad(selected + 1)}
                      <span> / 06</span>
                    </small>
                    <button aria-label="Next site" onClick={() => choose(selected + 1)}>
                      <ChevronRight />
                    </button>
                  </div>
                </div>
                <div className="photo">
                  <Portrait id={selected} />
                  <div className="marks" />
                </div>
                <h2>{site.name}</h2>
                <div className="coord">{coords(site)}</div>
                <Readings id={selected} time={time} />
                <button className="cta" id="descend" onClick={descend}>
                  Descend to surface <ArrowDownToLine />
                </button>
                <button className="dossierLink" onClick={() => open('site')}>
                  Open dossier
                  <ArrowUpRight />
                </button>
              </aside>
            )}
          </main>
        ) : screen === 'Site atlas' ? (
          <main className="library">
            <div className="eyebrow">
              <Map />
              Khepri / Surface survey
            </div>
            <h1>Site atlas</h1>
            <div className="cards">
              {sites.map((s, i) => (
                <button className="tile" key={i} onClick={() => inspect(i)}>
                  <Portrait id={i} />
                  <div className="tileInfo">
                    <small>
                      Site {pad(i + 1)} · {s.type}
                    </small>
                    <h2>{s.name}</h2>
                    <span className="coord">{coords(s)}</span>
                    <ArrowUpRight />
                  </div>
                </button>
              ))}
            </div>
          </main>
        ) : (
          <main className="library journal">
            <div className="eyebrow">
              <Radio />
              Khepri / Orbital survey
            </div>
            <h1>Mission log</h1>
            <div className="loghead">
              <h2>Survey archive</h2>
              <small>{visited.length} of 6 dossiers read</small>
            </div>
            {[0, 3, 1, 5, 2, 4].map((id, i) => (
              <button key={id} onClick={() => inspect(id)} className="entry">
                <small>Sol {183 - i * 2}</small>
                <i>{visited.includes(id) ? <Check /> : <ScanLine />}</i>
                <span>
                  <strong>{sites[id].name}</strong>
                  <span>{sites[id].note}</span>
                </span>
                <ArrowRight />
              </button>
            ))}
          </main>
        )}
        {orbital && <Timeline {...{ time, seek, play, setPlay, speed, setSpeed }} />}
        <dialog
          ref={dialog}
          aria-label={mode === 'site' ? site.name + ' dossier' : 'About SIROCCO'}
          onClick={(e) => {
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
        >
          <article>
            <button className="close" aria-label="Close" onClick={() => dialog.current?.close()}>
              <X />
            </button>
            {mode === 'site' ? (
              <>
                <Portrait id={selected} />
                <div className="body">
                  <div className="eyebrow">
                    <Mountain />
                    Site {pad(selected + 1)} · {site.type}
                  </div>
                  <h2>{site.name}</h2>
                  <div className="coord">{coords(site)}</div>
                  <p>{site.text}</p>
                  <dl>
                    <Data
                      icon={info.daylit ? <SunDim /> : <Moon />}
                      title="Local time"
                      value={clock(info.local) + ' · ' + (info.daylit ? 'Day' : 'Night')}
                    />
                    <Data icon={<Activity />} title="Elevation" value={site.altitude + ' m'} />
                    <Data icon={<Wind />} title="Wind speed" value={info.wind + ' km/h'} />
                    <Data
                      icon={<Thermometer />}
                      title="Temperature"
                      value={info.temperature + ' °C'}
                    />
                    <Data
                      icon={<ScanLine />}
                      title="Minerals"
                      value={
                        report?.scanned ? deposits(selected).length + ' deposits' : 'Unscanned'
                      }
                    />
                    <Data
                      icon={<Building2 />}
                      title="Settlements"
                      value={String(report?.colonies.length ?? 0)}
                    />
                    {logistics && (
                      <>
                        <Data
                          icon={<Activity />}
                          title="Supply routes"
                          value={String(logistics.fields.filter((f) => f.run).length)}
                        />
                        <Data
                          icon={<Gauge />}
                          title="Stockpile"
                          value={tons(logistics.fields.reduce((sum, f) => sum + f.delivered, 0))}
                        />
                        <Data
                          icon={<Activity />}
                          title="Rigs rescued"
                          value={String(logistics.recovered)}
                        />
                        <Data
                          icon={<Gauge />}
                          title="Rigs lost"
                          value={String(logistics.destroyed)}
                        />
                      </>
                    )}
                  </dl>
                  <button className="cta" onClick={descend}>
                    Descend to surface <ArrowDownToLine />
                  </button>
                  <button className="dossierLink" onClick={locate}>
                    Locate on globe
                    <LocateFixed />
                  </button>
                </div>
              </>
            ) : (
              <div className="body help">
                <div className="eyebrow">
                  <Orbit />
                  Field manual
                </div>
                <h2>SIROCCO</h2>
                <p>
                  Explore Khepri, a fictional desert planet in the Nemer system. All readings and
                  reports are simulated. The landscape illustrations and globe texture are
                  AI-generated.
                </p>
                <h3>Orbital controls</h3>
                <p>
                  Drag the planet or focus it and use the arrow keys. Scroll, pinch or press + and −
                  to zoom. Home resets the camera. Escape leaves focus view.
                </p>
                <h3>Solar clock</h3>
                <p>
                  Drag the timeline to change the time at the prime meridian. One sol lasts 24
                  hours. Local time, daylight and estimated readings follow each site’s longitude.
                  The speed selector advances time up to one hour per second.
                </p>
                <h3>Surface operations</h3>
                <p>
                  Descend for a procedural daylight reconstruction. The orbital clock pauses during
                  field work. Drag to orbit the terrain, switch to overhead or zoom. Scan minerals
                  to unlock construction. Scan results and settlements are stored in this browser
                  for each site.
                </p>
                <h3>Harvest and signals</h3>
                <p>
                  After scanning, open Harvest. Choose a deposit and a depot. Follow a crew or view
                  the route network. Cargo enters the stockpile when the crew unloads. Recall a crew
                  to end its route after delivery.
                </p>
                <p>
                  Use Signals to follow seismic contacts or simulate a storm. Crews stop during peak
                  winds and within 110 m of a burrowing creature. Pause the surface clock or cycle
                  between 1×, 2× and 5×. Operations pause while you are in orbit or the tab is
                  hidden.
                </p>
                <h3>Emergency rescue</h3>
                <p>
                  Use Rescue drill to practice without changing your fleet. A sandworm can attack a
                  loaded harvester during a close seismic pass. Lure sandworm in Harvest triggers a
                  live encounter.
                </p>
                <p>
                  Dispatch Kestrel within 11 seconds. Auto-dispatch launches after 8 seconds unless
                  disabled. A rescue ends the route and banks the cargo. A missed launch costs the
                  rig and its load. The other crews wait until you close the report.
                </p>
                <h3>Survey sites</h3>
                <p>
                  Select a beacon, use the arrows in the survey panel or browse the atlas. The
                  mission log tracks dossiers opened in this session.
                </p>
                <details className="notices">
                  <summary>Third-party notices</summary>
                  <pre>{notices}</pre>
                </details>
              </div>
            )}
          </article>
        </dialog>
      </div>
      {onGround && <Surface id={selected} sound={sound} toggle={soundToggle} exit={ascend} />}
    </>
  );
}
createRoot(document.getElementById('root')!).render(<App />);
