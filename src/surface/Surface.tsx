import { useEffect, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowUpRight,
  Orbit,
  ScanLine,
  Pickaxe,
  Building2,
  ChevronRight,
  Focus,
  Minus,
  Plus,
  LocateFixed,
  Map,
  Mountain,
  RadioTower,
  X,
  ChevronDown,
  ChevronUp,
  Trash2,
  Check,
  Volume2,
  VolumeX,
  Plane,
  Truck,
  Activity,
} from 'lucide-react';
import { clamp, coords, pad, sites } from '../model';
import {
  assess,
  capacity,
  deposits,
  distance,
  readSurvey,
  relay,
  slope,
  storageKey,
  suggest,
  type Location,
  type Survey,
} from './terrain';
import { createEngine } from './engine';
import './surface.css';
import RescueHUD from './RescueHUD';
import { breach } from './rescue';
import { useSector } from './useSector';
import { contact, deploy, recall, attract, replan, left } from './operations';
import { Harvest, Signals, Instruments } from './Console';

type Props = { id: number; exit: () => void; sound: boolean; toggle: () => void };
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (n: number) => {
  const f = clamp(n, 0, 1);
  return f * f * (3 - 2 * f);
};
const meters = (p: Location) => Math.round(Math.hypot(p.x, p.z)) + ' m';

export default function Surface({ id, exit, sound, toggle }: Props) {
  const site = sites[id];
  const canvas = useRef<HTMLCanvasElement>(null),
    labels = useRef<HTMLDivElement>(null);
  const engine = useRef<ReturnType<typeof createEngine> | null>(null);
  const [panel, setPanel] = useState<'Survey' | 'Harvest' | 'Signals'>('Survey');
  const [field, setField] = useState(0);
  const [depot, setDepot] = useState<string | null>(null);
  const deck = useRef<HTMLElement>(null);
  const [flat, setFlat] = useState(false);
  const [progress, setProgress] = useState(() => (reduced() ? 1 : 0));
  const [survey, save] = useState<Survey>(() => readSurvey(id));
  const [unsaved, warn] = useState(false);
  const [sweep, scan] = useState(-1);
  const [ore, select] = useState(-1);
  const [candidate, place] = useState<Location>();
  const [name, rename] = useState('');
  const [base, inspect] = useState(-1);
  const [remove, confirmRemove] = useState(false);
  const [collapsed, collapse] = useState(false);
  const [top, map] = useState(false);
  const [tip, setTip] = useState('');
  const flightFrame = useRef(0),
    scanFrame = useRef(0);
  const drag = useRef(new globalThis.Map<number, [number, number]>());
  const moved = useRef(0);
  const nodes = deposits(id);
  const { colonies, scanned } = survey;
  const invalid = candidate ? assess(id, candidate, colonies) : '';
  const nearest = candidate
    ? nodes.reduce((a, b) => (distance(a, candidate) < distance(b, candidate) ? a : b))
    : null;
  const landed = progress >= 1;
  const flight = ease((progress - 0.31) / 0.69);
  const saveSurvey = (data: Survey) => {
    save(data);
    try {
      localStorage.setItem(storageKey(id), JSON.stringify(data));
      warn(false);
    } catch {
      warn(true);
    }
  };
  useEffect(() => {
    const el = canvas.current!;
    const world = createEngine(el, id, labels.current!);
    engine.current = world;
    setFlat(world.flat);
    function wheel(e: WheelEvent) {
      e.preventDefault();
      world.zoom(Math.exp(clamp(e.deltaY, -120, 120) * 0.002));
    }
    el.addEventListener('wheel', wheel, { passive: false });
    const start = performance.now();
    function fly(now: number) {
      const t = clamp((now - start) / 5000, 0, 1);
      setProgress(t);
      if (t < 1) flightFrame.current = requestAnimationFrame(fly);
    }
    if (!reduced()) flightFrame.current = requestAnimationFrame(fly);
    else setProgress(1);
    return () => {
      cancelAnimationFrame(flightFrame.current);
      cancelAnimationFrame(scanFrame.current);
      el.removeEventListener('wheel', wheel);
      world.destroy();
      engine.current = null;
      document.documentElement.style.removeProperty('--approach');
    };
  }, [id]);
  useEffect(() => {
    document.documentElement.style.setProperty(
      '--approach',
      String(1 + ease((progress - 0.13) / 0.29) * 8),
    );
  }, [progress]);
  useEffect(() => {
    engine.current?.update({
      flight,
      sweep,
      scanned,
      selected: ore,
      colonies,
      candidate,
      valid: !invalid,
    });
  }, [flight, sweep, scanned, ore, colonies, candidate, invalid, base, top]);
  const controls = useSector(id, survey, landed, engine);
  const { sector, act, pause } = controls;
  const rescue = !!(sector.incident || sector.report);
  const [wide, setWide] = useState(false);
  const previousRescue = useRef(false);
  useEffect(() => {
    if (rescue) {
      setWide(false);
      map(false);
      collapse(false);
      previousRescue.current = true;
    } else if (previousRescue.current) {
      previousRescue.current = false;
      if (candidate) {
        engine.current?.map();
        map(true);
      } else engine.current?.reset();
    }
  }, [rescue, candidate]);
  const underway = base >= 0 && sector.fields.some((f) => f.run?.home === colonies[base]?.name);
  function switchPanel(next: typeof panel) {
    if (next === 'Harvest' && ore >= 0) setField(ore);
    setPanel(next);
    inspect(-1);
    select(-1);
    confirmRemove(false);
    collapse(false);
    deck.current?.scrollTo(0, 0);
  }
  function watch(i: number) {
    switchPanel('Harvest');
    setField(i);
    map(false);
    if (sector.fields[i].run) engine.current?.track(i);
    else engine.current?.focus(nodes[i]);
  }
  function manageDepot() {
    const home = colonies[base];
    const choices = sector.fields
      .map((f, i) => ({ f, i }))
      .sort((a, b) => distance(home, a.f.ore) - distance(home, b.f.ore));
    const active = choices.find(({ f }) => f.run?.home === home.name);
    const choice = active ?? choices.find(({ f }) => !f.run && left(f) > 0);
    setDepot(home.name);
    switchPanel('Harvest');
    if (choice) setField(choice.i);
  }
  function launch() {
    act((s) => deploy(s, field, depot, survey));
    pause(false);
    map(false);
    engine.current?.track(field);
  }
  function watchSignal() {
    switchPanel('Signals');
    map(false);
    engine.current?.track('contact');
  }
  function network() {
    map(true);
    engine.current?.map();
  }
  function leave() {
    controls.persist();
    exit();
  }
  function skip() {
    cancelAnimationFrame(flightFrame.current);
    setProgress(1);
  }
  function runScan() {
    if (sweep >= 0) return;
    inspect(-1);
    select(-1);
    collapse(false);
    setTip('');
    const start = performance.now();
    function step(now: number) {
      const t = reduced() ? 1 : clamp((now - start) / 2800, 0, 1);
      scan(t < 1 ? t * 1040 : -1);
      if (t < 1) scanFrame.current = requestAnimationFrame(step);
      else saveSurvey({ ...survey, scanned: true });
    }
    step(start);
  }
  function recenter() {
    engine.current?.reset();
    map(false);
  }
  function showOre(i: number) {
    if (panel === 'Harvest') {
      watch(i);
      return;
    }
    setPanel('Survey');
    setField(i);
    select(i);
    inspect(-1);
    collapse(false);
    confirmRemove(false);
    map(false);
    engine.current?.focus(nodes[i]);
  }
  function showColony(i: number) {
    setPanel('Survey');
    select(-1);
    inspect(i);
    collapse(false);
    confirmRemove(false);
    map(false);
    engine.current?.focus(colonies[i]);
  }
  function startPlacement() {
    if (colonies.length >= capacity) return;
    const point = suggest(id, colonies, nodes[Math.max(0, ore)]) ?? { x: 0, z: 0 };
    place(point);
    inspect(-1);
    confirmRemove(false);
    setTip('');
    let i = 1;
    while (colonies.some((c) => c.name.toLowerCase() === 'haven ' + pad(i))) i++;
    rename('Haven ' + pad(i));
    collapse(false);
    map(true);
    engine.current?.map();
  }
  function build() {
    if (!candidate || invalid || duplicate || tip || !name.trim() || colonies.length >= capacity)
      return;
    const settled = { ...candidate, name: name.trim() };
    const updated = [...colonies, settled];
    saveSurvey({ scanned: true, colonies: updated });
    setDepot(settled.name);
    act((s) => replan(s, updated));
    place(undefined);
    inspect(colonies.length);
    select(-1);
    map(false);
    engine.current?.focus(settled);
  }
  function cancelPlacement() {
    place(undefined);
    setTip('');
    if (ore >= 0) showOre(ore);
    else recenter();
  }
  function back() {
    if (rescue) {
      if (controls.drill || sector.report) controls.closeRescue();
      else leave();
      return;
    }
    if (!landed) skip();
    else if (candidate) cancelPlacement();
    else if (base >= 0 || ore >= 0) {
      inspect(-1);
      select(-1);
      recenter();
    } else if (panel !== 'Survey') {
      switchPanel('Survey');
      recenter();
    } else leave();
  }
  function move(e: PointerEvent<HTMLCanvasElement>) {
    const before = drag.current.get(e.pointerId);
    if (!before) return;
    const dx = e.clientX - before[0],
      dy = e.clientY - before[1];
    moved.current += Math.abs(dx) + Math.abs(dy);
    if (drag.current.size === 2) {
      const other = Array.from(drag.current.values()).find((p) => p !== before)!;
      const prev = Math.hypot(other[0] - before[0], other[1] - before[1]);
      const curr = Math.hypot(other[0] - e.clientX, other[1] - e.clientY);
      if (prev > 5 && curr > 5) engine.current?.zoom(prev / curr);
    } else if (moved.current > 4) {
      engine.current?.rotate(dx, dy);
      map(false);
    }
    drag.current.set(e.pointerId, [e.clientX, e.clientY]);
  }
  const duplicate = colonies.some((c) => c.name.toLowerCase() === name.trim().toLowerCase());
  return (
    <div
      className={'expedition ' + (landed ? 'landed' : 'descending')}
      role="dialog"
      aria-label="Surface expedition"
      aria-modal="true"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          back();
        }
      }}
    >
      <div className="surfaceStage" style={{ opacity: ease((progress - 0.28) / 0.13) }}>
        <canvas
          aria-label={
            candidate
              ? 'Settlement site. Use arrow keys to move in ten meter steps.'
              : flat
                ? 'Topographic map. Drag to pan, scroll to zoom.'
                : 'Surface terrain. Drag to rotate, scroll to zoom. Arrow keys change the view.'
          }
          tabIndex={landed && !rescue ? 0 : -1}
          className={candidate ? 'building' : ''}
          ref={canvas}
          onKeyDown={(e) => {
            const keys: Record<string, [number, number]> = {
              ArrowRight: [30, 0],
              ArrowLeft: [-30, 0],
              ArrowUp: [0, 30],
              ArrowDown: [0, -30],
            };
            if (e.key === 'Home') recenter();
            else if (e.key === '+' || e.key === '=') engine.current?.zoom(0.8);
            else if (e.key === '-') engine.current?.zoom(1.25);
            else if (keys[e.key]) {
              const [x, z] = keys[e.key];
              if (candidate) {
                place({ x: candidate.x + x / 3, z: candidate.z - z / 3 });
                setTip('');
              } else {
                engine.current?.rotate(x, z);
                map(false);
              }
            } else return;
            e.preventDefault();
          }}
          onPointerDown={(e) => {
            if (!landed || e.button !== 0) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            moved.current = drag.current.size ? 100 : 0;
            drag.current.set(e.pointerId, [e.clientX, e.clientY]);
          }}
          onPointerMove={move}
          onLostPointerCapture={(e) => drag.current.delete(e.pointerId)}
          onPointerUp={(e) => {
            if (!candidate || moved.current > 5 || !drag.current.has(e.pointerId)) return;
            const rect = e.currentTarget.getBoundingClientRect();
            const point = engine.current?.pick(e.clientX - rect.left, e.clientY - rect.top);
            if (point) {
              place(point);
              setTip('');
              collapse(false);
            } else setTip('Select a point on the terrain.');
          }}
        />
        <div
          className="surfacePins"
          inert={rescue}
          ref={labels}
          style={{ opacity: landed && !rescue ? 1 : 0 }}
        >
          <span data-x={relay.x} data-z={relay.z} className="relayPin">
            <RadioTower />
            Survey relay
          </span>
          {scanned &&
            sweep < 0 &&
            !candidate &&
            nodes.map((d, i) => (
              <button
                key={'ore' + i}
                data-deposit={i}
                data-x={d.x}
                data-z={d.z}
                aria-label={'Inspect deposit ' + pad(i + 1)}
                className="orePin"
                style={{ color: d.color }}
                onClick={() => showOre(i)}
              >
                {pad(i + 1)}
              </button>
            ))}
          {colonies.map((c, i) => (
            <button
              key={'base' + i}
              disabled={!!candidate || sweep >= 0}
              className="basePin"
              data-x={c.x}
              data-z={c.z}
              onClick={() => showColony(i)}
            >
              <Building2 />
              {c.name}
            </button>
          ))}
          {!candidate &&
            sweep < 0 &&
            sector.fields.map(
              ({ run }, i) =>
                run && (
                  <button
                    key={'unit' + i}
                    data-target={i}
                    className="unitPin"
                    onClick={() => watch(i)}
                    aria-label={'Follow harvester ' + pad(i + 1)}
                  >
                    <Truck />
                    H–{pad(i + 1)}
                  </button>
                ),
            )}
          {!candidate && sweep < 0 && contact(sector).amplitude > 0 && (
            <button className="quakePin" data-target="contact" onClick={watchSignal}>
              <Activity />
              Seismic
            </button>
          )}
          {candidate && (
            <span className="plotPin" data-x={candidate.x} data-z={candidate.z}>
              <LocateFixed />
              {invalid ? 'Blocked' : 'Build site'}
            </span>
          )}
        </div>
      </div>
      {!landed ? (
        <>
          <div
            className="burn"
            style={{ opacity: Math.exp(-(((progress - 0.344) / 0.094) ** 2)) }}
          />
          <div className="transit">
            <div>
              <small>Orbital descent · {pad(id + 1)}</small>
              <h2>{site.name}</h2>
              <div className="progress">
                <div style={{ width: progress * 100 + '%' }} />
              </div>
              <small>
                {progress < 0.27
                  ? 'Approach'
                  : progress < 0.64
                    ? 'Atmospheric entry'
                    : 'Surface acquisition'}{' '}
                · {Math.round(100 * progress)}%
              </small>
            </div>
            <button autoFocus onClick={skip}>
              Skip descent <ChevronRight />
            </button>
          </div>
        </>
      ) : rescue ? (
        <RescueHUD
          controls={controls}
          wide={wide}
          toggle={() => {
            engine.current?.rescueAngle(!wide);
            setWide(!wide);
          }}
          close={controls.closeRescue}
          leave={leave}
        />
      ) : (
        <>
          <div className="flightbar">
            <button onClick={leave} autoFocus>
              <Orbit />
              Return to orbit
            </button>
            <Instruments
              controls={controls}
              disabled={!!candidate || sweep >= 0}
              open={() => switchPanel('Signals')}
            />
            <button aria-label="Wind ambience" aria-pressed={sound} onClick={toggle}>
              {sound ? <Volume2 /> : <VolumeX />}
            </button>
          </div>
          <div className="landTitle">
            <small>
              {site.type} · {site.altitude} m
            </small>
            <h1>{site.name}</h1>
            <span className="coord">{coords(site)}</span>
          </div>
          <div className="landControls">
            {!flat && (
              <button
                onClick={() => {
                  if (top) recenter();
                  else {
                    map(true);
                    engine.current?.map();
                  }
                }}
              >
                {top ? <Mountain /> : <Map />}
                {top ? 'Perspective' : 'Overhead'}
              </button>
            )}
            <button aria-label="Zoom out" onClick={() => engine.current?.zoom(1.25)}>
              <Minus />
            </button>
            <button aria-label="Zoom in" onClick={() => engine.current?.zoom(0.8)}>
              <Plus />
            </button>
            <button aria-label="Reset surface camera" onClick={recenter}>
              <Focus />
            </button>
          </div>
          <aside ref={deck} className={'surveyDeck ' + (collapsed ? 'closed' : '')}>
            <button
              className="deckTitle"
              aria-expanded={!collapsed}
              onClick={() => collapse(!collapsed)}
            >
              <span>
                <ScanLine />
                {candidate ? 'Settlement plan' : 'Surface operations'}
              </span>
              {collapsed ? <ChevronUp /> : <ChevronDown />}
            </button>
            {!collapsed && (
              <div className="deckBody">
                {!candidate && sweep < 0 && (
                  <div role="group" className="modes" aria-label="Operations panel">
                    {(['Survey', 'Harvest', 'Signals'] as const).map((tab) => (
                      <button
                        key={tab}
                        aria-pressed={panel === tab}
                        onClick={() => {
                          switchPanel(tab);
                          if (tab === 'Survey') recenter();
                        }}
                      >
                        {tab === 'Survey' ? (
                          <ScanLine />
                        ) : tab === 'Harvest' ? (
                          <Truck />
                        ) : (
                          <Activity />
                        )}
                        {tab}
                      </button>
                    ))}
                  </div>
                )}
                {candidate ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      build();
                    }}
                  >
                    <p>
                      Tap terrain to move the footprint or use arrow keys on the map. Build on
                      slopes up to 16°.
                    </p>
                    <label>
                      Settlement name
                      <input
                        value={name}
                        maxLength={28}
                        onChange={(e) => rename(e.target.value)}
                        required
                      />
                    </label>
                    <dl>
                      <div>
                        <dt>Slope</dt>
                        <dd>{slope(id, candidate).toFixed(1)}°</dd>
                      </div>
                      {nearest && (
                        <div>
                          <dt>Nearest {nearest.mineral}</dt>
                          <dd>{Math.round(distance(candidate, nearest))} m</dd>
                        </div>
                      )}
                    </dl>
                    <p role="status" className={invalid || duplicate || tip ? 'blocked' : 'valid'}>
                      {tip || invalid || (duplicate ? 'Name already used here' : 'Site suitable')}
                    </p>
                    <button
                      className="cta"
                      disabled={!!invalid || duplicate || !name.trim() || !!tip}
                    >
                      Establish settlement <Check />
                    </button>
                    <button className="plain" type="button" onClick={cancelPlacement}>
                      Cancel
                    </button>
                  </form>
                ) : panel === 'Signals' && sweep < 0 ? (
                  <Signals
                    s={sector}
                    trigger={() => {
                      act((s) => ({ ...s, weather: 2 }));
                      pause(false);
                      recenter();
                    }}
                    clear={() => act((s) => ({ ...s, weather: -82 }))}
                    drill={controls.exercise}
                    track={watchSignal}
                    lure={() => {
                      act((s) => ({ ...attract(s), crossing: 2 }));
                      pause(false);
                      watchSignal();
                    }}
                  />
                ) : panel === 'Harvest' && scanned && sweep < 0 ? (
                  <Harvest
                    s={sector}
                    index={field}
                    home={depot}
                    colonies={colonies}
                    setHome={setDepot}
                    choose={watch}
                    launch={launch}
                    lure={() => {
                      act((s) => breach(s, field));
                      pause(false);
                    }}
                    stop={() => act((s) => recall(s, field))}
                    track={() => watch(field)}
                    overview={network}
                  />
                ) : base >= 0 ? (
                  <section>
                    <div className="minor">
                      <small>Settlement</small>
                      <button
                        aria-label="Close settlement"
                        onClick={() => {
                          inspect(-1);
                          recenter();
                        }}
                      >
                        <X />
                      </button>
                    </div>
                    <h2>{colonies[base].name}</h2>
                    <p>
                      {meters(colonies[base])} from sector center ·{' '}
                      {slope(id, colonies[base]).toFixed(1)}° slope
                    </p>
                    <button className="cta" onClick={manageDepot}>
                      Manage supply routes <Truck />
                    </button>
                    <button
                      className="outline"
                      onClick={() => {
                        inspect(-1);
                        recenter();
                      }}
                    >
                      Survey overview <Map />
                    </button>
                    {underway && (
                      <p>Recall the crew and wait for unloading before removing this depot.</p>
                    )}
                    <button
                      className="plain"
                      disabled={underway}
                      onClick={() => {
                        if (!remove) {
                          confirmRemove(true);
                          return;
                        }
                        const remaining = colonies.filter((_, i) => i !== base);
                        if (depot === colonies[base].name) setDepot(null);
                        act((s) => replan(s, remaining));
                        saveSurvey({ ...survey, colonies: remaining });
                        inspect(-1);
                        confirmRemove(false);
                        recenter();
                      }}
                    >
                      <Trash2 />
                      {remove ? 'Confirm removal' : 'Remove settlement'}
                    </button>
                  </section>
                ) : (
                  <>
                    {sweep >= 0 ? (
                      <div role="status">
                        <p>Scanning mineral signatures… {Math.round(sweep / 10.4)}%</p>
                        <div className="progress">
                          <div style={{ width: sweep / 10.4 + '%' }} />
                        </div>
                      </div>
                    ) : !scanned ? (
                      <>
                        <p>
                          Scan the terrain to deploy harvesters, establish supply routes or place a
                          settlement.
                        </p>
                        <button className="cta" onClick={runScan}>
                          <ScanLine />
                          Scan minerals
                          <ArrowUpRight />
                        </button>
                      </>
                    ) : (
                      <>
                        <div className="minor">
                          <small>{nodes.length} deposits · grade</small>
                          <button onClick={runScan}>Rescan</button>
                        </div>
                        {nodes.map((d, i) => (
                          <button
                            key={i}
                            className="oreRow"
                            aria-pressed={ore === i}
                            onClick={() => {
                              if (ore === i) {
                                select(-1);
                                recenter();
                              } else showOre(i);
                            }}
                          >
                            <span style={{ color: d.color }}>{pad(i + 1)}</span>
                            {d.mineral}
                            <b>{d.grade}%</b>
                            <ChevronRight />
                          </button>
                        ))}
                        {ore >= 0 && (
                          <p className="oreInfo">
                            <Pickaxe />
                            Depth {nodes[ore].depth} m · Radius {nodes[ore].radius} m
                          </p>
                        )}
                        <button className="outline" onClick={() => switchPanel('Harvest')}>
                          Harvester control <Truck />
                        </button>
                        <button
                          className="cta"
                          disabled={colonies.length >= capacity}
                          onClick={startPlacement}
                        >
                          Place settlement
                          <Building2 />
                        </button>
                      </>
                    )}
                    {sweep < 0 && (
                      <button className="rescueDrill" onClick={controls.exercise}>
                        <Plane />
                        Rescue drill
                      </button>
                    )}
                    <div className="minor colonies">
                      <small>Settlements</small>
                      <small>
                        {pad(colonies.length)} / {capacity}
                      </small>
                    </div>
                    {colonies.map((c, i) => (
                      <button
                        className="baseRow"
                        disabled={sweep >= 0}
                        key={i}
                        onClick={() => showColony(i)}
                      >
                        <Building2 />
                        {c.name}
                        <ChevronRight />
                      </button>
                    ))}
                  </>
                )}
                {(unsaved || controls.failed) && (
                  <p role="alert">
                    Storage unavailable. Changes will last only until you leave the surface.
                  </p>
                )}
              </div>
            )}
          </aside>
        </>
      )}
    </div>
  );
}
