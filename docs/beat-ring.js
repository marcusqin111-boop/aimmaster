// beat-ring-v2: rhythm game cues for a beat drill. Runs where the game runs (the worker in installed builds).
// Tap targets: a ring closes onto each one and meets it on the beat to shoot (gold: the one to shoot next, with a
// line to the one after it). Spray targets (cyan): hold fire and follow the target along its track until it ends.
// Every shot is judged and sent to the page (beat-drill.js), which shows the judgement, the score and the combo.
// It also draws the night stage around the arena, which glows on the song's beats.
import * as T from './three.module.js';

const TICK = 1 / 128, RATE = 9.75; // the Vandal's shots a second while fire is held
const WHITE = new T.Color(0xffffff), GOLD = new T.Color(0xffa600), CYAN = new T.Color(0x27d3ff);
const POINTS = { Perfect: 300, Great: 200, Good: 100, Early: 100, Late: 100 };
const COLORS = { Perfect: 0xffd166, Great: 0x5ee6ff, Good: 0xb9c2cf, Early: 0xb9c2cf, Late: 0xb9c2cf };
export function judge(off) { // seconds from the beat, negative = early
  const d = Math.abs(off);
  return d <= 0.09 ? 'Perfect' : d <= 0.18 ? 'Great' : off < 0 ? 'Early' : 'Late';
}
export function judgeSpray(share) { // share of the possible shots that hit
  return share >= 0.75 ? 'Perfect' : share >= 0.5 ? 'Great' : share >= 0.2 ? 'Good' : 'Miss';
}

// The night stage: a dark dome with a violet horizon and a few stars, brighter for a moment on every beat.
function createStage() {
  const group = new T.Group(); group.name = 'beat-stage';
  const dome = new T.SphereGeometry(46, 48, 48), pos = dome.attributes.position, colors = new Float32Array(pos.count * 3);
  const top = new T.Color(0x05050c), mid = new T.Color(0x0d0b1c), low = new T.Color(0x24163f), c = new T.Color();
  for (let i = 0; i < pos.count; i++) {
    const h = pos.getY(i) / 46; // -1..1, 0 at the horizon
    if (h > 0.3) c.copy(mid).lerp(top, Math.min(1, (h - 0.3) / 0.5)); else c.copy(low).lerp(mid, Math.min(1, Math.max(0, h) / 0.3));
    colors.set([c.r, c.g, c.b], i * 3);
  }
  dome.setAttribute('color', new T.BufferAttribute(colors, 3));
  const sky = new T.Mesh(dome, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide, fog: false, toneMapped: false }));
  sky.renderOrder = -1000; sky.frustumCulled = false;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }, stars = new Float32Array(260 * 3);
  for (let i = 0; i < 260; i++) {
    const a = rnd() * Math.PI * 2, y = 0.12 + rnd() * 0.85, r = Math.sqrt(1 - y * y);
    stars.set([Math.cos(a) * r * 44, y * 44, Math.sin(a) * r * 44], i * 3);
  }
  const points = new T.BufferGeometry(); points.setAttribute('position', new T.BufferAttribute(stars, 3));
  const field = new T.Points(points, new T.PointsMaterial({ color: 0x9aa4d8, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.7, fog: false, toneMapped: false }));
  field.renderOrder = -999; field.frustumCulled = false;
  group.add(sky, field);
  return { group, glow(k) { sky.material.color.setScalar(1 + k * 0.7); field.material.opacity = 0.55 + k * 0.45; } };
}

export function createBeatRing(send) {
  const material = () => new T.MeshBasicMaterial({ transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, toneMapped: false });
  const closing = new T.RingGeometry(0.88, 1, 72), edge = new T.RingGeometry(0.92, 1, 72);
  const mesh = (geometry) => { const m = new T.Mesh(geometry, material()); m.renderOrder = 20; m.visible = false; m.frustumCulled = false; return m; };
  const rings = Array.from({ length: 8 }, () => ({ out: mesh(closing), rim: mesh(edge) }));
  const bursts = Array.from({ length: 6 }, () => ({ mesh: mesh(closing), at: -9, r: 1 }));
  const link = mesh(new T.PlaneGeometry(1, 1)); link.renderOrder = 18;
  const arc = mesh(new T.RingGeometry(1.28, 1.5, 72, 1, Math.PI / 2, Math.PI * 2)); // time left on a spray target
  // the track a spray target follows, drawn behind it
  const tracks = [0, 1].map(() => { const m = mesh(new T.BufferGeometry()); m.material.depthTest = true; m.renderOrder = 17; return { mesh: m, of: null }; });
  const all = [...rings.flatMap((r) => [r.out, r.rim]), ...bursts.map((b) => b.mesh), link, arc, ...tracks.map((t) => t.mesh)];
  const ax = new T.Vector3(), ay = new T.Vector3(), az = new T.Vector3(), mid = new T.Vector3(), basis = new T.Matrix4();
  const eye = new T.Vector3(), live = new Map();
  let stage = null, parent = null, lastTick = -1, combo = 0, best = 0, score = 0, burst = 0, tally = null;
  const reset = () => { live.clear(); combo = best = score = 0; tally = { Perfect: 0, Great: 0, Good: 0, Early: 0, Late: 0, Miss: 0 }; for (const b of bursts) b.at = -9; };
  const place = (m, p, r, color, opacity) => { m.visible = opacity > 0.01; m.position.set(p.x, p.y, p.z); m.lookAt(eye); m.scale.setScalar(r); m.material.color.copy(color); m.material.opacity = opacity; };
  const points = (n) => Math.round(n * (1 + Math.min(combo, 50) / 50)); // up to double at a 50 combo
  const say = (name) => send({ judge: name, score, combo, best, tally: { ...tally } });

  function ribbon(track, n) { // a flat band along the path with a round end
    const w = n.r * 1.15, v = [], ix = [], P = n.path;
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l * w, ny = (b[0] - a[0]) / l * w;
      v.push(P[i][0] + nx, P[i][1] + ny, 0, P[i][0] - nx, P[i][1] - ny, 0);
      if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); }
    }
    for (const [at, from] of [[0, 1], [P.length - 1, P.length - 2]]) {
      const base = v.length / 3, dir = Math.atan2(P[at][1] - P[from][1], P[at][0] - P[from][0]);
      v.push(P[at][0], P[at][1], 0);
      for (let i = 0; i <= 14; i++) { const t = dir - Math.PI / 2 + (Math.PI * i) / 14; v.push(P[at][0] + Math.cos(t) * w, P[at][1] + Math.sin(t) * w, 0); if (i) ix.push(base, base + i, base + i + 1); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(v), 3)); g.setIndex(ix);
    track.mesh.geometry.dispose(); track.mesh.geometry = g; track.of = n;
    track.mesh.position.set(n.origin.x, n.origin.y, n.origin.z - n.r - 0.12);
  }

  return function update(scene, snap, camera) {
    // the spawners report every tick; without a fresh report this round is not a beat drill
    const charts = Object.values(globalThis.__aimBeatNow || {}).filter((c) => c.hits && Math.abs(snap.tick - c.tick) <= 64);
    if (!charts.length || !scene || !camera) { for (const m of all) m.visible = false; if (stage) stage.group.visible = false; return; }
    if (!stage) { stage = createStage(); }
    if (parent !== scene) { for (const m of [...all, stage.group]) { parent?.remove(m); scene.add(m); } parent = scene; }
    if (snap.tick < lastTick || !tally) reset();
    lastTick = snap.tick;
    camera.getWorldPosition(eye);
    const now = snap.tick * TICK, seen = new Set(), shown = [];
    for (const m of all) m.visible = false;

    const pulse = charts.find((c) => c.pulse)?.pulse;
    stage.group.visible = true; stage.group.position.set(eye.x, 0, eye.z);
    if (pulse) {
      let lo = 0, hi = pulse.length;
      while (lo < hi) { const m = (lo + hi) >> 1; if (pulse[m] <= now) lo = m + 1; else hi = m; }
      stage.glow(lo ? Math.exp(-(now - pulse[lo - 1]) * 6) : 0);
    }

    for (const a of snap.actors) {
      const chart = charts.find((c) => c.id === a.spawnerId);
      if (!chart) continue;
      const key = a.spawnerId + ':' + a.id;
      let n = live.get(key);
      if (!n) {
        if (!a.alive) continue;
        const born = a.bornTick * TICK;
        let i = 0; while (i + 1 < chart.times.length && chart.times[i + 1] <= born + 0.02) i++;
        n = { born, hit: chart.hits[i], end: chart.ends?.[i], path: chart.paths?.[i], origin: chart.origin, r: chart.radius, p: null, done: false, hp: a.health, shots: 0 };
        live.set(key, n);
      }
      seen.add(key);
      const o = a.offset;
      if (a.alive) { n.p = { x: a.position.x + (o?.x || 0), y: a.position.y + (o?.y || 0), z: a.position.z + (o?.z || 0) }; shown.push(n); }
      if (n.end) follow(n, a); else if (!a.alive) finish(n, a.killedTick >= 0 ? a.killedTick * TICK : null);
    }
    // earliest beat first; one that is already too late to score well makes way for the next
    const late = (n) => now > (n.end ?? n.hit + 0.18);
    shown.sort((a, b) => late(a) - late(b) || a.hit - b.hit);
    let track = 0;
    for (let slot = 0; slot < Math.min(shown.length, rings.length); slot++) {
      const n = shown[slot], first = slot === 0, spray = !!n.end;
      const left = Math.max(0, (n.hit - now) / Math.max(0.2, n.hit - n.born)); // 1 when it appears, 0 on the beat
      const ring = rings[slot], show = Math.min(1, (now - n.born) / 0.12), color = spray ? CYAN : first ? GOLD : WHITE, dim = first ? 1 : spray ? 0.7 : slot === 1 ? 0.55 : 0.25;
      if (spray && track < tracks.length) {
        const t = tracks[track++];
        if (t.of !== n) ribbon(t, n);
        t.mesh.visible = true; t.mesh.material.color.copy(CYAN); t.mesh.material.opacity = (first ? 0.3 : 0.16) * show;
      }
      if (spray && now >= n.hit) { // held: a steady ring that beats with each hit, and the time left around it
        const since = now - (n.last ?? -9);
        place(ring.out, n.p, n.r * (1.18 + Math.max(0, 0.12 - since) * 2), CYAN, 1);
        arc.geometry.setDrawRange(0, 6 * Math.max(0, Math.round(72 * (n.end - now) / (n.end - n.hit))));
        place(arc, n.p, n.r, WHITE, 0.85);
        continue;
      }
      place(ring.rim, n.p, n.r * 1.14, color, 0.45 * show * dim);
      place(ring.out, n.p, n.r * (1.14 + left * 2.6), color, (first ? 1 : 0.35 + 0.65 * (1 - left)) * dim * show * (now > n.hit ? Math.max(0, 1 - (now - n.hit) / 0.25) : 1));
    }
    if (shown.length > 1) { // a line from the next target to the one after it
      const [p, q] = [shown[0], shown[1]].map((n) => n.p), gap = Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z), a = shown[0].r * 1.2, b = shown[1].r * 1.2;
      if (gap > a + b + 0.05) {
        ax.set(q.x - p.x, q.y - p.y, q.z - p.z).divideScalar(gap);
        mid.set(p.x, p.y, p.z).addScaledVector(ax, (a + gap - b) / 2);
        az.copy(eye).sub(mid).normalize(); ay.crossVectors(az, ax).normalize(); az.crossVectors(ax, ay);
        link.quaternion.setFromRotationMatrix(basis.makeBasis(ax, ay, az));
        link.position.copy(mid); link.scale.set(gap - a - b, 0.035, 1);
        link.material.color.copy(GOLD); link.material.opacity = 0.75; link.visible = true;
      }
    }
    for (const [key, n] of live) if (!seen.has(key)) { if (n.end) finishSpray(n); else finish(n, null); live.delete(key); }
    for (const b of bursts) {
      const k = (now - b.at) / 0.32;
      if (k >= 0 && k < 1) place(b.mesh, b.p, b.r * (1.1 + k * 1.9), b.color, 1 - k);
    }

    function pop(n, color) { if (n.p) Object.assign(bursts[burst++ % bursts.length], { at: now, p: n.p, r: n.r, color: new T.Color(color) }); }
    function finish(n, killedAt) { // null: nobody shot it
      if (n.done) return;
      n.done = true;
      if (killedAt === null) { combo = 0; tally.Miss++; return say('Miss'); }
      const name = judge(killedAt - n.hit);
      combo++; best = Math.max(best, combo); tally[name]++;
      score += points(POINTS[name]);
      pop(n, COLORS[name]);
      say(name);
    }
    function follow(n, a) { // a spray target cannot be destroyed: every drop in its health is a hit
      if (n.done) return;
      const lost = n.hp - a.health;
      if (lost > 0) {
        n.unit = Math.min(n.unit ?? Infinity, lost);
        n.hp = a.health;
        const hits = Math.max(1, Math.round(lost / n.unit));
        if (now >= n.hit - 0.12) {
          for (let i = 0; i < hits; i++) { n.shots++; if (n.shots % 2 === 0) { combo++; best = Math.max(best, combo); } score += points(40); }
          n.last = now;
          if (n.shots % 3 === 0) pop(n, 0x27d3ff);
          say('Spray');
        }
      }
      if (!a.alive) finishSpray(n);
    }
    function finishSpray(n) {
      if (n.done) return;
      n.done = true;
      const name = judgeSpray(n.shots / Math.max(1, (n.end - n.hit) * RATE));
      tally[name]++;
      if (name === 'Miss') combo = 0;
      else { combo++; best = Math.max(best, combo); score += points(POINTS[name]); pop(n, COLORS[name]); }
      say(name);
    }
  };
}
