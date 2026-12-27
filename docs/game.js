// AIM BEAT, the browser version of Aim Master's song drill. The charts, the timing rules, the rings and the night
// stage are the same as in the app (beat-ring.js); the rifle, its sound and the arena here are drawn for this page.
import * as T from './three.module.js';
import { createBeatRing } from './beat-ring.js';

const $ = (id) => document.getElementById(id);
const TICK = 1 / 128, RATE = 9.75, LEAD_IN = 3; // ticks as in the app; shots a second while fire is held
const EYE = new T.Vector3(0, 1.6, 8), ZONE = { x: 0, y: 1.7, z: -2 };
const DEG = 0.07; // degrees of turn per mouse count at sensitivity 1, as in VALORANT
const HFOV = 103;

if (!$('pause')) { const b = document.createElement('button'); b.type = 'button'; b.id = 'pause'; b.append(document.createElement('i')); $('hud').append(b); }
const busy = document.createElement('div'); // covers the page from the press on a difficulty until the song is there
busy.id = 'busy'; busy.hidden = true; busy.setAttribute('role', 'status');
busy.style.cssText = 'position:fixed;inset:0;z-index:9;place-content:center;justify-items:center;gap:14px;background:#0a0815ee;color:#fff;font-size:22px;font-weight:600;text-align:center';
busy.innerHTML = '<span></span><div style="width:min(280px,70vw);height:8px;background:#ffffff22"><i style="display:block;height:100%;background:#ffb52e;transform-origin:left;transform:scaleX(0)"></i></div>';
document.body.append(busy);
function wait(on) { busy.hidden = !on; busy.style.display = on ? 'grid' : 'none'; if (on) busy.firstChild.textContent = t('loading'); }

// ---------- words ----------
const WORDS = {
  en: {
    lead: 'Shoot the white targets in time with the song. Free, and it runs right here in your browser.',
    gold: 'Gold ring: one shot when the ring touches the target', cyan: 'Cyan ring: hold fire and follow the target',
    pick: 'Pick a difficulty', sens: 'VALORANT sensitivity', music: 'Music', gun: 'Gun sound', combo: 'Combo',
    paused: 'Paused', pausedNote: 'The song continues where it stopped.', resume: 'Resume', restart: 'Restart', quit: 'Quit',
    again: 'Play again', other: 'Change difficulty', done: 'Song complete', best: 'New best!',
    download: 'Download Aim Master for Windows', discord: 'Join our Discord',
    fine: 'AIM BEAT by Aim Master. Song: I Decide, made with Suno. A free fan-made aim trainer, not affiliated with or endorsed by Riot Games.',
    easy: ['Easy', 'Slow, big targets'], hard: ['Hard', 'Faster, more targets'], hell: ['Hell', 'Very fast, small targets'], nightmare: ['Nightmare', 'Bursts, tiny targets, fast sprays'],
    bestScore: 'Best', loading: 'Loading the song…', failed: 'The song could not be loaded. Check your connection and pick a difficulty again.',
    leadT: 'Tap the white targets in time with the song. Free, and it runs right here in your browser.', goldT: 'Gold ring: tap the target when the ring touches it', cyanT: 'Cyan ring: press, hold and follow the target with your finger', pause: 'Pause', silent: 'The sound is not on yet. Tap Resume to start.', noLock: 'The browser did not capture the mouse. Click Resume to try again.', noGpu: 'This browser cannot show 3D graphics. Try Chrome or Edge with hardware acceleration on.',
    Perfect: 'Perfect', Great: 'Great', Good: 'Good', Early: 'Early', Late: 'Late', Miss: 'Miss', Spray: 'Spray', maxCombo: 'Max combo', lang: '中文',
  },
  zh: {
    lead: '跟着歌曲的节拍，打掉白色的球。免费，打开网页就能玩。',
    gold: '金环：环贴到球时点一枪', cyan: '青环：按住鼠标，跟着球扫',
    pick: '选择难度', sens: 'VALORANT 灵敏度', music: '音乐', gun: '枪声', combo: '连击',
    paused: '已暂停', pausedNote: '歌曲会从停下的地方接着播放。', resume: '继续', restart: '重新开始', quit: '退出',
    again: '再来一次', other: '换个难度', done: '歌曲结束', best: '新纪录！',
    download: '下载 Aim Master（Windows）', discord: '加入我们的 Discord',
    fine: 'AIM BEAT，由 Aim Master 制作。歌曲：I Decide，用 Suno 制作。免费的玩家自制练枪软件，与 Riot Games 无关，也未获其认可。',
    easy: ['简单', '慢，球大'], hard: ['困难', '更快，球更多'], hell: ['地狱', '非常快，球小'], nightmare: ['噩梦', '连点，球最小，扫射最快'],
    bestScore: '最高分', loading: '正在加载歌曲…', failed: '歌曲加载失败。请检查网络，再选一次难度。',
    leadT: '跟着歌曲的节拍，点掉白色的球。免费，打开网页就能玩。', goldT: '金环：环贴到球时点一下', cyanT: '青环：手指按住，跟着球划', pause: '暂停', silent: '声音还没打开。点“继续”开始。', noLock: '浏览器没有锁定鼠标。点“继续”再试一次。', noGpu: '这个浏览器无法显示 3D 画面。请用 Chrome 或 Edge，并打开硬件加速。',
    Perfect: '完美', Great: '很好', Good: '良好', Early: '早了', Late: '晚了', Miss: '漏掉', Spray: '扫射', maxCombo: '最高连击', lang: 'English',
  },
};
const LEVELS = [['easy', '#4fd18b'], ['hard', '#ffb84d'], ['hell', '#ff6470'], ['nightmare', '#b983ff']];
const TONE = { Perfect: '#ffd166', Great: '#5ee6ff', Spray: '#27d3ff', Good: '#d5dbe4', Early: '#d5dbe4', Late: '#d5dbe4', Miss: '#ff6470' };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('aimbeat-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('aimbeat-' + k, JSON.stringify(v)); } catch {} } };
let lang = store.get('lang', 'en');
// Touch play: tap and drag straight on the targets. Mouse play: aim and click, as in the app.
const coarse = matchMedia('(pointer: coarse)');
let touch = coarse.matches;
const useTouch = (e) => { touch = e?.pointerType ? e.pointerType !== 'mouse' : coarse.matches; };
const t = (k) => { const w = WORDS[lang] || WORDS.en; return (touch && w[k + 'T']) || w[k]; };

function words() {
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  $('lang').textContent = t('lang'); $('pause').setAttribute('aria-label', t('pause'));
  document.body.classList.toggle('touch', touch);
  const best = store.get('best', {});
  $('levels').replaceChildren(...LEVELS.map(([id, color]) => {
    const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'), r = document.createElement('span');
    b.type = 'button'; b.dataset.level = id; b.style.setProperty('--c', color);
    [n.textContent, s.textContent] = t(id);
    r.textContent = best[id] ? `${t('bestScore')} ${best[id].toLocaleString('en-US')}` : '\u00a0';
    b.append(n, s, r); b.onclick = (e) => { useTouch(e); begin(id); };
    return b;
  }));
}
$('lang').onclick = () => { lang = lang === 'zh' ? 'en' : 'zh'; store.set('lang', lang); words(); if (state === 'done') showResult(false); };

const settings = { sens: store.get('sens', 0.4), music: store.get('music', 80), gun: store.get('gun', 60) };
for (const k of Object.keys(settings)) {
  $(k).value = settings[k];
  $(k).oninput = () => { const v = Number($(k).value); if (!(v >= 0) || (k === 'sens' && !(v > 0))) return; settings[k] = v; store.set(k, v); volumes(); };
}

// ---------- stage ----------
let renderer;
try { renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); } catch {}
const scene = new T.Scene(), camera = new T.PerspectiveCamera(70, 1, 0.05, 120);
camera.rotation.order = 'YXZ'; camera.position.copy(EYE); scene.add(camera);
scene.add(new T.HemisphereLight(0xcfd4ff, 0x2a2145, 1.5));
const sun = new T.DirectionalLight(0xffffff, 2); sun.position.set(-3, 6, 7); scene.add(sun);
{
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'); g.fillStyle = '#0c0a14'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#4a3a80'; g.fillRect(0, 0, 256, 4); g.fillRect(0, 0, 4, 256);
  const tiles = new T.CanvasTexture(c); tiles.colorSpace = T.SRGBColorSpace; tiles.wrapS = tiles.wrapT = T.RepeatWrapping; tiles.repeat.set(34, 34); tiles.anisotropy = 8;
  const floor = new T.Mesh(new T.PlaneGeometry(80, 80), new T.MeshBasicMaterial({ map: tiles })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
}
const balls = [];
function ball(i) {
  if (!balls[i]) { balls[i] = new T.Mesh(ball.shape ||= new T.SphereGeometry(1, 40, 28), ball.skin ||= new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 })); balls[i].visible = false; scene.add(balls[i]); }
  return balls[i];
}

// the rifle: Aim Master's own shape, built from a few blocks
const rifle = new T.Group(), flash = new T.Group();
{
  const mat = (color, metalness = 0.3, roughness = 0.5) => new T.MeshStandardMaterial({ color, metalness, roughness });
  const dark = mat(0x4a4568), body = mat(0x6f66a8), edge = mat(0xffb52e, 0.5, 0.35), red = mat(0xff4655, 0.2, 0.5);
  const box = (w, h, d, x, y, z, m, rx = 0) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.x = rx; rifle.add(b); return b; };
  const tube = (r, l, x, y, z, m, sides = 16) => { const c = new T.Mesh(new T.CylinderGeometry(r, r, l, sides), m); c.rotation.x = Math.PI / 2; c.position.set(x, y, z); rifle.add(c); return c; };
  box(0.062, 0.085, 0.44, 0, 0, 0, body); box(0.05, 0.03, 0.4, 0, 0.055, -0.01, dark);
  box(0.066, 0.012, 0.3, 0, 0.012, -0.03, edge);
  box(0.05, 0.06, 0.26, 0, -0.005, -0.34, dark); tube(0.013, 0.34, 0, 0.008, -0.56, dark); tube(0.022, 0.08, 0, 0.008, -0.74, body, 6);
  box(0.04, 0.15, 0.065, 0, -0.105, 0.12, dark, 0.32); box(0.042, 0.17, 0.075, 0, -0.115, -0.08, red, -0.18);
  box(0.046, 0.075, 0.24, 0, -0.018, 0.32, body); box(0.05, 0.11, 0.03, 0, -0.028, 0.45, dark);
  box(0.03, 0.035, 0.1, 0, 0.085, 0.02, dark); box(0.006, 0.02, 0.01, 0, 0.082, -0.44, edge);
  const spot = document.createElement('canvas'); spot.width = spot.height = 64;
  const g = spot.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.3, '#ffd28a'); r.addColorStop(1, '#ffd28a00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const round = new T.CanvasTexture(spot);
  const glow = (size, opacity) => { const m = new T.Mesh(new T.PlaneGeometry(size, size), new T.MeshBasicMaterial({ map: round, transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false })); flash.add(m); return m; };
  glow(0.2, 1); glow(0.34, 0.5);
  flash.position.set(0, 0.008, -0.8); flash.visible = false; rifle.add(flash);
  rifle.position.set(0.27, -0.25, -0.62); rifle.rotation.set(0.03, 0.09, 0); rifle.scale.setScalar(0.85); camera.add(rifle);
}
const flat = { scale: 1, x: 0, y: 0 }; // touch play: pixels per metre at the targets, and the camera's place
function resize() {
  if (!renderer) return;
  const W = innerWidth, H = innerHeight;
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1)); renderer.setSize(W, H, false);
  camera.aspect = W / H;
  if (touch && box) { // straight on, with every target between the score and the edges of the screen
    const top = box.tall ? 128 : 56, foot = 24, side = box.tall ? 6 : 44;
    flat.scale = Math.min((W - side * 2) / (box.x * 2), (H - top - foot) / (box.y * 2));
    flat.y = ZONE.y + (top - foot) / 2 / flat.scale; camera.position.set(0, flat.y, EYE.z);
    camera.fov = 2 * Math.atan(H / 2 / flat.scale / (EYE.z - ZONE.z)) * 180 / Math.PI;
  } else { // 103 degrees across at 16:9, the same height of view on other screens
    camera.position.copy(EYE); camera.fov = 2 * Math.atan(Math.tan(HFOV / 2 * Math.PI / 180) / (16 / 9)) * 180 / Math.PI;
  }
  camera.updateProjectionMatrix();
}
let box = null; // touch play: half the size of the area the targets use
// The chart as it is played. On a phone the targets are larger, and held upright the field stands on its end.
function layout() {
  const c = charts.levels[level]; ZONE.y = 1.7; box = null;
  if (!touch) return c;
  const tall = innerHeight > innerWidth, turn = tall ? ([x, y]) => [y * 1.4, x * 0.85] : ([x, y]) => [x, y], big = 1.3;
  if (tall) ZONE.y = 4.6; // clear of the floor
  box = tall ? { tall, x: 1.95, y: 3.1 } : { tall, x: 3.55, y: 1.5 };
  return { tap: { ...c.tap, r: c.tap.r * big, pos: c.tap.pos.map(turn) }, spray: { ...c.spray, r: c.spray.r * big, paths: c.spray.paths.map((p) => p.map(turn)) } };
}
function turned() { // the phone was turned over: stop, and lay the field out again
  if (touch && box && (state === 'playing' || state === 'paused') && (innerHeight > innerWidth) !== box.tall) {
    pause(); chart = layout();
    for (const g of targets) { if (g.path) { g.path = chart.spray.paths[g.id - 1]; g.r = chart.spray.r; } else { g.at = chart.tap.pos[g.id - 1]; g.r = chart.tap.r; } }
  }
  resize();
}
addEventListener('resize', turned);

// ---------- sound ----------
let ctx = null, songBuffer = null, songSource = null, songGain = null, gunGain = null, noise = null, charts = null, loading = null;
let startAt = 0, clock = 0, clockAt = 0;
const volumes = () => { if (songGain) songGain.gain.value = settings.music / 100; if (gunGain) gunGain.gain.value = settings.gun / 100 * 0.5; };
// The files start to download with the page, so a press on a difficulty finds them there.
const got = {};
function fetched(u) {
  return got[u] ||= (async () => {
    const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`);
    const size = Number(r.headers.get('content-length')) || 2.4e6, parts = []; let have = 0;
    if (!r.body?.getReader) return r.arrayBuffer();
    for (const reader = r.body.getReader(); ;) {
      const { done, value } = await reader.read(); if (done) break;
      parts.push(value); have += value.length;
      if (u.startsWith('i-decide')) busy.querySelector('i').style.transform = `scaleX(${Math.min(1, have / size)})`;
    }
    return new Blob(parts).arrayBuffer();
  })().catch((e) => { delete got[u]; throw e; });
}
const SONGS = ['i-decide.ogg', 'i-decide.mp3']; // iPhones and older Safari cannot read Ogg
if (!new Audio().canPlayType('audio/ogg; codecs="vorbis"')) SONGS.reverse();
const CHARTS = 'charts.json?v=3';
fetched(CHARTS).catch(() => {}); fetched(SONGS[0]).catch(() => {});
function load() {
  return loading ||= (async () => {
    charts = JSON.parse(new TextDecoder().decode(await fetched(CHARTS)));
    const decode = async (u) => { const d = (await fetched(u)).slice(0); return new Promise((ok, no) => { ctx.decodeAudioData(d, ok, no)?.catch?.(no); }); };
    songBuffer = await decode(SONGS[0]).catch(() => decode(SONGS[1]));
    songLag = lagOf(songBuffer);
  })().catch((e) => { loading = null; throw e; });
}
// MP3 decoders put up to a tenth of a second of silence in front. Its length is found by matching a loud passage.
let songLag = 0;
function lagOf(buffer) {
  const { at, env } = charts.mark, d = buffer.getChannelData(0), step = buffer.sampleRate / 1000, level = (ms) => { let v = 0; const a = Math.floor(ms * step), b = Math.floor((ms + 1) * step); for (let i = a; i < b; i++) v += d[i] * d[i]; return Math.sqrt(v / (b - a)); };
  const e = Array.from({ length: env.length + 140 }, (_, i) => level(at - 20 + i)); let best = 0, top = -1;
  for (let k = 0; k <= 140; k++) { let ab = 0, bb = 0; for (let i = 0; i < env.length; i++) { ab += env[i] * e[i + k]; bb += e[i + k] * e[i + k]; } const c = ab / Math.sqrt(bb || 1); if (c > top) { top = c; best = k; } }
  return Math.max(0, (best - 20) / 1000);
}
function audio() {
  if (ctx) return;
  try { navigator.audioSession.type = 'playback'; } catch {} // iPhone: play with the silent switch on
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  songGain = ctx.createGain(); gunGain = ctx.createGain(); songGain.connect(ctx.destination); gunGain.connect(ctx.destination); volumes();
  noise = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
  const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function bang() { // a short crack over a low thump
  const n = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), o = ctx.createOscillator(), h = ctx.createGain();
  s.buffer = noise; s.playbackRate.value = 0.9 + Math.random() * 0.2; f.type = 'lowpass'; f.frequency.setValueAtTime(7000, n); f.frequency.exponentialRampToValueAtTime(500, n + 0.14);
  g.gain.setValueAtTime(0.9, n); g.gain.exponentialRampToValueAtTime(0.001, n + 0.16); s.connect(f).connect(g).connect(gunGain); s.start(n); s.stop(n + 0.18);
  o.frequency.setValueAtTime(170, n); o.frequency.exponentialRampToValueAtTime(48, n + 0.09); h.gain.setValueAtTime(0.8, n); h.gain.exponentialRampToValueAtTime(0.001, n + 0.13);
  o.connect(h).connect(gunGain); o.start(n); o.stop(n + 0.14);
}
// Song time as it is heard. The audio clock moves in steps, so the page's clock carries it between them.
function songTime() {
  const heard = ctx.currentTime - startAt - (ctx.outputLatency || ctx.baseLatency || 0), now = performance.now() / 1000;
  const guess = clock + (now - clockAt);
  clock = Math.abs(heard - guess) > 0.05 ? heard : guess + (heard - guess) * 0.05; clockAt = now;
  return clock;
}

// ---------- round ----------
let state = 'menu', level = 'easy', ring = null, chart = null, targets = [], tally = null, last = null;
const fingers = new Map(); // touches on the screen, in pixels
let yaw = 0, pitch = 0, firing = false, nextShot = 0, shotAt = -9, frameTick = -1, lost = 0;
const ray = new T.Vector3(), to = new T.Vector3();

async function begin(id) {
  if (state === 'loading') return;
  if (!renderer) return void ($('notice').textContent = t('noGpu'));
  audio(); ctx.resume();
  state = 'loading'; level = id; $('notice').textContent = ''; wait(true);
  const lock = grab(); // needs the click, so it cannot wait for the song
  try {
    if (!songBuffer) await load();
    await lock;
    if (!touch && document.pointerLockElement !== $('view')) touch = true; // no mouse capture here: aim with the pointer itself
    await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 1500))]);
  } catch (e) { console.error(e); state = 'menu'; document.exitPointerLock?.(); $('notice').textContent = t('failed'); $('notice').scrollIntoView({ block: 'center' }); return; } finally { wait(false); }
  start();
  if (ctx.state !== 'running') { pause(); $('pausedNote').textContent = t('silent'); }
}
async function grab() {
  if (touch) return;
  const view = $('view');
  if (!view.requestPointerLock) return;
  let silent = false; // no answer at all: asking again does not help
  const ask = (o) => new Promise((ok, no) => { const timer = setTimeout(() => ok(silent = true), 1000); Promise.resolve(view.requestPointerLock(o)).then(ok, no).finally(() => clearTimeout(timer)); });
  // raw mouse movement where the browser has it, so the sensitivity matches the game's
  for (let i = 0; i < 4 && document.pointerLockElement !== view && !silent; i++) { // browsers refuse for about a second after Esc
    if (i) await new Promise((r) => setTimeout(r, 500));
    try { await ask({ unadjustedMovement: true }); } catch (e) { if (e?.name === 'NotSupportedError') try { await ask(); } catch {} }
  }
}
function start() {
  songSource?.stop(); chart = layout(); fingers.clear(); resize(); words(); scrollTo(0, 0);
  targets = [
    ...chart.tap.times.map((born, i) => ({ id: i + 1, spawnerId: 'tap', born, hit: chart.tap.hits[i], end: born + chart.tap.life, r: chart.tap.r, at: chart.tap.pos[i] })),
    ...chart.spray.times.map((born, i) => ({ id: i + 1, spawnerId: 'spray', born, hit: chart.spray.hits[i], end: chart.spray.ends[i], r: chart.spray.r, path: chart.spray.paths[i], health: 1e6 })),
  ].sort((a, b) => a.born - b.born);
  for (const g of targets) { g.alive = false; g.gone = false; g.position = { x: 0, y: 0, z: ZONE.z }; }
  tally = null; last = { score: 0, combo: 0, best: 0 }; yaw = pitch = 0; firing = false; frameTick = -1;
  ring ||= createBeatRing(said); rest(idle.ring); nextShot = -99;
  songSource = ctx.createBufferSource(); songSource.buffer = songBuffer; songSource.connect(songGain);
  startAt = ctx.currentTime + LEAD_IN + 0.05; songSource.start(startAt, songLag);
  clock = -LEAD_IN; clockAt = performance.now() / 1000;
  $('song').textContent = charts.title; $('level').textContent = t(level)[0]; $('level').style.color = LEVELS.find((l) => l[0] === level)[1];
  paint(''); play();
}
function play() {
  if (!touch && document.pointerLockElement !== $('view')) { state = 'paused'; ctx.suspend(); $('hud').hidden = true; show('paused'); $('pausedNote').textContent = t('noLock'); return; }
  state = 'playing'; fingers.clear(); document.body.classList.add('playing'); $('menu').hidden = true; $('hud').hidden = false; ctx.resume(); clockAt = performance.now() / 1000;
}
function show(id) { for (const s of ['home', 'paused', 'result']) $(s).hidden = s !== id; $('menu').hidden = false; document.body.classList.remove('playing'); $(id).querySelector('.go')?.focus({ preventScroll: true }); }
function pause() { if (state !== 'playing') return; state = 'paused'; firing = false; ctx.suspend(); $('hud').hidden = true; show('paused'); $('pausedNote').textContent = t('pausedNote'); }
function quit() { box = null; ZONE.y = 1.7; resize(); songSource?.stop(); songSource = null; state = 'menu'; ctx.resume(); clear(); words(); show('home'); }
function rest(r) { if (!r) return; globalThis.__aimBeatNow = {}; r(scene, { tick: 0, actors: [] }, camera); } // without charts it hides its rings and stage
function clear() { targets = []; for (const b of balls) b.visible = false; rest(ring); }
$('pause').onclick = () => pause();
$('resume').onclick = async () => { ctx.resume(); await grab(); play(); };
$('restart').onclick = $('again').onclick = async () => { ctx.resume(); await grab(); await ctx.resume(); start(); };
$('quit').onclick = $('other').onclick = quit;

function said(m) { last = m; tally = m.tally; paint(m.judge); }
function paint(judge) {
  $('score').textContent = last.score.toLocaleString('en-US');
  $('word').textContent = judge ? t(judge) : ''; $('word').style.color = TONE[judge] || '';
  $('combo').textContent = last.combo > 1 ? last.combo : ''; $('comboLabel').style.visibility = last.combo > 1 ? 'visible' : 'hidden';
  if (judge && !matchMedia('(prefers-reduced-motion: reduce)').matches) for (const id of ['word', 'combo']) $(id).animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }], { duration: 130, easing: 'ease-out' });
}
function finish() {
  state = 'done'; firing = false; document.exitPointerLock?.(); $('hud').hidden = true; clear();
  const best = store.get('best', {}); const record = last.score > (best[level] || 0);
  if (record) store.set('best', { ...best, [level]: last.score });
  showResult(record); show('result');
}
function showResult(record) {
  $('resultTitle').textContent = t(record ? 'best' : 'done');
  $('finalScore').textContent = last.score.toLocaleString('en-US'); $('finalLevel').textContent = `${charts.title}, ${t(level)[0]}`;
  $('tally').replaceChildren(...[['maxCombo', last.best], ...['Perfect', 'Great', 'Good', 'Early', 'Late', 'Miss'].map((k) => [k, tally?.[k] || 0])].map(([k, v]) => {
    const row = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd');
    a.textContent = t(k); a.style.color = TONE[k] || ''; b.textContent = v; row.append(a, b); return row;
  }));
}

// ---------- input ----------
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== $('view') && !touch) pause(); });
document.addEventListener('mousemove', (e) => {
  if (state !== 'playing' || touch) return;
  const k = DEG * settings.sens * Math.PI / 180;
  yaw -= e.movementX * k; pitch = Math.max(-1.5, Math.min(1.5, pitch - e.movementY * k));
});
document.addEventListener('mousedown', (e) => { if (e.button === 0 && state === 'playing' && !touch) { const n = songTime(); firing = true; if (n >= nextShot || n < nextShot - 1) shoot(n); } });
document.addEventListener('mouseup', (e) => { if (e.button === 0) firing = false; });
// fingers: a tap shoots the target under it, a held finger sprays the target it follows
const at = (e) => ({ x: e.clientX, y: e.clientY });
$('view').addEventListener('pointerdown', (e) => {
  if (state !== 'playing' || !touch) return;
  e.preventDefault(); fingers.set(e.pointerId, at(e));
  const now = songTime() - Math.min(0.05, Math.max(0, (performance.now() - e.timeStamp) / 1000)); // when the finger landed
  const g = under(fingers.get(e.pointerId), now, () => true);
  nextShot = now + 1 / RATE; bang(); if (g) hurt(g, now);
});
document.addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) fingers.set(e.pointerId, at(e)); });
for (const k of ['pointerup', 'pointercancel']) document.addEventListener(k, (e) => fingers.delete(e.pointerId));
for (const k of ['touchstart', 'touchmove', 'contextmenu']) $('view').addEventListener(k, (e) => { if (touch && state === 'playing') e.preventDefault(); }, { passive: false });
function under(f, now, want) { // the target under a finger, the next on the beat first; a fingertip is wide, so near is enough
  let hit = null;
  for (const g of targets) {
    if (g.born > now) break;
    if (!g.alive || !want(g)) continue;
    move(g, now);
    const far = Math.hypot(innerWidth / 2 + g.position.x * flat.scale - f.x, innerHeight / 2 - (g.position.y - flat.y) * flat.scale - f.y);
    if (far <= Math.max(g.r * flat.scale * 1.35, 42) && (!hit || g.hit < hit.hit)) hit = g;
  }
  return hit;
}
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function move(g, now) { // where a target is at a time
  let x, y;
  if (g.path) {
    const u = Math.min(1, Math.max(0, (now - g.hit) / (g.end - g.hit))) * (g.path.length - 1), i = Math.min(g.path.length - 2, Math.floor(u)), w = u - i;
    x = g.path[i][0] + (g.path[i + 1][0] - g.path[i][0]) * w; y = g.path[i][1] + (g.path[i + 1][1] - g.path[i][1]) * w;
  } else [x, y] = g.at;
  g.position.x = ZONE.x + x; g.position.y = ZONE.y + y;
}
function shoot(now) {
  nextShot = now + 1 / RATE; shotAt = performance.now() / 1000; bang();
  ray.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  let hit = null, near = Infinity;
  for (const g of targets) {
    if (g.born > now) break;
    if (!g.alive) continue;
    move(g, now); to.set(g.position.x, g.position.y, g.position.z).sub(EYE);
    const along = to.dot(ray); if (along <= 0) continue;
    if (to.lengthSq() - along * along <= g.r * g.r && along < near) { near = along; hit = g; }
  }
  if (!hit) return;
  hurt(hit, now);
}
function hurt(g, now) { if (g.path) g.health -= 40; else { g.alive = false; g.gone = true; g.killedTick = Math.round(now / TICK); } }

// ---------- frame ----------
const actors = [], idle = { tap: null };
function frame() {
  requestAnimationFrame(frame);
  if (!renderer) return;
  const wall = performance.now() / 1000;
  if (state === 'playing') {
    const now = songTime();
    for (const g of targets) {
      if (g.born > now) break;
      if (!g.gone && !g.alive) g.alive = true;
      if (g.alive && now >= g.end) { g.alive = false; g.gone = true; }
      if (g.alive) move(g, now);
    }
    if (firing) for (let i = 0; i < 4 && now >= nextShot; i++) shoot(nextShot > now - 0.2 ? nextShot : now);
    if (fingers.size && now >= nextShot) for (const f of fingers.values()) {
      const g = under(f, now, (q) => q.path);
      if (g) { nextShot = Math.max(nextShot, now - 0.05) + 1 / RATE; bang(); hurt(g, now); break; }
    }
    let used = 0; actors.length = 0;
    const tick = Math.max(0, Math.floor(now / TICK));
    for (const g of targets) {
      if (g.born > now) break;
      if (g.gone && g.told) continue; // the ring has seen it end
      actors.push({ id: g.id, spawnerId: g.spawnerId, alive: g.alive, killedTick: g.killedTick, bornTick: Math.ceil(g.born / TICK), position: g.position, health: g.health });
      if (g.gone) g.told = true;
      if (g.alive) { const b = ball(used++), s = Math.min(1, 0.1 + (now - g.born) / 0.08); b.visible = true; b.position.set(g.position.x, g.position.y, g.position.z); b.scale.setScalar(g.r * s); }
    }
    for (let i = used; i < balls.length; i++) balls[i].visible = false;
    globalThis.__aimBeatNow = {
      tap: { id: 'tap', tick, times: chart.tap.times, hits: chart.tap.hits, radius: chart.tap.r, origin: ZONE, pulse: charts.pulse },
      spray: { id: 'spray', tick, times: chart.spray.times, hits: chart.spray.hits, ends: chart.spray.ends, paths: chart.spray.paths, radius: chart.spray.r, origin: ZONE },
    };
    camera.rotation.set(pitch, yaw, 0); camera.updateMatrixWorld();
    ring(scene, { tick, actors }, camera);
    $('time').textContent = `${stamp(now)} / ${stamp(charts.duration)}`; $('bar').style.transform = `scaleX(${Math.min(1, Math.max(0, now / charts.duration))})`;
    $('count').textContent = now < 0 ? Math.ceil(-now) : '';
    if (now >= charts.duration) finish();
  } else if (state !== 'paused') { // behind the menu: the empty night stage, turning slowly
    const tick = Math.floor(wall / TICK); globalThis.__aimBeatNow = { menu: { id: 'menu', tick, times: [], hits: [], radius: 0.2 } };
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) camera.rotation.set(0.05, Math.sin(wall * 0.05) * 0.25, 0);
    camera.updateMatrixWorld(); idle.ring ||= createBeatRing(() => {}); idle.ring(scene, { tick, actors: [] }, camera);
  }
  const since = wall - shotAt, kick = since < 0.12 ? 1 - since / 0.12 : 0;
  rifle.position.z = -0.62 + kick * 0.035; rifle.rotation.x = 0.03 + kick * 0.035; flash.visible = since < 0.035; flash.rotation.z = shotAt * 50 % 3;
  rifle.visible = !(touch && box);
  renderer.render(scene, camera);
}
const stamp = (v) => { v = Math.max(0, Math.min(charts.duration, v)); return `${Math.floor(v / 60)}:${String(Math.floor(v % 60)).padStart(2, '0')}`; };
resize(); words();
requestAnimationFrame(frame);
if (!renderer) $('notice').textContent = t('noGpu');
