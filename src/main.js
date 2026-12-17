import { styledPlayer, parkedVehicle, modelLights } from './character/styled.js';
import { depth as styledDepth } from './render/camp.js';
// Wild Waters entry.
//  play (default): walk the fisher around the lake — WASD, Shift to run, mouse to look (click to capture).
//    hold the left button to cast, click on the bite, hold/release to keep the bar on the fish
//    Space jumps · M opens the map (&map opens it on load)
//    Q changes bait · E at the village stall sells and buys
//    &netboat (with ?cam) shows the net fishing boat at its mooring, someone at the wheel (model preview)
//    E boards and leaves the rowing boat (bought at the stall); &boat puts you in it at ?at
//    B chooses a camp spot, E sits at it, Z sleeps, X twice takes it down; &camp builds one in front on load
//    &quality=low|medium|high (graphics preset for this run)
//    opens on the title menu; ?nomenu skips it (so do ?at, ?move and ?look, for screenshots)
//    ?at=x,z (start there)  ?body=f  ?move=x,z (scripted move wish, for screenshots)  ?look=yaw,pitch (initial camera, degrees)
//  ?cam=x,y,z,tx,ty,tz : fixed debug camera.   ?char... : character viewer (see below).   &hour=16.5&pause
//  sky/weather: &weather=clear|cloudy|rain|storm (held)  &aurora=0..1  &meteors=0..1  &moon=phase(rad, PI full)
//    &bolt=dist,azimuthDeg (a frozen lightning bolt, for screenshots)  &splash=x,z (a splash there every 0.7 s)
import * as THREE from 'three';
import { G } from './render/common.js';
import { rng } from './render/lib.js';
import { makePipeline } from './render/pipeline.js';
import { TimeOfDay } from './render/timeOfDay.js';
import WORLD from './data/world.json';
import { loadFisherman, loadMixamoClips } from './character/fisherman.js';
import { loadKeeper, customerYaw } from './character/keeper.js';
import { Input } from './game/input.js';
import { Player, FollowCamera } from './game/player.js';
import PLAYER from './data/player.json';
import WEATHER from './data/weather.json';
import { AIRU } from './render/air.js';
import { SKYU } from './render/sky.js';
import { Weather } from './game/weather.js';
import { GameAudio } from './game/audio/gameAudio.js';
import { Calls, Steps, beds, engineSound, spatial } from './game/audio/soundscape.js';
import AUDIO from './data/audio.json';
import { Fishing } from './game/fishing.js';
import { Feel } from './game/feel.js';
import FISHING from './data/fishing.json';
import { Progress } from './game/progress.js';
import SHOP from './data/shop.json';
import { makeMarket } from './ui/market.js';
import BAITS from './data/baits.json';
import { waveSet, windScale, heightAt as waveHeight } from './game/waves.js';
import WATER from './data/water.json';
import { makeTackle } from './render/tackle.js';
import { makeFishingHud } from './ui/fishingHud.js';
import { fishPortrait } from './render/fishPortrait.js';
import { makeHud } from './ui/hud.js';
import { makeMenu } from './ui/menu.js';
import { loadSettings, saveSettings } from './ui/settings.js';
import { logoSvg } from './ui/logo.js';
import { backgroundFor } from './ui/geo.js';
import { PierIntro } from './character/pierIntro.js';
import { STR } from './ui/strings.js';
import { Wallet, fishValue } from './game/wallet.js';
import ECONOMY from './data/economy.json';
import MENU from './data/menu.json';
import QUALITY from './data/quality.json';
import { AutoQuality } from './game/autoQuality.js';
import { regionAt } from './game/regions.js';
import REGIONS from './data/regions.json';
import { Discovery } from './game/discovery.js';
import { makeMap } from './ui/map.js';
import MAP from './data/map.json';
import { makeCampLoop } from './game/campLoop.js';
import { makeCampHud } from './ui/campHud.js';
import CAMP from './data/camp.json';
import { makeLandmarks } from './render/landmarks.js';
import { marketFloor } from './render/market.js';
import { Vehicle, nearestVehicle } from './game/vehicle.js';
import { makeVehicleView } from './render/vehicles.js';
import VEHICLES from './data/vehicles.json';
import LANDMARKS from './data/landmarks.json';
import { walkable } from './game/pier.js';
import { Solids, plantShapes } from './game/collision.js';
import pkg from '../package.json';
import { Animator } from './character/animator.js';
import ANIMATION from './data/animation.json';
import ITEMS from './data/inventory.json';
import { Hands } from './game/hands.js';
import { makeHotbar } from './ui/hotbar.js';
import { makeItems } from './render/items.js';
import { Boat } from './game/boat.js';
import { makeBoat } from './render/boat.js';
import BOAT from './data/boat.json';
import { deckAt } from './game/pier.js';
import { makeFishingBoat } from './render/fishingBoat.js';
import NETBOAT from './data/netBoat.json';
import { Schools } from './game/schools.js';
import { makeSchools } from './render/schools.js';
import SCHOOLS from './data/schools.json';
import { Hooked } from './game/hooked.js';
import { makeFlora } from './render/flora.js';
import FLORA from './data/flora.json';
import { Fauna } from './game/fauna.js';
import { makeFauna } from './render/fauna.js';
import FAUNA from './data/fauna.json';

const qs = new URLSearchParams(location.search);
// who the player is: ?body= for screenshots, else the choice in Configurações > Personagem
const BODY = qs.get('body') ?? loadSettings(localStorage).character;
const loading = document.getElementById('loading');
const bar = loading.querySelector('.load-bar i'), stepName = loading.querySelector('p');
/** moves the bar and lets the browser paint before the next heavy stretch */
function loadStep(i) {
  stepName.textContent = STR.loadingSteps[i];
  bar.style.width = `${[8, 50, 70, 88][i]}%`;
  return new Promise((r) => setTimeout(r, 30));
}
loading.querySelector('.load-logo').innerHTML = logoSvg();
loading.querySelector('small').textContent = STR.tips[Math.floor(Math.random() * STR.tips.length)];
loading.style.backgroundImage = `url(/ui/${backgroundFor(MENU.backgrounds, Number(qs.get('hour') ?? WORLD.startHour))}.jpg)`;

async function boot() {
  await loadStep(0);
  const canvas = document.createElement('canvas');
  document.body.appendChild(canvas);
  const P = await makePipeline(canvas, WORLD);
  const lightModels = modelLights(P.scene, G);
  let styled = null;
  let auto = null;
  const forced = QUALITY.levels[qs.get('quality')];
  if (forced) P.setQuality(forced);
  const setQuality = (v) => {
    if (forced) return;
    auto = v === 'auto' ? new AutoQuality(QUALITY.auto) : null;
    P.setQuality(QUALITY.levels[auto ? auto.level : v]);
  };
  const tod = new TimeOfDay(Number(qs.get('hour') ?? WORLD.startHour));
  tod.paused = qs.has('pause');
  const weather = new Weather(WEATHER);
  weather.hold = qs.has('pause');
  if (qs.get('weather')) { weather.set(qs.get('weather'), true); weather.hold = true; }
  SKYU.uSunR.value = WEATHER.sky.sunRadius; SKYU.uMoonR.value = WEATHER.sky.moonRadius;
  const frozenBolt = qs.get('bolt')?.split(',').map(Number);
  const audio = new GameAudio(AUDIO, window);
  const calls = new Calls(AUDIO), steps = new Steps(AUDIO);
  // what was true last frame, to hear the changes
  const heard = { upgrades: 0, coins: null, splash: 0, throttle: 0, reel: 0, fishY: -1 };
  /** plays something that happens at a place in the world */
  const playAt = (voice, at, yaw, range = AUDIO.range) => { const s = spatial(at.x - player.pos.x, at.z - player.pos.z, yaw, range); audio.play(voice, s); };
  const splashAt = qs.get('splash')?.split(',').map(Number);
  let splashT = 0;
  const camera = new THREE.PerspectiveCamera(55, 16 / 9, 0.5, 30000);
  const feel = new Feel(FISHING.feel);
  // what the settings ask of the camera: its field of view, and whether a fight may move it
  const view = { fov: 55, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches };
  let shakeOn = true;
  const s = WORLD.spawn;
  const cam = (qs.get('cam') ?? `${s.x},${P.terrain.heightAt(s.x, s.z) + 12},${s.z},0,10,0`).split(',').map(Number);
  camera.position.set(cam[0], cam[1], cam[2]);
  camera.lookAt(cam[3], cam[4], cam[5]);

  await loadStep(1);
  const marks = makeLandmarks(P.terrain, WORLD, LANDMARKS, SHOP.stall);
  P.scene.add(marks.group);

  // ?char[=yaw]&body=f&hide=hat,beard&show=beard&pose=test&face=smile,jawOpen : the fisherman at the spawn, framed by the camera (debug view)
  let fisher = null;
  if (qs.has('char')) {
    fisher = qs.has('keeper') ? await loadKeeper() : await loadFisherman(BODY);
    for (const p of (qs.get('hide') ?? '').split(',').filter(Boolean)) fisher.setPart(p, false);
    for (const p of (qs.get('show') ?? '').split(',').filter(Boolean)) fisher.setPart(p, true);
    // ?only=head,hands : just these pieces; ?float=150 : lifted into the sky, a plain backdrop (judging one piece)
    if (qs.get('only')) fisher.isolate(qs.get('only').split(','));
    const y = P.terrain.heightAt(s.x, s.z) + Number(qs.get('float') ?? 0);
    fisher.root.position.set(s.x, y, s.z);
    fisher.root.rotation.y = Number(qs.get('char') || 0) * Math.PI / 180;
    P.scene.add(fisher.root);
    for (const f of (qs.get('face') ?? '').split(',').filter(Boolean)) { fisher.face[f] = 1; if (f === 'blink') fisher.autoBlink = false; }
    if (!qs.has('cam')) {
      const d = Number(qs.get('dist') ?? 3.2), a = Number(qs.get('orbit') ?? 0) * Math.PI / 180;
      camera.position.set(s.x + Math.sin(a) * d, y + Number(qs.get('camh') ?? 1.15), s.z + Math.cos(a) * d);
      camera.lookAt(s.x, y + Number(qs.get('lookh') ?? 0.95), s.z);
    }
    window.__fisher = fisher;
    // ?gait=speed[,swim] : the fisher walks / runs on the spot at this speed (m/s), for judging the motion
    if (qs.has('gait')) {
      const [speed, swim] = qs.get('gait').split(',').map(Number), anim = new Animator(fisher, ANIMATION);
      const g = y;
      let last = performance.now();
      const step = (now) => {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        anim.update(dt, { speed, walkSpeed: PLAYER.walkSpeed, runSpeed: PLAYER.runSpeed, state: 'idle', camp: qs.get('camp') ?? 'free', yaw: fisher.root.rotation.y, swim: !!swim, ground: () => g, treadmill: true });
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    // ?anim=idle plays public/assets/anim/<body>/idle.fbx, or anim/idle.fbx (see docs/mixamo-guide.md)
    if (qs.get('anim')) {
      const n = qs.get('anim');
      // per-body clip (rigged on that body in Mixamo) if there is one, else the shared one
      const own = `/assets/anim/${fisher.body}/${n}.fbx`;
      const url = (await fetch(own, { method: 'HEAD' })).headers.get('content-type')?.includes('html') ? `/assets/anim/${n}.fbx` : own;
      const clips = await loadMixamoClips(fisher, { [n]: url }, { inPlace: true });
      fisher.play(clips[n], 0);
    }
  }
  const pose = qs.get('pose');

  // the net fishing boat is only a model so far: shown on request, for judging it
  if (qs.has('netboat')) {
    const view = makeFishingBoat(P.scene, NETBOAT), { dock, helm, hull } = NETBOAT;
    view.root.position.set(dock.x, 0, dock.z);
    view.root.rotation.y = dock.yaw * Math.PI / 180;
    const skipper = await loadFisherman(BODY);
    view.root.add(skipper.root);
    skipper.root.position.set(helm.x, hull.deck, helm.z);
    holdPose(skipper, false, false);
  }

  // play mode
  let player = null, follow = null, input = null, move = null, fishing = null, hud = null, menu = null, wallet = null, map = null, discovery = null, camp = null, market = null, progress = null, stallPrompt = null;
  let keeper = null, garage = [], ride = null, ridePrompt = null, rideWorld = null;
  let openBucket = null;
  let boat = null, boatView = null, rower = null, schools = null, schoolsView = null, flora = null, fauna = null, faunaView = null, hooked = null;
  let hands = null, hotbar = null, worldItems = null, handsNow = { action: null, searching: null, event: null };
  let intro = null, redraw = false;
  // a new size (full screen on or off) clears the canvas: behind a menu the frozen frame must be drawn again
  addEventListener('resize', () => { redraw = true; });
  const ui = document.getElementById('ui');
  await loadStep(2);
  if (!qs.has('cam') && !qs.has('char')) {
    fisher = await loadFisherman(BODY);
    P.scene.add(fisher.root);
    if (BODY === 'm' && !qs.has('legacy')) {
      styled = styledPlayer(P.scene, styledDepth);
      window.__styled = styled;
    }
    const at = (qs.get('at')?.split(',').map(Number)) ?? [PLAYER.start.x, PLAYER.start.z];
    player = new Player(walkable(P.terrain, LANDMARKS.pier), PLAYER, at[0], at[1]);
    follow = new FollowCamera(camera, P.terrain, PLAYER.camera);
    follow.yaw = PLAYER.start.yaw * Math.PI / 180;
    wallet = new Wallet(localStorage);
    discovery = new Discovery(localStorage, MAP);
    progress = new Progress(localStorage, SHOP, BAITS, ITEMS);
    fishing = makeFishingLoop(P, fisher, tod, weather, progress, (x, z, r) => schools?.at(x, z, r) ?? null, styled);
    hud = makeHud(ui, P.terrain, { ...MENU.minimap, village: SHOP.stall });
    const look = (qs.get('look') ?? '').split(',').filter(Boolean).map((v) => Number(v) * Math.PI / 180);
    if (look.length) { follow.yaw = look[0]; if (look.length > 1) follow.pitch = look[1]; }
    player.yaw = follow.yaw;
    input = new Input(canvas);
    const solids = new Solids();
    const trunks = [];
    P.veg.each((name, x, y, z) => { if (['pine', 'snowpine', 'broad_a', 'broad_b', 'autumn', 'flower', 'snag', 'log'].includes(name)) trunks.push([x, z]); });
    for (const s of marks.shapes) solids.add(s);
    P.veg.each((name, x, y, z, scale, yaw, alive) => { for (const s of plantShapes(name, x, y, z, scale, yaw)) solids.add(Object.assign(s, { alive })); });
    // parked vehicles are solid like anything else; the one being ridden is not in its own way
    solids.extra = () => [...(camp?.solids() ?? []), ...garage.filter(({ v }) => v !== ride?.v).map(({ v }) => ({ x: v.x, z: v.z, r: v.def.radius, noCam: true }))];
    player.solids = follow.solids = solids;

    await loadStep(3);
    // the rowing boat: where it may float, and the person in it
    boat = new Boat(BOAT, (x, z) => {
      if (P.terrain.heightAt(x, z) > -BOAT.minDepth || deckAt(LANDMARKS.pier, x, z) !== null) return false;
      const [px, pz] = solids.move(x, z, x, z, 0.1);
      return Math.abs(px - x) + Math.abs(pz - z) < 1e-4;
    });
    // whoever minds the counter, standing behind it and facing out
    loadKeeper().then((woman) => {
      const yaw = SHOP.stall.yaw * Math.PI / 180;
      const x = SHOP.stall.x + Math.sin(yaw) * SHOP.keeper + Math.cos(yaw) * SHOP.keeperSide;
      const z = SHOP.stall.z + Math.cos(yaw) * SHOP.keeper - Math.sin(yaw) * SHOP.keeperSide;
      woman.root.position.set(x, marketFloor(P.terrain, SHOP.stall) + SHOP.keeperStep, z);
      woman.root.rotation.y = yaw;
      P.scene.add(woman.root);
      keeper = { root: woman.root, body: woman, animator: new Animator(woman, ANIMATION) };
    });
    rideWorld = { heightAt: (x, z) => P.terrain.heightAt(x, z), move: (x, z, nx, nz, r) => solids.move(x, z, nx, nz, r) };
    garage = VEHICLES.list.map((def) => {
      const v = new Vehicle(def, VEHICLES);
      v.settle(rideWorld.heightAt);
      const view = styled ? parkedVehicle(P.scene, v) : makeVehicleView(P.scene, v, rideWorld.heightAt);
      view.update();
      return { v, view };
    });
    boatView = makeBoat(P.scene, BOAT);
    schools = new Schools(SCHOOLS, FISHING.species, (x, z) => -P.terrain.heightAt(x, z), (x, z) => regionOf(x, z).id);
    schoolsView = makeSchools(P.scene, SCHOOLS.max);
    hooked = new Hooked(FISHING.hooked);
    // grass, flowers, cattails and weeds: nothing grows through the village, the stall, the pier or a camp
    // the animals keep off the same built places
    fauna = new Fauna(FAUNA, {
      heightAt: (x, z) => P.terrain.heightAt(x, z), biome: (x, z) => P.terrain.biome(x, z),
      free: (x, z) => !marks.blocked(x, z, 0.4) && deckAt(LANDMARKS.pier, x, z) === null && !camp.camps.list.some((c) => Math.hypot(x - c.x, z - c.z) < FLORA.camps),
    });
    faunaView = makeFauna(P.scene, FAUNA);
    flora = makeFlora(P.scene, FLORA, {
      heightAt: (x, z) => P.terrain.heightAt(x, z), biome: (x, z) => P.terrain.biome(x, z),
      free: (x, z) => !marks.blocked(x, z, 0.2) && deckAt(LANDMARKS.pier, x, z) === null
        && !SHOP.clear.some((c) => Math.hypot(x - c.x, z - c.z) < c.r) && !camp.camps.list.some((c) => Math.hypot(x - c.x, z - c.z) < FLORA.camps),
    });
    rower = { aboard: false, stand: 0, wake: 0, since: 0, prompt: document.createElement('div') };
    rower.prompt.className = 'stall-prompt'; rower.prompt.hidden = true;
    ui.appendChild(rower.prompt);
    if (qs.has('boat')) {
      progress.boat = true; rower.aboard = true;
      if (qs.has('at')) boat.moor(at[0], at[1], follow.yaw);
    }
    map = makeMap(document.body, P.terrain, { cfg: MAP, regions: REGIONS, islands: WORLD.islands, village: SHOP.stall, discovery, onTravel: (c) => {
      if (ride) leaveRide(true);
      if (camp.sitting) camp.key('KeyE', player, fisher);
      const to = camp.arrival(c);
      // the boat goes along to an island, and back to the pier otherwise
      rower.aboard = false;
      if (regionOf(to.x, to.z).id !== REGIONS.islands.id || !boat.moorNear(to.x, to.z)) boat.moor(BOAT.dock.x, BOAT.dock.z, BOAT.dock.yaw * Math.PI / 180);
      player.pos.set(to.x, player.terrain.heightAt(to.x, to.z), to.z);
      player.vel.set(0, 0);
      player.yaw = follow.yaw = to.yaw;
    }, onClose: () => {
      ui.hidden = false;
      input.reset();
      Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
    } });
    move = qs.get('move')?.split(',').map(Number);

    // a tick for every button; a coin when the purse grew or shrank with it
    document.addEventListener('click', () => { heard.coins = wallet.coins; }, true);
    document.addEventListener('click', (e) => { if (e.target.closest?.('button')) audio.play(wallet.coins !== heard.coins ? 'coin' : 'click'); });
    const settings = loadSettings(localStorage);
    const apply = (id, v) => {
      if (id === 'quality') setQuality(v);
      if (id === 'volume') audio.setVolume(v);
      if (id === 'ambientVolume') audio.setBus('ambient', v);
      if (id === 'fxVolume') audio.setBus('fx', v);
      if (id === 'sensitivity' || id === 'invertY') follow.cfg = { ...PLAYER.camera, sensitivity: PLAYER.camera.sensitivity * settings.sensitivity, invertY: settings.invertY === 'on' };
      if (id === 'fov') { view.fov = camera.fov = v; camera.updateProjectionMatrix(); }
      if (id === 'shake') shakeOn = v === 'on';
      if (id === 'hud') document.documentElement.classList.toggle('no-hud', v === 'off');
      if (id === 'uiScale') document.documentElement.style.setProperty('--ui-scale', v);
    };
    for (const [id, v] of Object.entries(settings)) apply(id, v);
    let hinted = false;
    const start = () => {
      ui.hidden = false;
      input.reset();
      if (!hinted) { hinted = true; hint(); }
    };
    const SAVES = ['wildwaters.save', 'wildwaters.coins', 'wildwaters.camps', 'wildwaters.regions'];
    /** the play camera and facing the fisher will have once up, looking back at the village */
    const standUp = () => {
      player.pos.copy(intro.stood); player.vel.set(0, 0);
      player.yaw = follow.yaw = -Math.PI / 2;
      follow._first = true; follow._reach = 1;
      follow.update(0, player, [0, 0], 0);
      const end = { position: camera.position.clone(), look: follow.target.clone() };
      intro.rise(end, () => { follow._first = true; start(); });
    };
    menu = makeMenu(document.body, {
      version: pkg.version, settings,
      // the click or key that chose "Jogar" is the gesture pointer lock needs; if refused, a click on the game captures
      onPlay: () => { if (intro?.state === 'sit') standUp(); else start(); Promise.resolve(canvas.requestPointerLock?.()).catch(() => {}); },
      onSetting: (id, v) => {
        settings[id] = v; apply(id, v); saveSettings(localStorage, settings); redraw = true;
        if (id === 'character' && v !== BODY && !qs.has('body')) location.reload();   // a new body: load the game again with it
      },
      hasSave: () => SAVES.some((k) => localStorage.getItem(k) !== null),
      onNewGame: () => { for (const k of SAVES) localStorage.removeItem(k); location.reload(); },
      diary: () => FISHING.species.map((f) => ({
        name: f.name, rarity: f.rarity, picture: fishPortrait(f.id), when: f.when,
        region: f.region && REGIONS[f.region]?.name,
        caught: progress.fishing.caught.includes(f.id) || !!progress.records[f.id], record: progress.records[f.id],
      })),
    });
    // what hangs at the camps: the biggest fish the player has, or a few common ones while there are none
    const species = new Map(FISHING.species.map((f) => [f.id, f]));
    const campCatches = () => {
      const own = progress.basket.filter((f) => species.has(f.id)).sort((a, b) => b.cm - a.cm).map((f) => ({ species: species.get(f.id), cm: f.cm }));
      return own.length ? own : CAMP.larder.map((id) => ({ species: species.get(id), cm: 45 }));
    };
    camp = makeCampLoop({ scene: P.scene, terrain: P.terrain, veg: { clear: (list) => P.veg.clear([...list, ...SHOP.clear]), blocked: (x, z, r) => P.veg.blocked(x, z, r) || marks.blocked(x, z, r) }, cfg: CAMP, storage: localStorage, regionOf, upgrades: progress.campUpgrades, catches: campCatches, hud: makeCampHud(ui, CAMP.roast), follow, tod });
    heard.upgrades = progress.campUpgrades.size;
    stallPrompt = document.createElement('div');
    stallPrompt.className = 'stall-prompt'; stallPrompt.textContent = STR.market.open; stallPrompt.hidden = true;
    ui.appendChild(stallPrompt);
    ridePrompt = document.createElement('div');
    ridePrompt.className = 'stall-prompt'; ridePrompt.hidden = true;
    ui.appendChild(ridePrompt);
    market = makeMarket(document.body, { progress, wallet, species: FISHING.species, qualities: FISHING.quality.names, vehicles: VEHICLES.list, upgrades: CAMP.upgrades, onClose: () => {
      if (progress.campUpgrades.size !== heard.upgrades) { heard.upgrades = progress.campUpgrades.size; camp.refresh(); }
      ui.hidden = false;
      input.reset();
      Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
    } });
    const inv = progress.inv;
    hands = new Hands(ITEMS, { inv, trees: trunks });
    worldItems = makeItems(P.scene, { species: FISHING.species, heightAt: (x, z) => player.terrain.heightAt(x, z) });
    hotbar = makeHotbar(ui, document.body, {
      inv, species: FISHING.species, baits: BAITS.list, portrait: fishPortrait, onChange: () => progress.save(),
      onPlace: () => { if (!rower.aboard && inv.drop(player.pos.x + Math.sin(player.yaw) * ITEMS.put, player.pos.z + Math.cos(player.yaw) * ITEMS.put)) progress.save(); },
      onClose: () => {
        ui.hidden = false;
        input.reset();
        Promise.resolve(canvas.requestPointerLock?.()).catch(() => {});
      },
    });
    openBucket = () => {
      input.reset();
      hotbar.open();
      document.exitPointerLock?.();
    };
    const nearStall = () => Math.hypot(player.pos.x - SHOP.stall.x, player.pos.z - SHOP.stall.z) <= SHOP.stall.reach;
    /** E beside the boat climbs in; aboard, E steps out onto the nearest ground. @returns {boolean} the key was used */
    const boardOrLeave = () => {
      if (rower.aboard) {
        if (fishing.state.busy) return false;
        const to = Math.abs(boat.speed) < BOAT.landing.maxSpeed && boat.landing((x, z) => player.terrain.heightAt(x, z));
        if (!to) { hotbar.say(STR.boat.noLanding); return true; }
        rower.aboard = false; boat.speed = boat.spin = 0;
        player.pos.set(to.x, player.terrain.heightAt(to.x, to.z), to.z);
        player.vel.set(0, 0); player.vy = 0; player.air = false;
        return true;
      }
      if (!progress.boat || camp.busy || fishing.state.busy || boat.distance(player.pos.x, player.pos.z) > BOAT.reach) return false;
      rower.aboard = true; rower.stand = 0; rower.since = 0;
      player.vel.set(0, 0); player.vy = 0; player.air = player.swim = false;
      return true;
    };
    /** steps down; `anyway` also from a moving or boxed-in vehicle (fast travel). @returns {boolean} */
    const leaveRide = (anyway = false) => {
      const { v } = ride;
      const to = Math.abs(v.speed) <= VEHICLES.dismountSpeed ? v.dismount(rideWorld) : null;
      if (!to && !anyway) { hotbar.say(STR.vehicle.stopFirst); return false; }
      ride = null; v.speed = v.steer = v.roll = 0;
      garage.find((g) => g.v === v).view.update();
      if (to) player.pos.set(to.x, player.terrain.heightAt(to.x, to.z), to.z);
      player.vel.set(0, 0); player.vy = 0;
      player.yaw = v.yaw;
      fisher.root.rotation.set(0, player.yaw, 0);
      return true;
    };
    /** E beside a vehicle one owns mounts it; on it, E steps down. @returns {boolean} the key was used */
    const mountOrLeave = () => {
      if (ride) { leaveRide(); return true; }
      if (rower.aboard || camp.busy || fishing.state.busy || player.swim || player.air) return false;
      const v = nearestVehicle(garage.map((g) => g.v), player.pos.x, player.pos.z);
      if (!v || !progress.vehicles.has(v.id)) return false;
      ride = garage.find((g) => g.v === v);
      follow.yaw = v.yaw;
      follow.dist = Math.max(follow.dist, v.def.camDistance);
      return true;
    };
    const openMarket = () => {
      ui.hidden = true;
      input.reset();
      market.open();
      document.exitPointerLock?.();
    };
    const openMap = () => {
      // not mid-cast: the button release would be lost
      if (menu.isOpen || camp.asleep || fishing.state.state === 'charging') return;
      ui.hidden = true;
      input.reset();
      map.open({ pos: player.pos, yaw: player.yaw, spot: fishing.state.bubbles, camps: camp.camps.list, boat: progress.boat });
      document.exitPointerLock?.();
    };
    const pause = () => { if (hotbar.isOpen) hotbar.close(); if (map.isOpen) map.close(); if (market.isOpen) market.close(); ui.hidden = true; menu.open(true); };
    // Esc releases the mouse (the browser swallows the key), and that opens the menu
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !intro?.active && !menu.isOpen && !map.isOpen && !market.isOpen && !hotbar.isOpen) pause(); });
    addEventListener('keydown', (e) => {
      if (intro?.active) return;                                   // the menu, or getting up off the pier
      const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code);
      if (hotbar.isOpen) {
        if (!e.repeat && (e.code === 'KeyE' || e.code === 'Escape')) hotbar.close();
        e.stopImmediatePropagation();
      } else if (e.code === VEHICLES.key && !e.repeat && !menu.isOpen && !map.isOpen && !market.isOpen && mountOrLeave()) {
        e.stopImmediatePropagation();
      } else if (ride && e.code !== 'KeyM' && e.code !== 'Escape' && !map.isOpen) {
        return;                                                     // no bucket, camp or rod from the saddle
      } else if (e.code === BOAT.key && !e.repeat && !menu.isOpen && !map.isOpen && !market.isOpen && boardOrLeave()) {
        e.stopImmediatePropagation();
      } else if (digit && !camp.busy && !menu.isOpen && !map.isOpen && !market.isOpen) {       // at the camp the digits pick the hour to wake
        if (fishing.state.state === 'idle') { inv.select(Number(digit[1]) - 1); progress.save(); }
      } else if (e.code === 'KeyE' && !e.repeat && !menu.isOpen && !map.isOpen && !market.isOpen && !camp.busy && !rower.aboard && !nearStall() && inv.groundAt(player.pos.x, player.pos.z)?.item.type === 'bucket') {
        openBucket();
      } else if (market.isOpen) {
        if (!e.repeat && (e.code === SHOP.key || e.code === 'Escape')) market.close();
        e.stopImmediatePropagation();
      } else if (e.code === SHOP.key && !e.repeat && !menu.isOpen && !map.isOpen && !fishing.state.busy && !camp.busy && nearStall()) {
        openMarket();
      } else if (map.isOpen) {
        if (e.repeat) return;
        if (e.code === 'KeyM' || e.code === 'Escape') map.close();
        e.stopImmediatePropagation();
      } else if (e.code === 'KeyM' && !e.repeat) openMap();
      else if (e.code === BAITS.key && !e.repeat && !menu.isOpen) { if (!fishing.state.busy) { progress.bag.next(); progress.save(); } }
      else if (!menu.isOpen && !e.repeat && !rower.aboard && !player.swim && !player.air) camp.key(e.code, player, fisher, !fishing.state.busy);
    });
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && !e.repeat && !intro?.active && !menu.isOpen && !input.locked) { e.stopImmediatePropagation(); pause(); } });
    menu.pause = pause;
    if (['nomenu', 'at', 'move', 'look'].some((k) => qs.has(k))) start();
    else {
      intro = new PierIntro(fisher, { pier: LANDMARKS.pier, cfg: MENU.title, motion: ANIMATION.motion });
      player.pos.copy(intro.seat);
      ui.hidden = true; menu.open(false);
    }
    if (qs.has('map')) openMap();
    if (qs.has('camp')) { camp.key('KeyB', player, fisher, true); camp.update(0, { player, fisher, camYaw: follow.yaw, button: { pressed: true }, moving: false }); }
    window.__progress = progress; window.__player = player; window.__input = input; window.__fishing = fishing.state; window.__camp = camp; window.__inv = inv; window.__boat = boat; window.__schools = schools; window.__flora = flora; window.__fauna = fauna; window.__faunaView = faunaView; window.__audio = audio; window.__garage = garage; window.__follow = follow; window.__fisher = fisher;
  }

  const animator = player && new Animator(fisher, ANIMATION);
  if (animator) window.__animator = animator;     // for the scripted screenshots (tools/steps.mjs)

  /** the person in the boat: on the thwart at the oars, or standing up with the rod once the boat is still */
  function seatRower(dt, rowing) {
    const fishingNow = fishing.state.busy, rod = progress.inv.holding === 'rod';
    // no waiting for the hull to stop: letting go of the oars is enough
    const up = fishingNow || (rod && !rowing) ? 1 : 0;
    rower.stand = THREE.MathUtils.clamp(rower.stand + ((up ? 1 : -1) * dt) / BOAT.standTime, 0, 1);
    const h = BOAT.hull, k = rower.stand * rower.stand * (3 - 2 * rower.stand);
    const at = boatView.world(0, h.floor, h.seatZ + (h.standZ - h.seatZ) * k);
    player.pos.copy(at); player.speed = 0; player.impact = 0;
    if (fishing.state.state === 'charging') player.yaw = follow.yaw;
    else if (!fishingNow && !up) player.yaw = boat.yaw + Math.PI;                   // rowers face the stern
    fisher.root.position.copy(at);
    // standing, the body turns from the rowing seat to where the player looks
    const seat = boat.yaw + Math.PI, aim = fishingNow ? player.yaw : follow.yaw;
    if (!fishingNow && up) player.yaw = aim;
    fisher.root.rotation.y = seat + Math.atan2(Math.sin(player.yaw - seat), Math.cos(player.yaw - seat)) * k;
  }

  /** drops pushed into the lake by the blades and by the moving hull */
  /** everything heard that follows from this frame (src/data/audio.json) */
  function listen(dt, one) {
    const at = player.pos, depthAt = (x, z) => -P.terrain.heightAt(x, z);
    for (const [voice, level] of Object.entries(beds(AUDIO.beds, { night: tod.isNight, wind: G.uWind.value, rain: weather.rain, t: G.uT.value }))) audio.loop(voice, level);
    const living = (type) => fauna.groups[type].flatMap((g) => g.list);
    for (const c of calls.update(dt, { night: tod.isNight, rain: weather.rain, x: at.x, z: at.z, yaw: follow.yaw }, { frog: living('frog'), duck: living('duck') })) {
      audio.play(c.voice, { gain: c.gain, pan: c.pan, ambient: true });
    }
    // footfalls, by what is underfoot
    const deck = deckAt(LANDMARKS.pier, at.x, at.z) !== null;
    const gait = rower.aboard || ride || player.air || camp.busy ? 'none' : player.swim ? 'swim' : !deck && depthAt(at.x, at.z) > 0.05 ? 'wade' : 'land';
    if (steps.update(at, gait)) audio.play(gait !== 'land' ? gait : deck ? 'wood' : P.terrain.biome(at.x, at.z).beach > 0.4 ? 'sand' : 'step');
    if (heard.air && !player.air) audio.play(player.swim ? 'splash' : 'land');
    heard.air = player.air;
    for (const { v } of garage) {
      const sound = engineSound(v.def, v.speed, heard.throttle);
      audio.loop(v.def.engine, ride?.v === v ? sound.level : 0, { rate: sound.rate, fx: true });
    }
    // the rod and what is on it
    const VOICE = { cast: 'cast', splash: 'plop', ground: 'step', reeled: 'plop', nibble: 'plop', bite: 'bite', hooked: 'hooked', run: 'wade', caught: 'caught', escaped: 'escaped', missed: 'escaped', chest: 'coin', chestShow: 'plop', chestLost: 'escaped' };
    for (const e of fishing.events.splice(0)) if (VOICE[e]) audio.play(VOICE[e]);
    heard.reel -= dt;
    // the reel clicks faster the nearer the fish is to the bank
    if (fishing.state.state === 'minigame' && fishing.state.reeling && heard.reel <= 0) { heard.reel = AUDIO.step.reelEvery * (1.8 - fishing.state.game.progress); audio.play('reel'); }
    // the hooked fish breaking the surface, going up and coming down
    const height = one && !one.world ? one.y - fishing.waterAt(one.x, one.z) : -1;
    if (fishing.state.state === 'minigame' && (height > 0) !== (heard.fishY > 0)) { audio.play('leap'); feel.kick('leap', fishing.state.fish.heft); }
    heard.fishY = height;
  }

  /** the fish on the line, felt: the camera leans in and jolts with its runs and leaps */
  function feelFight(dt) {
    const f = fishing.state, heft = f.fish?.heft ?? 1;
    for (const e of fishing.events) feel.kick(e, heft);
    const jolt = feel.update(dt, f.state === 'minigame'), k = shakeOn && view.shake ? 1 : 0;
    camera.position.x += jolt.x * k; camera.position.y += jolt.y * k;
    const fov = view.fov - jolt.zoom * k;
    if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
  }

  /** the rider: moves the vehicle and sits the fisher on it */
  function drive(dt, wish) {
    const { v, view } = ride;
    heard.throttle = wish.z;
    v.update(dt, { forward: wish.z, turn: wish.x }, rideWorld);
    view.root.visible = true;
    view.update();
    const seat = styled ? null : view.rider();
    player.pos.set(v.x, v.y, v.z);
    player.speed = 0; player.impact = 0; player.yaw = v.yaw;
    if (styled) { view.root.visible = false; return; }
    fisher.root.position.copy(seat.at);
    fisher.root.quaternion.copy(view.root.quaternion);
  }

  function splashOars() {
    audio.play('oar');
    if (!rower.aboard) return;
    const { right, left } = boatView.handles();
    for (const oar of [right, left]) P.water.splash(oar.blade.x, oar.blade.z, BOAT.wake.oarDepth, BOAT.wake.oarRadius);
  }
  function wake(dt) {
    const w = BOAT.wake, speed = Math.abs(boat.speed);
    if (speed < w.minSpeed || (rower.wake += dt) < w.every) return;
    rower.wake = 0;
    const k = Math.min(1, speed / BOAT.speed), L = BOAT.hull.length / 2, W = BOAT.hull.beam / 2;
    for (const [side, along] of [[0, L], [W, -L * 0.3], [-W, -L * 0.3], [0, -L]]) {
      const p = boat.point(side, along);
      P.water.splash(p.x, p.z, w.depth * k, w.radius);
    }
  }
  /** what goes on without the player at the controls: the boat at its mooring, fish, animals, plants, sound */
  function living(dt) {
    input.takeLook(); input.takeWheel(); input.takeButton();
    boat.update(dt, { forward: 0, turn: 0 });
    boatView.root.visible = true;
    boatView.update(dt, boat, fishing.waterAt, false);
    P.water.setHull(boat.x, boat.z, boat.yaw, BOAT.hull.length * 0.48, BOAT.hull.beam * 0.44);
    for (const g of garage) g.view.root.visible = g.v.distance(player.pos.x, player.pos.z) < 400;
    G.uPlayer.value.copy(player.pos);
    fishing.update(0, { pressed: false, held: false, released: false }, player, true, animator.rodDir(player.yaw));
    schools.update(dt, { focus: player.pos, night: tod.isNight, threats: [], lure: null });
    schoolsView.update(schools, null);
    for (const s of fauna.update(dt, { focus: player.pos, night: tod.isNight, threats: [] })) P.water.splash(s.x, s.z, s.depth, s.radius);
    listen(dt, null);
    faunaView.update(fauna, fishing.waterAt, camera.position);
    if (keeper) {
      keeper.animator.update(dt, { speed: 0, walkSpeed: PLAYER.walkSpeed, runSpeed: PLAYER.runSpeed, state: 'idle', camp: 'free', yaw: keeper.root.rotation.y });
      keeper.body.update(dt);
    }
    flora.update(player.pos, camp.camps.list.length);
  }
  const timer = new THREE.Timer(); timer.connect(document);
  let frames = 0;
  function frame() {
    const now = performance.now();
    timer.update(now);
    const elapsed = timer.getDelta();
    const dt = Math.min(elapsed, 0.1);
    menu?.pollGamepad(intro?.active ? () => {} : menu.pause);
    // behind the menu the world stands still (a few first frames warm up the renderer)
    // on the title the lake lives on behind the menu
    if (((menu?.isOpen && !intro?.active) || map?.isOpen || market?.isOpen || hotbar?.isOpen) && frames >= 8) {
      if (redraw) { redraw = false; P.render(camera, { expo: tod.expo }); }
      frames++; requestAnimationFrame(frame); return; }
    G.uT.value += dt;
    weather.update(dt, tod.isNight);
    const lower = elapsed > 0 && auto?.sample(elapsed);
    if (lower) P.setQuality(QUALITY.levels[lower]);
    applyWeather(weather, tod, frozenBolt);
    tod.update(dt);
    for (const th of weather.thunder.splice(0)) audio.thunder(th.delay, th.dist);
    audio.setRain(weather.rain);
    const opening = !!intro?.active;
    if (opening) living(dt);
    else if (player) {
      const k = (a, b) => (input.down(...a) ? 1 : 0) - (input.down(...b) ? 1 : 0);
      const wish = move ? { x: move[0], z: move[1] } : { x: k(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']), z: k(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']) };
      // the line out keeps the fisher standing still, facing the cast
      const moving = !!(wish.x || wish.z);
      if (fishing.state.busy || camp.busy) { wish.x = 0; wish.z = 0; player.vel.set(0, 0); }
      const rowing = rower.aboard && !!(wish.x || wish.z);
      const holdWater = rower.aboard && !rowing && (fishing.state.busy || progress.inv.holding === 'rod');
      if (boat.update(dt, rower.aboard ? { forward: wish.z, turn: wish.x, hold: holdWater } : { forward: 0, turn: 0 })) splashOars();
      boatView.root.visible = true;
      boatView.update(dt, boat, fishing.waterAt, rower.aboard && rower.stand < 0.5);
      // a little under the hull's own width, so no sliver of lake is left out beside the planks
      P.water.setHull(boat.x, boat.z, boat.yaw, BOAT.hull.length * 0.48, BOAT.hull.beam * 0.44);
      wake(dt);
      for (const g of garage) if (g !== ride) g.view.root.visible = g.v.distance(player.pos.x, player.pos.z) < 400;
      if (rower.aboard) seatRower(dt, rowing);
      else if (ride) drive(dt, wish);
      else {
        const jump = input.down('Space') && !fishing.state.busy && !camp.busy;
        const falling = player.air;
        if (player.update(dt, wish, input.down('ShiftLeft', 'ShiftRight'), follow.yaw, jump)) {
          if (falling && player.swim) P.water.splash(player.pos.x, player.pos.z, 0.25, 0.35);
          else P.water.ripple(player.pos.x, player.pos.z, player.swim ? 0.2 : 0.6);
        }
        if (fishing.state.state === 'charging') player.yaw = follow.yaw;
        fisher.root.position.copy(player.pos);
        fisher.root.rotation.y = player.yaw;
      }
      G.uPlayer.value.copy(player.pos);
      // waders, swimmers and a moving hull frighten the fish
      const threats = [];
      if (!rower.aboard && player.pos.y < -0.05) threats.push(player.pos);
      if (Math.abs(boat.speed) > BOAT.stillSpeed) threats.push(boat);
      const floating = ['waiting', 'bite'].includes(fishing.state.state);
      schools.update(dt, { focus: player.pos, night: tod.isNight, threats, lure: floating ? fishing.state.bob : null });
      // the one on the line, drawn with the rest but moved by the fishing
      const one = hooked.update(dt, fishing.state, player.pos, fishing.tip);
      if (one && !one.world) one.y += fishing.waterAt(one.x, one.z);
      schoolsView.update(schools, null);
      fishing.swim(one, dt);
      // animals mind the player wherever they are, and a boat under way
      const scary = [{ x: player.pos.x, z: player.pos.z }, ...threats];
      for (const s of fauna.update(dt, { focus: player.pos, night: tod.isNight, threats: scary })) {
        P.water.splash(s.x, s.z, s.depth, s.radius);
        // now and then only: a pond full of animals would otherwise patter without end
        if (s.radius >= AUDIO.splash.minRadius && G.uT.value - heard.splash > AUDIO.splash.gap) { heard.splash = G.uT.value; playAt(s.radius > 0.25 ? 'wade' : 'plop', s, follow.yaw); }
      }
      listen(dt, one);
      faunaView.update(fauna, fishing.waterAt, camera.position);
      if (keeper) {
        keeper.root.visible = Math.hypot(player.pos.x - SHOP.stall.x, player.pos.z - SHOP.stall.z) < 90;
        if (keeper.root.visible) {
          keeper.animator.update(dt, { lookYaw: customerYaw(keeper.root, player.pos), speed: 0, walkSpeed: PLAYER.walkSpeed, runSpeed: PLAYER.runSpeed, state: 'idle', camp: 'free', yaw: keeper.root.rotation.y });
          keeper.body.update(dt);
        }
      }
      flora.update(player.pos, camp.camps.list.length);
      const look = input.takeLook();
      // under way the camera swings round behind, unless the mouse is looking about
      if (ride && ride.v.speed > 1 && !look[0]) follow.yaw += Math.atan2(Math.sin(ride.v.yaw - follow.yaw), Math.cos(ride.v.yaw - follow.yaw)) * (1 - Math.exp(-VEHICLES.camFollow * dt));
      follow.update(dt, player, look, input.takeWheel());
      player.moving = moving;
    }
    if (fisher) {
      if (opening) {
        holdPose(fisher, false, false);
        intro.update(dt, camera);
        if (styled) {
          fisher.root.visible = false;
          styled.opening(dt, intro, fisher.root);
        }
      }
      if (pose === 'test') testPose(fisher, G.uT.value);
      if (player && !opening) {
        const atOars = rower.aboard && rower.stand < 0.5;
        const holding = player.swim || atOars || ride ? 'hands' : progress.inv.holding;      // things are put away to swim, row and drive
        if (styled) {
          fisher.root.visible = false;
          styled.update(dt, { player, holding, state: fishing.state, ride, rowing: atOars,
            boat: rower.aboard ? boat : null, boatView, camp, seatY: BOAT.hull.seatY - BOAT.hull.floor,
            search: handsNow.searching !== null, water: fishing.waterAt(player.pos.x, player.pos.z), rodColor: progress.rod.color });
        } else {
          const seated = ride?.view.rider();
          holdPose(fisher, holding !== 'hands' && !camp.busy, holding === 'rod' && fishing.state.busy && fishing.state.state !== 'caught');
          const f = fishing.state;
          animator.update(dt, { speed: player.speed, walkSpeed: PLAYER.walkSpeed, runSpeed: PLAYER.runSpeed, state: f.state, charge: f.charge, reeling: f.reeling,
            camp: handsNow.searching !== null ? 'building' : camp.mode, air: player.air, vy: player.vy, impact: player.impact, swim: player.swim, carrying: holding !== 'hands', rod: holding === 'rod' || holding === 'fish', fishing: holding === 'rod', yaw: player.yaw, ground: (x, z) => player.terrain.heightAt(x, z),
            row: ride ? { sit: 1, phase: ride.view.phase, effort: { right: 0, left: 0 }, hips: seated.hips, handles: seated.handles, feet: seated.feet, steer: ride.v.steer, cfg: ride.v.def.rider }
              : rower.aboard && rower.stand < 1 ? { sit: 1 - rower.stand, phase: boat.phase, effort: boat.effort, hips: BOAT.hull.seatY - BOAT.hull.floor + BOAT.row.hipsAboveSeat, handles: boatView.handles(), cfg: BOAT.row } : null });
        }
      }
      const wading = player && !opening && !ride && !rower.aboard && player.pos.y < 0.2;
      if (!styled || opening) fisher.update(dt, wading ? fishing.waterAt(player.pos.x, player.pos.z) - player.pos.y : 0);
    }
    if (player && !opening) {
      // one mouse button: the camp takes it while choosing a spot or sitting by the fire; then the rod or the bare hands
      const button = input.takeButton(now), camping = camp.placing || camp.busy;
      const none = { pressed: false, held: false, released: false };
      camp.update(dt, { player, fisher: styled?.actor ?? fisher, camYaw: follow.yaw, button, moving: player.moving });
      const inv = progress.inv;
      inv.see(player.pos.x, player.pos.z);
      const oars = rower.aboard && !fishing.state.busy && !!(player.moving || (rower.stand < 0.5 && inv.holding !== 'rod'));
      const rod = inv.holding === 'rod' && !player.swim && !ride;
      fishing.update(dt, camping || !rod || oars ? none : button, player, camping || camp.sitting || !rod || oars, animator.rodDir(player.yaw));
      feelFight(dt);
      const height = player.terrain.heightAt(player.pos.x, player.pos.z);
      handsNow = camping || player.swim || rower.aboard || ride ? { action: null, searching: null, event: null } : hands.update(dt, {
        pressed: button.pressed && !rod, moving: player.moving || player.air, x: player.pos.x, z: player.pos.z, yaw: player.yaw,
        ground: { height, soil: height === P.terrain.heightAt(player.pos.x, player.pos.z) },
      });
      const e = handsNow.event;
      if (e) {
        if (e.type === 'open') openBucket();
        else {
          if (e.type === 'found') hotbar.say(`${STR.items.found}: ${BAITS.list.find((b) => b.id === e.id).name} ×${e.n}`);
          if (e.type === 'nothing' || e.type === 'full') hotbar.say(STR.items[e.type]);
          progress.save();
        }
      }
      if (fishing.state.state === 'caught' && fishing.state.fish.released && !fishing.state.fish.told) { fishing.state.fish.told = true; hotbar.say(STR.items.released); }
      fisher.root.updateMatrixWorld(true);
      worldItems.update(inv, styled?.actor ?? fisher, player.yaw, !ride && !(styled && inv.holding === 'bucket') && !camp.busy && !player.swim && !(rower.aboard && rower.stand < 0.5));
      hotbar.update(dt, handsNow);
      const region = regionOf(player.pos.x, player.pos.z);
      if (discovery.enter(region.id)) hud.discovered(region.name, MAP.noticeSeconds);
      stallPrompt.hidden = fishing.state.busy || camp.busy || Math.hypot(player.pos.x - SHOP.stall.x, player.pos.z - SHOP.stall.z) > SHOP.stall.reach;
      {
        const near = !ride && !rower.aboard && !fishing.state.busy && !camp.busy && nearestVehicle(garage.map((g) => g.v), player.pos.x, player.pos.z);
        ridePrompt.hidden = !ride && !near;
        if (!ridePrompt.hidden) ridePrompt.textContent = ride ? STR.vehicle.riding : STR.vehicle[progress.vehicles.has(near.id) ? 'mount' : 'forSale'](near.def.name);
      }
      const beside = !rower.aboard && boat.distance(player.pos.x, player.pos.z) <= BOAT.reach;
      // aboard, the controls are shown only for a while, then they get out of the way
      rower.since += dt;
      rower.prompt.hidden = fishing.state.busy || camp.busy || !(beside || (rower.aboard && rower.stand < 0.5 && rower.since < BOAT.hintSeconds));   // not over the rod's prompts
      rower.prompt.textContent = rower.aboard ? STR.boat.aboard : progress.boat ? STR.boat.board : STR.boat.forSale;
      hud.update({ pos: player.pos, yaw: player.yaw, cameraYaw: follow.yaw, coins: wallet.coins, region: Math.hypot(player.pos.x - SHOP.stall.x, player.pos.z - SHOP.stall.z) < SHOP.stall.named ? STR.market.title : region.name, spot: fishing.state.bubbles, camps: camp.camps.list });
    }
    marks.update(dt, camera, (...a) => P.water.splash(...a));
    if (splashAt && (splashT += dt) > 0.7) { splashT = 0; P.water.splash(splashAt[0], splashAt[1], 0.16, 0.35); }
    lightModels();
    P.render(camera, { expo: tod.expo * (1 + 0.45 * G.uFlash.value) });
    if (++frames === 8) {                 // the first frames stutter: the loading screen covers them
      bar.style.width = '100%';
      loading.classList.add('done');
    }
    requestAnimationFrame(frame);
  }
  window.__ww = { P, camera, tod, weather, get frames() { return frames; }, ready: true,
    info: () => `calls=${P.renderer.info.render.calls} tris=${(P.renderer.info.render.triangles / 1e6).toFixed(2)}M` };
  frame();
}


/** copy the weather onto the sky/air uniforms (URL overrides win, for screenshots) */
function applyWeather(w, tod, frozenBolt) {
  if (qs.has('aurora')) w.aurora = Number(qs.get('aurora') || 1);
  if (qs.has('meteors')) w.meteors = Number(qs.get('meteors') || 1);
  tod.overcast = w.overcast;
  AIRU.uCover.value = w.cover;
  G.uWind.value = 1 + 1.4 * w.storm + 0.5 * w.rain;
  G.uRain.value = w.rain; G.uWet.value = w.wet; G.uFlash.value = w.flash;
  SKYU.uAurora.value = w.aurora; SKYU.uMeteor.value = w.meteors;
  const b = w.bolt;
  SKYU.uBolt.value.set(b.bolt?.az ?? 0, b.bolt?.seed ?? 0, b.brightness, b.bolt?.dist ?? 2000);
  if (frozenBolt) { SKYU.uBolt.value.set((frozenBolt[1] ?? 0) * Math.PI / 180, 7, 1, frozenBolt[0]); G.uFlash.value = 0.5; }
  const sky = WEATHER.sky;
  SKYU.uMoonPhase.value = qs.has('moon') ? Number(qs.get('moon')) : sky.moonPhaseStart + ((tod.day + tod.hour / 24) / sky.lunarCycleDays) * Math.PI * 2;
}

/** a one-line control hint, gone after the first few seconds of play */
function hint() {
  const el = document.createElement('div');
  el.className = 'hint';
  el.textContent = STR.hint;
  document.getElementById('ui').appendChild(el);
  setTimeout(() => el.classList.add('gone'), 9000);
}

/** the fishing loop wired to the world: rules (game), rod/line/float (render) and HUD (ui) */
const regionOf = (x, z) => regionAt(REGIONS, WORLD.islands, x, z);

function makeFishingLoop(P, fisher, tod, weather, progress, schoolAt, styled) {
  const waves = waveSet(WATER);
  // same height the water shader draws: waves grow with the wind and die out in the shallows
  const waterAt = (x, z) => {
    const shore = THREE.MathUtils.smoothstep(-P.terrain.heightAt(x, z), 0.1, WATER.shoreFadeDepth);
    return waveHeight(waves, x, z, G.uT.value, windScale(WATER, G.uWind.value) * shore);
  };
  const fightRand = rng(Math.floor(Math.random() * 0x100000000));
  const state = new Fishing(FISHING, { groundAt: (x, z) => P.terrain.heightAt(x, z), waterAt, regionAt: (x, z) => regionOf(x, z).id, schoolAt }, Math.random, fightRand);
  const tackle = makeTackle(P.scene);
  Object.assign(state, { xp: progress.fishing.xp, chests: progress.fishing.chests, caughtIds: new Set(progress.fishing.caught) });
  const hud = makeFishingHud(document.getElementById('ui'), FISHING.quality.names, fishPortrait);
  const hand = new THREE.Vector3();
  const SPLASH = { splash: [0.16, 0.3], nibble: [0.05, 0.2], bite: [0.12, 0.3], run: [0.06, 0.3], caught: [0.2, 0.45], escaped: [0.1, 0.3] };
  let bubbleRing = 0, landing = 0;

  return {
    state,
    /** draws the one on the line (game/hooked.js) */
    swim: (pose, dt) => tackle.swimFish(pose, dt),
    /** what the fishing did this frame */
    events: [],
    /** where the rod ends, for the catch on its way up (game/hooked.js) */
    tip: new THREE.Vector3(),
    /** height of the drawn surface, for whatever floats */
    waterAt,
    update(dt, button, player, camping, rodDir) {
      fisher.root.updateMatrixWorld(true);
      fisher.socket('hand_R').getWorldPosition(hand);
      const tip = tackle.holdRod(hand, rodDir, styled?.rod ? styled.tip : null);
      this.tip.copy(tip);
      state.bait = progress.bag.current;
      state.rod = progress.rod;
      tackle.setRod(progress.rod.color);
      const events = state.update(dt, button, { tip, player: player.pos, yaw: player.yaw, night: tod.isNight, rain: weather.rain });
      this.events = events;
      if (events.includes('bite')) { progress.bag.use(); progress.save(); }
      // a heavy fish throws more water
      const heft = state.fish?.heft ?? 1;
      for (const e of events) if (SPLASH[e]) P.water.splash(state.bob.x, state.bob.z, SPLASH[e][0] * heft, SPLASH[e][1] * heft);
      if (events.includes('caught')) {
        state.fish.value = fishValue(ECONOMY, state.fish);
        progress.fishing = { xp: state.xp, chests: state.chests, caught: [...state.caughtIds] };
        progress.record(state.fish);
        state.fish.released = !progress.keep(state.fish);
      }
      const out = ['flying', 'waiting', 'bite', 'minigame'].includes(state.state);
      const slack = state.state === 'minigame' ? (state.reeling ? 0.02 : 0.25) : state.state === 'waiting' ? 0.4 : 0.05;
      tackle.setLine(out ? state.bob : null, out ? slack : 0);
      tackle.setBait(camping || ['caught', 'bite', 'minigame'].includes(state.state) ? null : state.bait?.id, G.uT.value);
      // the catch hangs from the rod only once it has come up out of the water
      landing = state.state === 'caught' ? landing + dt : 0;
      tackle.showFish(landing >= FISHING.hooked.lift ? state.fish : null, player.yaw, G.uT.value);
      const b = state.bubbles && { ...state.bubbles, y: waterAt(state.bubbles.x, state.bubbles.z) };
      tackle.showBubbles(b, G.uT.value);
      if (b && (bubbleRing += dt) > 0.35) { bubbleRing = 0; P.water.splash(b.x + Math.sin(G.uT.value * 7) * 0.4, b.z + Math.cos(G.uT.value * 11) * 0.4, 0.03, 0.14); }
      tackle.setVisible(!camping);
      hud.update(state, !camping, progress.bag, events);
    },
  };
}

/** arms down with the right fingers round the rod; the animator then moves the body */
function holdPose(f, grip, both) {
  const r = (n, x, y, z) => f.bone['mixamorig' + n]?.rotation.set(x, y, z);
  r('LeftArm', 0, 0, -1.2); r('LeftForeArm', 0, -0.25, 0);
  // wrist turned so the knuckle line follows the rod (thumb side up); the animator moves the arm, not the hand
  r('RightArm', 0, 0.15, 1.15); r('RightForeArm', 0, 1.35, 0); r('RightHand', -0.47, -0.47, -0.06);
  // right fist around the grip; left fingers hang loosely curled, more toward the little finger
  for (const [fi, grip, loose] of [['Index', 1, 0.14], ['Middle', 1, 0.22], ['Ring', 1.03, 0.3], ['Pinky', 1.08, 0.38]]) {
    [0.65, 0.95, 0.75].forEach((a, i) => r(`RightHand${fi}${i + 1}`, 0, 0, a * grip));
    for (let i = 1; i <= 3; i++) r(`LeftHand${fi}${i}`, 0, 0, -loose);
  }
  r('RightHandThumb1', -0.18, -0.26, 0.76); r('RightHandThumb2', 0.01, -1.25, 0.24); r('RightHandThumb3', -0.06, 0.13, -0.06);
  r('LeftHandThumb1', 0, 0.15, -0.15); r('LeftHandThumb2', 0, 0.2, 0);
  if (both) {
    // the left fist closes on the handle as the right one does, mirrored
    for (const [fi, k] of [['Index', 1], ['Middle', 1], ['Ring', 1.03], ['Pinky', 1.08]]) [0.65, 0.95, 0.75].forEach((a, i) => r(`LeftHand${fi}${i + 1}`, 0, 0, -a * k));
    r('LeftHandThumb1', -0.18, 0.26, -0.76); r('LeftHandThumb2', 0.01, 1.25, -0.24); r('LeftHandThumb3', -0.06, -0.13, 0.06);
  }
  if (grip) return;
  // nothing in the right hand: it hangs as loosely as the left
  r('RightHand', 0, 0, 0);
  for (const [fi, loose] of [['Index', 0.14], ['Middle', 0.22], ['Ring', 0.3], ['Pinky', 0.38]]) for (let i = 1; i <= 3; i++) r(`RightHand${fi}${i}`, 0, 0, loose);
  r('RightHandThumb1', 0, -0.15, 0.15); r('RightHandThumb2', 0, -0.2, 0); r('RightHandThumb3', 0, 0, 0);
}

/** debug: arms down, a knee bent, head turning — to see the skinning without Mixamo clips */
function testPose(f, t) {
  const b = f.bone, r = (n, x, y, z) => b['mixamorig' + n]?.rotation.set(x, y, z);
  r('LeftArm', 0, 0, -1.15 + Math.sin(t) * 0.25); r('RightArm', 0, 0, 1.15);
  r('LeftForeArm', 0, -0.6 - Math.sin(t) * 0.4, 0); r('RightForeArm', 0, 0.3, 0);
  r('RightUpLeg', -0.5, 0, 0); r('RightLeg', 0.8, 0, 0); r('RightFoot', -0.3, 0, 0);
  r('Spine1', 0.08, Math.sin(t * 0.7) * 0.2, 0); r('Head', 0, Math.sin(t * 1.3) * 0.5, 0);
  for (const fi of ['Index', 'Middle', 'Ring', 'Pinky']) for (let i = 1; i <= 3; i++) r(`RightHand${fi}${i}`, 0, 0, -0.9);
}

boot().catch((e) => { console.error(e); loading.querySelector('p').textContent = 'Erro: ' + e.message; });
