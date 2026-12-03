import * as THREE from "three";
import { person, sections } from "./content.js";
import { TITANS } from "./titans_data.js";
import { photoCone, placePhoto, undoPlacement, PARKED } from "./slice.js";

// =====================================================================
//  Renderer
// =====================================================================
const canvas = document.getElementById("scene");
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
} catch (e) {
  document.getElementById("fallback").style.display = "flex";
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;

const FOV = 70;
const camera = new THREE.PerspectiveCamera(FOV, innerWidth / innerHeight, 0.03, 400);
const EYE = 1.7;
const ACCENT = new THREE.Color("#58c7ff");
const VIOLET = new THREE.Color("#8b5cff");
const HOT = new THREE.Color("#ff4d6d");
const CMAP = ["#9ff7ff", "#58c7ff", "#4f7dff", "#8b5cff", "#d65cff"].map((c) => new THREE.Color(c));
const cmap = (t) => {
  const x = THREE.MathUtils.clamp(t, 0, 1) * (CMAP.length - 1), i = Math.min(Math.floor(x), CMAP.length - 2);
  return CMAP[i].clone().lerp(CMAP[i + 1], x - i);
};
const rand = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();

// wait for the web fonts so the screens render in the right typeface
await Promise.race([
  Promise.all([document.fonts.load('700 100px "Space Grotesk"'), document.fonts.load('500 40px Inter'), document.fonts.load('400 40px Inter'), document.fonts.load('600 40px Inter')]),
  new Promise((r) => setTimeout(r, 2500)),
]).catch(() => {});

// =====================================================================
//  Panel text (canvas)
// =====================================================================
const HEAD = '"Space Grotesk", "Helvetica Neue", Arial, sans-serif';
const BODY = 'Inter, "Helvetica Neue", Arial, sans-serif';
function wrap(g, text, maxW) {
  const words = text.split(" "), lines = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
function panelCanvas(d) {
  const W = 2048, H = 1280, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  const grd = g.createLinearGradient(0, 0, W, H);
  grd.addColorStop(0, "rgba(11,15,26,0.94)"); grd.addColorStop(1, "rgba(6,8,15,0.94)");
  g.fillStyle = grd; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(88,199,255,0.45)"; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4);
  const pad = 120, w = W - pad * 2;
  let y = pad + 20;
  g.fillStyle = "#58c7ff"; g.font = `600 36px ${BODY}`;
  g.fillText(d.kicker.toUpperCase(), pad, y); y += 40;
  g.fillStyle = "#eef1f7"; g.font = `700 124px ${HEAD}`;
  for (const l of wrap(g, d.title, w)) { y += 122; g.fillText(l, pad, y); }
  y += 24;
  g.fillStyle = "#8b94a8"; g.font = `500 42px ${BODY}`;
  for (const l of wrap(g, d.role, w)) { y += 54; g.fillText(l, pad, y); }
  y += 32;
  g.fillStyle = "#dfe4ee"; g.font = `500 48px ${BODY}`;
  for (const l of wrap(g, d.lede, w)) { y += 64; g.fillText(l, pad, y); }
  y += 30;
  g.font = `400 39px ${BODY}`;
  for (const b of d.bullets) {
    const ls = wrap(g, b, w - 54);
    if (y + ls.length * 52 > H - pad - 30) break;
    g.fillStyle = "#58c7ff"; g.fillRect(pad, y + 32, 24, 4);
    g.fillStyle = "#b9c1d0";
    for (const l of ls) { y += 52; g.fillText(l, pad + 54, y); }
    y += 12;
  }
  if (d.link) {
    g.fillStyle = "#58c7ff"; g.font = `600 36px ${BODY}`;
    g.fillText("↗  Click this screen to open the code on GitHub", pad, H - pad + 40);
  }
  return c;
}
function welcomeCanvas() {
  const W = 2048, H = 1280, c = document.createElement("canvas");
  c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(6,8,15,0.95)"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(88,199,255,0.45)"; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4);
  const pad = 130;
  g.fillStyle = "#58c7ff"; g.font = `600 38px ${BODY}`;
  g.fillText("WELCOME TO THE DATA HALL", pad, pad + 40);
  g.fillStyle = "#eef1f7"; g.font = `700 230px ${HEAD}`;
  g.fillText("Max", pad - 8, pad + 300);
  g.lineWidth = 5; g.strokeStyle = "#eef1f7"; g.strokeText("Monaghan", pad - 8, pad + 520);
  g.fillStyle = "#c3c9d6"; g.font = `500 48px ${BODY}`;
  let y = pad + 640;
  for (const l of wrap(g, person.intro, W - pad * 2)) { g.fillText(l, pad, y); y += 66; }
  g.fillStyle = "#8b94a8"; g.font = `500 40px ${BODY}`;
  g.fillText("Each photo is a world: step inside, follow the trail, collect the insights.", pad, H - pad + 20);
  return c;
}
function textureFrom(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
}
const clickables = []; // screens with links, any world
function makeScreen(canvasEl, w = 4.8, link = null) {
  const h = w * canvasEl.height / canvasEl.width;
  const grp = new THREE.Group();
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: textureFrom(canvasEl), toneMapped: false, transparent: true }));
  screen.userData.link = link;
  if (link) clickables.push(screen);
  grp.add(screen);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.4, h + 0.4), new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.08, depthWrite: false, toneMapped: false }));
  glow.position.z = -0.02;
  grp.add(glow);
  return grp;
}

// shared bits
function gridFloor(size, color = "rgba(88,199,255,0.18)", fine = "rgba(88,199,255,0.06)", base = "#07090f", rep = size / 2) {
  const c = document.createElement("canvas"); c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  g.strokeStyle = color; g.lineWidth = 2; g.strokeRect(0, 0, 512, 512);
  g.strokeStyle = fine; g.lineWidth = 1;
  for (let i = 64; i < 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.35, metalness: 0.6 }));
  m.rotation.x = -Math.PI / 2;
  return m;
}
const dotTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 64;
  const g = c.getContext("2d"), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.35, "rgba(255,255,255,0.8)"); r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
function stars(n, r, color = 0x9fb6ff, size = 0.6) {
  const geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = rand() * 2 - 1, th = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    pos[i * 3] = r * s * Math.cos(th); pos[i * 3 + 1] = Math.abs(r * u) * 0.9 + 5; pos[i * 3 + 2] = r * s * Math.sin(th);
  }
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ color, size, map: dotTex, transparent: true, opacity: 0.8, depthWrite: false, sizeAttenuation: true }));
}
function newWorld(bg, fog) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bg);
  scene.fog = new THREE.FogExp2(bg, fog);
  return scene;
}

// ---- Geometry merging ------------------------------------------------
// Static parts that share a material are baked into one BufferGeometry, transforms
// applied to the vertices, so a whole set of them costs a single draw call.
const _part = new THREE.Object3D();
function part(geometry, x, y, z, rx = 0, ry = 0, rz = 0, parent = null) {
  _part.position.set(x, y, z); _part.rotation.set(rx, ry, rz); _part.updateMatrix();
  const matrix = _part.matrix.clone();
  if (parent) matrix.premultiply(parent);
  return { geometry, matrix };
}
function mergeGeometries(parts) {
  const geos = parts.map(({ geometry, matrix }) => geometry.clone().applyMatrix4(matrix));
  const names = ["position", "normal", "uv"].filter((n) => geos.every((g) => g.attributes[n]));
  let vCount = 0, iCount = 0;
  for (const g of geos) { vCount += g.attributes.position.count; iCount += g.index ? g.index.count : g.attributes.position.count; }
  const arrays = Object.fromEntries(names.map((n) => [n, new Float32Array(vCount * geos[0].attributes[n].itemSize)]));
  const index = new (vCount > 65535 ? Uint32Array : Uint16Array)(iCount);
  let vo = 0, io = 0;
  for (const g of geos) {
    const c = g.attributes.position.count;
    for (const n of names) arrays[n].set(g.attributes[n].array, vo * g.attributes[n].itemSize);
    if (g.index) for (let i = 0; i < g.index.count; i++) index[io++] = g.index.array[i] + vo;
    else for (let i = 0; i < c; i++) index[io++] = vo + i;
    vo += c;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  for (const n of names) out.setAttribute(n, new THREE.BufferAttribute(arrays[n], geos[0].attributes[n].itemSize));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.computeBoundingSphere();
  return out;
}
const mergedMesh = (parts, material) => new THREE.Mesh(mergeGeometries(parts), material);

// =====================================================================
//  Worlds
// =====================================================================
// Progress through the trails, kept in this browser.
const SAVE_KEY = "mm-hall-progress-v1";
const progress = (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; } })();
progress.insights ??= []; progress.stars ??= [];
const saveProgress = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(progress)); } catch {} };

// Every world's trail runs straight ahead of the spawn; scenery keeps out of it.
const TRAIL_END = -60;
const inTrail = (x, z, halfWidth) => Math.abs(x) < halfWidth && z < 2 && z > TRAIL_END;
const worlds = {};
const S = Object.fromEntries(sections.map((s) => [s.id, s]));

// ---- The hall (hub) -------------------------------------------------
const HALL_LEN = 70, HALL_START = 8, HALL_END = HALL_START - HALL_LEN, HALL_MID = (HALL_START + HALL_END) / 2;
function buildHall() {
  const scene = newWorld(0x05070d, 0.04);
  scene.add(new THREE.HemisphereLight(0x8fb4ff, 0x05070d, 0.45));
  const f = gridFloor(16, undefined, undefined, undefined, 8);
  f.scale.set(1, HALL_LEN / 16, 1);
  f.material.map.repeat.set(8, HALL_LEN / 2);
  f.position.z = HALL_MID;
  scene.add(f);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(16, HALL_LEN), new THREE.MeshStandardMaterial({ color: 0x080a12 }));
  ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 4.4, HALL_MID); scene.add(ceil);
  const stripGeo = new THREE.BoxGeometry(0.04, 0.02, HALL_LEN);
  scene.add(mergedMesh([-5.6, -1.2, 1.2, 5.6].map((x) => part(stripGeo, x, 4.35, HALL_MID)), new THREE.MeshBasicMaterial({ color: 0x5d7aa6 })));
  // end walls
  const wallGeo = new THREE.PlaneGeometry(16, 5);
  scene.add(mergedMesh([HALL_START + 0.5, HALL_END - 0.5].map((z) => part(wallGeo, 0, 2.2, z, 0, z > 0 ? Math.PI : 0)), new THREE.MeshStandardMaterial({ color: 0x0a0d16 })));

  // racks
  const RW = 1.2, RH = 2.5, RD = 1.1, RX = 6.3, n = Math.floor(HALL_LEN / RW);
  const doorC = document.createElement("canvas"); doorC.width = 256; doorC.height = 512;
  { const g = doorC.getContext("2d"); g.fillStyle = "#121827"; g.fillRect(0, 0, 256, 512); g.fillStyle = "#0a0e18";
    for (let y = 24; y < 500; y += 10) for (let x = 20; x < 236; x += 10) g.fillRect(x, y, 6, 5);
    g.strokeStyle = "#2a3550"; g.lineWidth = 6; g.strokeRect(3, 3, 250, 506); g.fillStyle = "#3a4a6e"; g.fillRect(226, 230, 8, 52); }
  const doorTex = textureFrom(doorC);
  const racks = new THREE.InstancedMesh(new THREE.BoxGeometry(RD, RH, RW * 0.96), new THREE.MeshStandardMaterial({ color: 0x0d111c, roughness: 0.55, metalness: 0.8 }), n * 2);
  const doors = new THREE.InstancedMesh(new THREE.PlaneGeometry(RW * 0.9, RH * 0.92), new THREE.MeshStandardMaterial({ map: doorTex, emissiveMap: doorTex, emissive: 0x6f86b8, emissiveIntensity: 0.35, roughness: 0.45, metalness: 0.7 }), n * 2);
  const LP = 14, leds = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.035, 0.02), new THREE.MeshBasicMaterial({ toneMapped: false }), n * 2 * LP);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  let ri = 0, li = 0;
  for (const side of [-1, 1]) {
    q.setFromEuler(new THREE.Euler(0, -side * Math.PI / 2, 0));
    for (let i = 0; i < n; i++) {
      const z = HALL_START - i * RW - RW / 2;
      m4.makeTranslation(side * RX, RH / 2, z); racks.setMatrixAt(ri, m4);
      p.set(side * (RX - RD / 2 - 0.005), RH / 2, z); m4.compose(p, q, one); doors.setMatrixAt(ri, m4); ri++;
      for (let k = 0; k < LP; k++) {
        p.set(side * (RX - RD / 2 - 0.012), 0.3 + (k % 7) * 0.3 + rand() * 0.05, z + (k < 7 ? -0.38 : 0.34) + rand() * 0.05);
        m4.compose(p, q, one); leds.setMatrixAt(li, m4);
        leds.setColorAt(li, rand() < 0.035 ? HOT : [ACCENT, ACCENT, VIOLET, CMAP[0]][(rand() * 4) | 0]); li++;
      }
    }
  }
  scene.add(racks, doors, leds);
  const ledBase = leds.instanceColor.array.slice();

  // welcome screen
  const welcome = makeScreen(welcomeCanvas(), 4.6);
  welcome.position.set(0, 2.2, -2.5);
  scene.add(welcome);

  // pedestals for the photos, alternating sides of the aisle
  const pedestals = [];
  const order = ["tvg", "fide", "titans", "search", "hum", "education"];
  const colGeo = new THREE.CylinderGeometry(0.32, 0.4, 1.05, 32), ringGeo = new THREE.TorusGeometry(0.33, 0.012, 8, 48);
  const poolGeo = new THREE.CircleGeometry(1.4, 48), beamGeo = new THREE.CylinderGeometry(0.34, 0.34, 3.3, 32, 1, true);
  const cols = [], rings = [], pools = [], beams = [];
  order.forEach((id, i) => {
    const side = i % 2 ? 1 : -1, z = -9 - i * 8.5, x = side * 2.6;
    const ped = new THREE.Group();
    ped.position.set(x, 0, z);
    ped.lookAt(0, 0, z + 3); // face the aisle
    ped.updateMatrix();
    cols.push(part(colGeo, 0, 0.525, 0, 0, 0, 0, ped.matrix));
    rings.push(part(ringGeo, 0, 1.055, 0, Math.PI / 2, 0, 0, ped.matrix));
    pools.push(part(poolGeo, 0, 0.01, 0, -Math.PI / 2, 0, 0, ped.matrix));
    beams.push(part(beamGeo, 0, 1.05 + 1.65, 0, 0, 0, 0, ped.matrix));
    // caption, with this world's progress underneath
    const cc = document.createElement("canvas"); cc.width = 1024; cc.height = 300;
    const tex = textureFrom(cc);
    const drawCaption = () => {
      const g = cc.getContext("2d");
      g.clearRect(0, 0, cc.width, cc.height);
      g.textAlign = "center";
      g.fillStyle = "#58c7ff"; g.font = `600 44px ${BODY}`;
      g.fillText(String(i + 1).padStart(2, "0") + "  ·  " + S[id].kicker.toUpperCase(), 512, 70);
      g.fillStyle = "#eef1f7"; g.font = `700 64px ${HEAD}`;
      g.fillText(S[id].title.length > 26 ? S[id].title.slice(0, 25) + "…" : S[id].title, 512, 160);
      const n = S[id].exhibits?.length || 0, got = (S[id].exhibits || []).filter((_, k) => progress.insights.includes(`${id}:${k}`)).length;
      const star = progress.stars.includes(id), done = got === n && star;
      g.fillStyle = done ? "#5cffb0" : "#8b94a8"; g.font = `600 40px ${BODY}`;
      g.fillText(`◆ ${got}/${n} insights   ${star ? "★" : "☆"} question${done ? "   ·   complete" : ""}`, 512, 250);
      tex.needsUpdate = true;
    };
    drawCaption();
    const cap = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 0.527), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
    cap.position.set(0, 2.6, 0); ped.add(cap);
    scene.add(ped);
    pedestals.push({ id, group: ped, cap, drawCaption, base: new THREE.Vector3(x, 1.5, z) });
  });
  scene.add(
    mergedMesh(cols, new THREE.MeshStandardMaterial({ color: 0x141a28, metalness: 0.9, roughness: 0.3 })),
    mergedMesh(rings, new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false })),
    mergedMesh(pools, new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.07, depthWrite: false })),
    mergedMesh(beams, new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.035, side: THREE.DoubleSide, depthWrite: false })),
  );

  // dust
  const dn = 700, dg = new THREE.BufferGeometry(), dp = new Float32Array(dn * 3);
  for (let i = 0; i < dn; i++) { dp[i * 3] = (rand() - 0.5) * 11; dp[i * 3 + 1] = rand() * 4; dp[i * 3 + 2] = HALL_END + rand() * HALL_LEN; }
  dg.setAttribute("position", new THREE.BufferAttribute(dp, 3));
  scene.add(new THREE.Points(dg, new THREE.PointsMaterial({ color: 0x9fb6ff, size: 0.03, map: dotTex, transparent: true, opacity: 0.45, depthWrite: false })));

  return {
    id: "hall", scene, pedestals,
    spawn: { pos: new THREE.Vector3(0, EYE, 4), yaw: 0, pitch: 0 },
    clamp(v) { v.x = THREE.MathUtils.clamp(v.x, -4.9, 4.9); v.z = THREE.MathUtils.clamp(v.z, HALL_END + 1, HALL_START - 0.6); },
    update(dt, t) {
      const a = leds.instanceColor.array, cnt = a.length / 3;
      for (let k = 0; k < 140; k++) { const i = (rand() * cnt) | 0, on = rand() > 0.25 ? 1 : 0.08; a[i * 3] = ledBase[i * 3] * on; a[i * 3 + 1] = ledBase[i * 3 + 1] * on; a[i * 3 + 2] = ledBase[i * 3 + 2] * on; }
      leds.instanceColor.needsUpdate = true;
      const pa = dg.attributes.position.array;
      for (let i = 0; i < dn; i++) { pa[i * 3 + 1] += dt * 0.05; if (pa[i * 3 + 1] > 4) pa[i * 3 + 1] = 0; }
      dg.attributes.position.needsUpdate = true;
    },
  };
}

// helper: place a content screen in front of the spawn point
function addContent(world, d, dist = 6, h = 2.4, w = 5.2, xoff = 0) {
  const scr = makeScreen(panelCanvas(d), w, d.link);
  scr.position.set(xoff, h, -dist);
  world.scene.add(scr);
  return scr;
}
function stdWorld(id, bg, fog, radius) {
  return { id, scene: newWorld(bg, fog), spawn: { pos: new THREE.Vector3(0, EYE, 0), yaw: 0, pitch: 0.02 },
    clamp(v) { const r = Math.hypot(v.x, v.z); if (r > radius) { v.x *= radius / r; v.z *= radius / r; } }, update() {} };
}

// ---- TVG: the operations platform ------------------------------------
function buildTVG() {
  const w = stdWorld("tvg", 0x050913, 0.022, 26);
  const s = w.scene;
  s.add(new THREE.HemisphereLight(0x9fc4ff, 0x050913, 0.6));
  const f = gridFloor(120); s.add(f);
  s.add(stars(1500, 160));
  // the platform core: a glowing node that every bar connects to (agents ↔ MCP ↔ data)
  const core = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 2), new THREE.MeshBasicMaterial({ color: ACCENT, wireframe: true, toneMapped: false }));
  core.position.set(0, 5.5, -16); s.add(core);
  const coreGlow = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 16), new THREE.MeshBasicMaterial({ color: 0xcfefff, toneMapped: false }));
  coreGlow.position.copy(core.position); s.add(coreGlow);
  // a city of bar charts: project economics as skyline
  const N = 260, bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x0f1626, metalness: 0.7, roughness: 0.4 }), N);
  const tops = new THREE.InstancedMesh(new THREE.BoxGeometry(1.02, 0.05, 1.02), new THREE.MeshBasicMaterial({ toneMapped: false }), N);
  const m4 = new THREE.Matrix4(), linePts = [], lineCols = [];
  for (let i = 0; i < N; i++) {
    let x, z; do { x = (rand() - 0.5) * 90; z = -rand() * 80 + 20; } while (Math.hypot(x, z + 4) < 10 || inTrail(x, z, 9));
    const h = 0.6 + Math.pow(rand(), 2.2) * 14, wd = 0.6 + rand() * 1.4;
    m4.compose(new THREE.Vector3(x, h / 2, z), new THREE.Quaternion(), new THREE.Vector3(wd, h, wd)); bars.setMatrixAt(i, m4);
    m4.compose(new THREE.Vector3(x, h, z), new THREE.Quaternion(), new THREE.Vector3(wd, 1, wd)); tops.setMatrixAt(i, m4);
    const c = cmap(h / 14); tops.setColorAt(i, c);
    if (i % 3 === 0) { linePts.push(x, h, z, core.position.x, core.position.y, core.position.z); lineCols.push(c.r, c.g, c.b, 0.6, 0.85, 1); }
  }
  s.add(bars, tops);
  const lg = new THREE.BufferGeometry();
  lg.setAttribute("position", new THREE.Float32BufferAttribute(linePts, 3));
  lg.setAttribute("color", new THREE.Float32BufferAttribute(lineCols, 3));
  const links = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.25, toneMapped: false }));
  s.add(links);
  addContent(w, S.tvg, 6.5, 2.4, 5.4);
  w.update = (dt, t) => { core.rotation.y += dt * 0.3; core.rotation.x += dt * 0.12; links.material.opacity = 0.18 + 0.1 * Math.sin(t * 2); };
  return w;
}

// ---- Fide: a data centre campus at night ------------------------------
function buildFide() {
  const w = stdWorld("fide", 0x04060d, 0.012, 12);
  const s = w.scene;
  s.add(new THREE.HemisphereLight(0x7f9cd6, 0x04060d, 0.5));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x070a12, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2; s.add(ground);
  const g2 = gridFloor(60, "rgba(88,199,255,0.12)", "rgba(88,199,255,0.04)"); g2.position.y = 0.01; s.add(g2);
  s.add(stars(2500, 180, 0xcad8ff, 0.7));
  // moon
  const moon = new THREE.Mesh(new THREE.SphereGeometry(6, 32, 16), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, toneMapped: false }));
  moon.position.set(-60, 55, -150); s.add(moon);
  // data halls: long low buildings with glowing seams and rooftop chillers
  const hallMat = new THREE.MeshStandardMaterial({ color: 0x1a2336, emissive: 0x0b1428, metalness: 0.5, roughness: 0.55 });
  const seamMat = new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false });
  const chMat = new THREE.MeshStandardMaterial({ color: 0x1b2335, metalness: 0.8, roughness: 0.4 });
  const fanMat = new THREE.MeshBasicMaterial({ color: 0x2c3c5c });
  const L = 26, Wd = 12;
  const seamGeo = new THREE.BoxGeometry(0.06, 0.07, L), lampGeo = new THREE.PlaneGeometry(1.6, 0.5), chGeo = new THREE.BoxGeometry(2.4, 1.1, 2.4);
  const halls = [], seams = [], lamps = [], chillers = [], fanPos = [];
  // two rows of halls lining an avenue that runs to the horizon
  for (const side of [-1, 1]) for (let k = 0; k < 7; k++) {
    const H = 6 + (k % 3) * 1.5;
    const x = side * (16 + Wd / 2), z = -14 - k * (L + 6);
    halls.push(part(new THREE.BoxGeometry(Wd, H, L), x, H / 2, z));
    for (const yy of [1.4, H * 0.55, H - 0.4]) seams.push(part(seamGeo, x - side * (Wd / 2 + 0.02), yy, z));
    // loading-dock lights along the avenue side
    for (let d = 0; d < 5; d++) lamps.push(part(lampGeo, x - side * (Wd / 2 + 0.03), 2.6, z - L / 2 + 3 + d * 5, 0, side * -Math.PI / 2));
    for (let c = 0; c < 6; c++) {
      const cz = z - L / 2 + 2.5 + c * 4.2;
      chillers.push(part(chGeo, x, H + 0.55, cz));
      fanPos.push(new THREE.Vector3(x, H + 1.12, cz));
    }
  }
  s.add(
    mergedMesh(halls, hallMat),
    mergedMesh(seams, seamMat),
    mergedMesh(lamps, new THREE.MeshBasicMaterial({ color: 0xcfe6ff, toneMapped: false })),
    mergedMesh(chillers, chMat),
  );
  // rooftop fans spin independently, so they are instanced rather than baked
  const fans = new THREE.InstancedMesh(new THREE.CircleGeometry(0.9, 6), fanMat, fanPos.length);
  const fanAngle = new Float32Array(fanPos.length), fanEuler = new THREE.Euler(), fanQ = new THREE.Quaternion(), fanM = new THREE.Matrix4(), unit = new THREE.Vector3(1, 1, 1);
  const placeFans = () => {
    fanPos.forEach((p, i) => { if (fans.userData.parked?.has(i)) { fans.setMatrixAt(i, PARKED); return; } fanQ.setFromEuler(fanEuler.set(-Math.PI / 2, 0, fanAngle[i])); fans.setMatrixAt(i, fanM.compose(p, fanQ, unit)); });
    fans.instanceMatrix.needsUpdate = true;
  };
  placeFans(); fans.computeBoundingSphere(); s.add(fans);
  // the avenue's centre line
  const dashGeo = new THREE.PlaneGeometry(0.15, 1.6);
  s.add(mergedMesh(Array.from({ length: 60 }, (_, k) => part(dashGeo, 0, 0.02, -10 - k * 4, -Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0x3d5a86 })));
  // power: transmission towers with sagging lines bringing power to the campus
  const towerMat = new THREE.LineBasicMaterial({ color: 0x5d7aa6 });
  const towerPts = [];
  const tower = (x, z) => {
    const hgt = 18, base = 2.2, top = 0.6;
    const c = [[-base, 0, -base], [base, 0, -base], [base, 0, base], [-base, 0, base]].map(([a, y, b]) => [x + a, y, z + b]);
    const t2 = [[-top, hgt, -top], [top, hgt, -top], [top, hgt, top], [-top, hgt, top]].map(([a, y, b]) => [x + a, y, z + b]);
    for (let i = 0; i < 4; i++) { towerPts.push(...c[i], ...t2[i]); towerPts.push(...c[i], ...t2[(i + 1) % 4]); }
    towerPts.push(x - 5, hgt - 2, z, x + 5, hgt - 2, z, x - 3.5, hgt - 5, z, x + 3.5, hgt - 5, z);
  };
  const tz = [];
  for (let i = 0; i < 8; i++) { const z = 30 - i * 30; tower(52, z); tz.push(z); }
  s.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(towerPts, 3)), towerMat));
  const cable = [];
  for (let i = 0; i < tz.length - 1; i++) for (const dx of [-5, 5, -3.5, 3.5]) {
    const y0 = dx * dx > 20 ? 16 : 13;
    for (let k = 0; k < 20; k++) {
      const a = k / 20, b = (k + 1) / 20, sag = (u) => -Math.sin(u * Math.PI) * 2.2;
      cable.push(52 + dx, y0 + sag(a), tz[i] + (tz[i + 1] - tz[i]) * a, 52 + dx, y0 + sag(b), tz[i] + (tz[i + 1] - tz[i]) * b);
    }
  }
  s.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(cable, 3)), new THREE.LineBasicMaterial({ color: 0x7fa6e6, transparent: true, opacity: 0.6 })));
  // blinking aviation lights
  const beaconGeo = new THREE.SphereGeometry(0.25, 8, 8);
  const beacons = mergedMesh(tz.map((z) => part(beaconGeo, 52, 18.4, z)), new THREE.MeshBasicMaterial({ color: HOT, toneMapped: false }));
  s.add(beacons);
  addContent(w, S.fide, 7, 2.4, 5.4);
  w.update = (dt, t) => {
    for (let i = 0; i < fanAngle.length; i++) fanAngle[i] += dt * (4 + (i % 3));
    placeFans();
    beacons.visible = Math.sin(t * 3) > 0;
  };
  return w;
}

// ---- Titans: standing inside the 8,746-function galaxy ----------------
function buildTitans() {
  const w = stdWorld("titans", 0x03040a, 0.006, 30);
  const s = w.scene;
  const n = TITANS.length, golden = Math.PI * (3 - Math.sqrt(5)), R = 70;
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const r = Math.sqrt(i + 0.5) / Math.sqrt(n), th = i * golden;
    pos[i * 3] = R * r * Math.cos(th);
    pos[i * 3 + 1] = (R * r < 7 ? -3.2 : -1.2) + Math.sin(th * 3) * 0.6 * r + (rand() - 0.5) * 0.4;
    pos[i * 3 + 2] = R * r * Math.sin(th) - 6;
    const v = TITANS[i];
    const c = v === "c" ? cmap(i / n) : v === "i" ? HOT : new THREE.Color("#1f2740");
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const galaxy = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.4, map: dotTex, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.add(galaxy);
  s.add(stars(2000, 200, 0x8b9cd6, 0.5));
  // a glass platform to stand on
  const plat = new THREE.Mesh(new THREE.CircleGeometry(6, 64), new THREE.MeshBasicMaterial({ color: 0x58c7ff, transparent: true, opacity: 0.06, depthWrite: false }));
  plat.rotation.x = -Math.PI / 2; s.add(plat);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(6, 0.02, 8, 128), new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }));
  rim.rotation.x = Math.PI / 2; s.add(rim);
  const floorCol = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ visible: false }));
  floorCol.rotation.x = -Math.PI / 2; s.add(floorCol);
  addContent(w, S.titans, 5.6, 2.3, 5.0);
  // legend
  const lc = document.createElement("canvas"); lc.width = 1400; lc.height = 140;
  const g = lc.getContext("2d"); g.font = `500 46px ${BODY}`;
  [["●  proven correct", "#58c7ff"], ["●  counterexample", "#ff4d6d"], ["●  undecided", "#5a6688"]].forEach(([t, c], i) => { g.fillStyle = c; g.fillText(t, 20 + i * 460, 90); });
  const leg = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 0.42), new THREE.MeshBasicMaterial({ map: textureFrom(lc), transparent: true, toneMapped: false }));
  leg.position.set(0, 0.6, -5.4); s.add(leg);
  w.clamp = (v) => { const r = Math.hypot(v.x, v.z); if (r > 5.8) { v.x *= 5.8 / r; v.z *= 5.8 / r; } };
  w.update = (dt) => { galaxy.rotation.y += dt * 0.012; };
  return w;
}

// ---- Search: a forest of flowing streamlines ---------------------------
function buildSearch() {
  const w = stdWorld("search", 0x05060e, 0.02, 24);
  const s = w.scene;
  s.add(new THREE.HemisphereLight(0x9fb4ff, 0x05060e, 0.5));
  const f = gridFloor(120, "rgba(139,92,255,0.18)", "rgba(139,92,255,0.05)"); s.add(f);
  const field = (x, y, z) => new THREE.Vector3(Math.sin(z * 0.08) + Math.cos(y * 0.15), Math.sin(x * 0.07) * 0.5, Math.cos(x * 0.06) + Math.sin(y * 0.1));
  const pts = [], cols = [];
  for (let k = 0; k < 900; k++) {
    let p = new THREE.Vector3((rand() - 0.5) * 80, 0.5 + rand() * 14, -rand() * 80 + 15);
    if (Math.hypot(p.x, p.z) < 7 || inTrail(p.x, p.z, 8)) p.x += p.x < 0 ? -12 : 12;
    const c = rand() < 0.08 ? HOT : cmap(rand());
    for (let st = 0; st < 40; st++) {
      const d = field(p.x, p.y, p.z).normalize().multiplyScalar(0.6);
      const q2 = p.clone().add(d);
      q2.y = THREE.MathUtils.clamp(q2.y, 0.3, 16);
      pts.push(p.x, p.y, p.z, q2.x, q2.y, q2.z);
      const fade = 1 - st / 40;
      cols.push(c.r * fade, c.g * fade, c.b * fade, c.r * fade, c.g * fade, c.b * fade);
      p = q2;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  const lines = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, toneMapped: false }));
  s.add(lines);
  addContent(w, S.search, 6, 2.4, 5.2);
  w.update = (dt, t) => { lines.material.opacity = 0.7 + 0.15 * Math.sin(t * 1.5); };
  return w;
}

// ---- Hum: walking on a living sound wave -------------------------------
function buildHum() {
  const w = stdWorld("hum", 0x06050d, 0.025, 22);
  const s = w.scene;
  s.add(stars(1500, 160, 0xd0b8ff, 0.6));
  const seg = 140, size = 120;
  const geo = new THREE.PlaneGeometry(size, size, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const colors = new Float32Array(geo.attributes.position.count * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true, transparent: true, opacity: 0.7, toneMapped: false });
  const terrain = new THREE.Mesh(geo, mat);
  terrain.position.y = -0.6;
  s.add(terrain);
  const base = geo.attributes.position.array.slice();
  // a calm clearing where you stand
  const pad = new THREE.Mesh(new THREE.CircleGeometry(5, 64), new THREE.MeshBasicMaterial({ color: 0x0b0a18 }));
  pad.rotation.x = -Math.PI / 2; pad.position.y = 0.01; s.add(pad);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(5, 0.02, 8, 128), new THREE.MeshBasicMaterial({ color: VIOLET, toneMapped: false }));
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.02; s.add(rim);
  addContent(w, S.hum, 6, 2.4, 5.2);
  const c = new THREE.Color();
  w.update = (dt, t) => {
    const p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      const x = base[i], z = base[i + 2], r = Math.hypot(x, z);
      // calm where you stand and along the trail
      const amp = THREE.MathUtils.smoothstep(r, 5, 14) * (inTrail(0, z, 1) ? THREE.MathUtils.smoothstep(Math.abs(x), 6.5, 12) : 1);
      const h = (Math.sin(r * 0.35 - t * 1.6) * 1.4 + Math.sin(x * 0.18 + t * 0.9) * 0.8 + Math.cos(z * 0.21 - t * 0.7) * 0.6) * amp;
      p[i + 1] = h;
      c.copy(cmap(THREE.MathUtils.clamp((h + 2.5) / 5, 0, 1)));
      colors[i] = c.r; colors[i + 1] = c.g; colors[i + 2] = c.b;
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.color.needsUpdate = true;
  };
  return w;
}

// ---- Education: a quiet colonnade ---------------------------------------
function buildEducation() {
  const w = stdWorld("education", 0x07080f, 0.03, 18);
  const s = w.scene;
  s.add(new THREE.HemisphereLight(0xcfd8ff, 0x07080f, 0.7));
  const f = gridFloor(80, "rgba(238,241,247,0.12)", "rgba(238,241,247,0.04)", "#0a0c14"); s.add(f);
  const colMat = new THREE.MeshStandardMaterial({ color: 0x1a2030, metalness: 0.3, roughness: 0.6 });
  const colGeo = new THREE.CylinderGeometry(0.45, 0.5, 12, 24), capGeo = new THREE.BoxGeometry(1.3, 0.12, 1.3);
  const cols = [], caps = [];
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2, r = 16, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (inTrail(x, z, 6)) continue; // a gateway for the trail
    cols.push(part(colGeo, x, 6, z));
    caps.push(part(capGeo, x, 12, z));
  }
  s.add(mergedMesh(cols, colMat), mergedMesh(caps, new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false })));
  const ring = new THREE.Mesh(new THREE.TorusGeometry(16, 0.05, 8, 160), new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }));
  ring.rotation.x = Math.PI / 2; ring.position.y = 12.1; s.add(ring);
  s.add(stars(1200, 150));
  const a = addContent(w, S.education, 6.5, 2.4, 5.0, -2.8); a.rotation.y = 0.32;
  const b = addContent(w, S.earlier, 6.5, 2.4, 5.0, 2.8); b.rotation.y = -0.32;
  return w;
}

// =====================================================================
//  Build everything
// =====================================================================
const hall = buildHall();
worlds.hall = hall;
worlds.tvg = buildTVG();
worlds.fide = buildFide();
worlds.titans = buildTitans();
worlds.search = buildSearch();
worlds.hum = buildHum();
worlds.education = buildEducation();

// =====================================================================
//  The game: a trail through each world, insights to read, a question at the end
// =====================================================================
const MINT = new THREE.Color("#5cffb0");
const TOTAL_INSIGHTS = sections.reduce((n, s) => n + (s.exhibits?.length || 0), 0);
const TOTAL_STARS = sections.filter((s) => s.quiz).length;
const READ_TIME = 2.2;   // seconds of reading in range to collect an insight
const READ_RANGE = 3.4;

function cardCanvas(kicker, title, body, W = 1024, H = 640) {
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(8,11,20,0.94)"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "rgba(88,199,255,0.5)"; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4);
  const pad = 64;
  let y = pad + 24;
  g.fillStyle = "#58c7ff"; g.font = `600 28px ${BODY}`; g.fillText(kicker, pad, y);
  g.fillStyle = "#eef1f7"; g.font = `700 60px ${HEAD}`;
  for (const l of wrap(g, title, W - pad * 2)) { y += 70; g.fillText(l, pad, y); }
  if (body) {
    y += 22; g.fillStyle = "#c3c9d6"; g.font = `500 34px ${BODY}`;
    for (const l of wrap(g, body, W - pad * 2)) { y += 46; g.fillText(l, pad, y); }
  }
  return c;
}
function labelCanvas(text, sub) {
  const c = document.createElement("canvas"); c.width = 768; c.height = 200;
  const g = c.getContext("2d");
  g.fillStyle = "rgba(8,11,20,0.9)"; g.fillRect(0, 0, 768, 200);
  g.strokeStyle = "rgba(238,241,247,0.35)"; g.lineWidth = 3; g.strokeRect(2, 2, 764, 196);
  g.textAlign = "center";
  g.fillStyle = "#58c7ff"; g.font = `700 32px ${HEAD}`; g.fillText(sub, 384, 46);
  g.fillStyle = "#eef1f7"; g.font = `600 46px ${BODY}`;
  const ls = wrap(g, text, 720).slice(0, 2);
  ls.forEach((l, i) => g.fillText(l, 384, 108 + i * 52 + (ls.length === 1 ? 22 : 0)));
  return c;
}

function buildTrail(w, sec) {
  const ex = sec.exhibits || [], n = ex.length, s = w.scene;
  if (!n) return;
  const GAP = 7.5, AMP = 5.5, Y = 0.03;
  const nodes = [new THREE.Vector2(0, 0)];
  ex.forEach((_, i) => nodes.push(new THREE.Vector2((i % 2 ? 1 : -1) * AMP, -11 - i * GAP)));
  const gateZ = -11 - n * GAP - 2.5;
  nodes.push(new THREE.Vector2(0, gateZ), new THREE.Vector2(0, gateZ - 3.5));

  // the glowing path, merged into two draw calls
  const strips = [], lines = [], joints = [];
  const jointGeo = new THREE.CircleGeometry(1.15, 32).rotateX(-Math.PI / 2);
  for (let i = 0; i + 1 < nodes.length; i++) {
    const a = nodes[i], b = nodes[i + 1], len = a.distanceTo(b), yaw = Math.atan2(b.x - a.x, b.y - a.y);
    strips.push(part(new THREE.PlaneGeometry(2.3, len).rotateX(-Math.PI / 2), (a.x + b.x) / 2, Y, (a.y + b.y) / 2, 0, yaw));
    lines.push(part(new THREE.PlaneGeometry(0.06, len).rotateX(-Math.PI / 2), (a.x + b.x) / 2, Y + 0.005, (a.y + b.y) / 2, 0, yaw));
    joints.push(part(jointGeo, b.x, Y, b.y));
  }
  s.add(mergedMesh(strips.concat(joints), new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.09, depthWrite: false, toneMapped: false })));
  s.add(mergedMesh(lines, new THREE.MeshBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false })));

  // insight stations
  const ringGeo = new THREE.TorusGeometry(1.35, 0.025, 8, 64).rotateX(Math.PI / 2), rings = [];
  const stations = ex.map((e, i) => {
    const node = nodes[i + 1], side = i % 2 ? 1 : -1, id = `${sec.id}:${i}`;
    rings.push(part(ringGeo, node.x, Y + 0.01, node.y));
    const grp = new THREE.Group();
    grp.position.set(node.x, 0, node.y - 1.5);
    grp.rotation.y = -side * 0.35; // turned towards the path
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 1.75), new THREE.MeshBasicMaterial({ map: textureFrom(cardCanvas(`INSIGHT ${i + 1} OF ${n}`, e.title, e.body)), toneMapped: false }));
    panel.position.y = 2.05; grp.add(panel);
    const barBg = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.05), new THREE.MeshBasicMaterial({ color: 0x1a2235, toneMapped: false }));
    barBg.position.set(0, 1.1, 0.005); grp.add(barBg);
    const fill = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.05).translate(1.4, 0, 0), new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }));
    fill.position.set(-1.4, 1.1, 0.01); fill.scale.x = 0.0001; grp.add(fill);
    s.add(grp);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.2), new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false }));
    orb.position.set(node.x, 1.05, node.y - 0.4); s.add(orb);
    const st = { id, title: e.title, node, panel, fill, orb, read: 0, got: false };
    if (progress.insights.includes(id)) markGot(st);
    return st;
  });
  s.add(mergedMesh(rings, new THREE.MeshBasicMaterial({ color: ACCENT, toneMapped: false })));

  // the question, and three gates to walk through
  let gates = [];
  if (sec.quiz) {
    const q = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 1.6), new THREE.MeshBasicMaterial({ map: textureFrom(cardCanvas("QUESTION  ·  WALK THROUGH YOUR ANSWER", sec.quiz.q, "", 1536, 340)), toneMapped: false }));
    q.position.set(0, 5.05, gateZ - 0.4); s.add(q);
    gates = sec.quiz.options.map((opt, k) => {
      const x = (k - 1) * 3.4, mat = new THREE.MeshBasicMaterial({ color: 0x5d7aa6, toneMapped: false });
      const post = new THREE.BoxGeometry(0.16, 3.4, 0.16), top = new THREE.BoxGeometry(2.6, 0.16, 0.16);
      s.add(mergedMesh([part(post, x - 1.22, 1.7, gateZ), part(post, x + 1.22, 1.7, gateZ), part(top, x, 3.4, gateZ)], mat));
      const label = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.625), new THREE.MeshBasicMaterial({ map: textureFrom(labelCanvas(opt, "ABC"[k])), toneMapped: false }));
      label.position.set(x, 3.95, gateZ); s.add(label);
      return { x, correct: k === sec.quiz.answer, mat, flash: 0 };
    });
    if (progress.stars.includes(sec.id)) gates.forEach((g) => { if (g.correct) g.mat.color.copy(MINT); });
  }

  // you can always walk the trail, whatever the world's own bounds
  const segs = [];
  for (let i = 0; i + 1 < nodes.length; i++) segs.push([nodes[i], nodes[i + 1]]);
  const R = 3.2, own = w.clamp, o = new THREE.Vector3(), ab = new THREE.Vector2(), ap = new THREE.Vector2();
  w.clamp = (v) => {
    o.copy(v); own(o);
    if (o.x === v.x && o.z === v.z) return;
    let best = null, bestGap = Infinity;
    for (const [a, b] of segs) {
      ab.subVectors(b, a); ap.set(v.x - a.x, v.z - a.y);
      const t = THREE.MathUtils.clamp(ap.dot(ab) / ab.lengthSq(), 0, 1), cx = a.x + ab.x * t, cz = a.y + ab.y * t;
      const d = Math.hypot(v.x - cx, v.z - cz);
      if (d <= R) return;
      if (d - R < bestGap) { bestGap = d - R; best = [cx, cz, d]; }
    }
    if (Math.hypot(v.x - o.x, v.z - o.z) <= bestGap) { v.x = o.x; v.z = o.z; return; }
    const [cx, cz, d] = best;
    v.x = cx + (v.x - cx) * R / d; v.z = cz + (v.z - cz) * R / d;
  };
  w.trail = { sec, stations, gates, gateZ, lastZ: null };
}
function markGot(st) {
  st.got = true; st.read = 1;
  st.fill.scale.x = 1; st.fill.material.color.copy(MINT);
  st.orb.material.color.copy(MINT); st.orb.scale.setScalar(0.55);
}
for (const [id, w] of Object.entries(worlds)) if (id !== "hall") buildTrail(w, S[id]);

const toastEl = document.getElementById("toast"), scoreEl = document.getElementById("score");
let toastTimer = 0;
function toast(msg, ms = 2800) {
  if (!toastEl) return;
  toastEl.textContent = msg; toastEl.classList.add("on");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove("on"), ms);
}
function updateScore() {
  if (scoreEl) scoreEl.textContent = `◆ ${progress.insights.length}/${TOTAL_INSIGHTS} insights   ★ ${progress.stars.length}/${TOTAL_STARS} questions`;
}
function progressChanged() {
  saveProgress(); updateScore();
  for (const p of hall.pedestals) p.drawCaption();
  if (progress.insights.length === TOTAL_INSIGHTS && progress.stars.length === TOTAL_STARS)
    setTimeout(() => toast("You've seen everything. Thanks for exploring! Say hello on LinkedIn, or grab the CV (top right).", 7000), 3000);
}
const _toPanel = new THREE.Vector3(), _look = new THREE.Vector3(), _pp = new THREE.Vector3();
function updateTrail(dt, t) {
  const tr = active.trail;
  if (!tr) return;
  lookDir(_look);
  for (const st of tr.stations) {
    st.orb.rotation.y += dt * 1.6;
    st.orb.position.y = 1.05 + Math.sin(t * 2 + st.node.x) * 0.06;
    if (st.got) continue;
    const near = Math.hypot(camera.position.x - st.node.x, camera.position.z - st.node.y) < READ_RANGE;
    st.panel.getWorldPosition(_pp);
    const facing = near && _look.dot(_toPanel.subVectors(_pp, camera.position).normalize()) > 0.82;
    st.read = THREE.MathUtils.clamp(st.read + (facing ? dt / READ_TIME : -dt * 0.15), 0, 1);
    st.fill.scale.x = Math.max(0.0001, st.read);
    if (st.read >= 1) {
      markGot(st);
      progress.insights.push(st.id);
      const left = tr.stations.filter((s) => !s.got).length;
      toast(`◆ Insight found: ${st.title}  ·  ${left ? `${left} more on this trail` : tr.gates.length && !progress.stars.includes(tr.sec.id) ? "now answer the question at the end" : "trail complete"}`);
      flash(0.15);
      progressChanged();
    }
  }
  // walking through a gate answers the question
  const z = camera.position.z;
  if (tr.lastZ !== null && tr.lastZ > tr.gateZ && z <= tr.gateZ) {
    const g = tr.gates.find((g) => Math.abs(camera.position.x - g.x) < 1.25);
    if (g && g.correct) {
      g.mat.color.copy(MINT);
      if (!progress.stars.includes(tr.sec.id)) { progress.stars.push(tr.sec.id); progressChanged(); }
      toast("★ Correct!  Hold up the hall photo (R) to head back.", 4000);
      flash(0.35);
    } else if (g) {
      g.flash = 1;
      toast("Not quite. The answer is on one of the insights back along the trail.", 3600);
    }
  }
  tr.lastZ = z;
  for (const g of tr.gates) if (g.flash > 0) {
    g.flash = Math.max(0, g.flash - dt * 0.8);
    g.mat.color.setHex(0x5d7aa6).lerp(new THREE.Color(HOT), g.flash);
    if (g.correct && progress.stars.includes(tr.sec.id)) g.mat.color.copy(MINT);
  }
}
updateScore();

// =====================================================================
//  Polaroids: each one is a live window into its world
// =====================================================================
const RT = 512;
const PHOTO = 0.62, FRAME_W = 0.74, FRAME_H = 0.9;
function polaroidFrameCanvas(label) {
  const c = document.createElement("canvas"); c.width = 512; c.height = 622;
  const g = c.getContext("2d");
  g.fillStyle = "#f3f1ea"; g.fillRect(0, 0, 512, 622);
  g.fillStyle = "#2a2a2a"; g.font = `500 34px "Caveat", "Segoe Print", "Bradley Hand", cursive`;
  g.textAlign = "center"; g.fillText(label, 256, 585);
  return c;
}
function makePolaroid(targetWorld, label) {
  const rt = new THREE.WebGLRenderTarget(RT, RT, { colorSpace: THREE.SRGBColorSpace, samples: 4 });
  const grp = new THREE.Group();
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(FRAME_W, FRAME_H), new THREE.MeshBasicMaterial({ map: textureFrom(polaroidFrameCanvas(label)), toneMapped: false, side: THREE.DoubleSide }));
  grp.add(frame);
  const photo = new THREE.Mesh(new THREE.PlaneGeometry(PHOTO, PHOTO), new THREE.MeshBasicMaterial({ map: rt.texture, toneMapped: false }));
  photo.position.set(0, (FRAME_H - FRAME_W) / 2 + 0.002, 0.002);
  grp.add(photo);
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.03, 400);
  const sp = targetWorld.spawn;
  cam.position.copy(sp.pos);
  cam.rotation.set(sp.pitch, sp.yaw, 0, "YXZ");
  grp.userData = { world: targetWorld.id, rt, cam, photo, noSlice: true };
  return grp;
}
const labels = { tvg: "the platform I built", fide: "data centre campus", titans: "8,746 functions", search: "search, from scratch", hum: "hum me a song", education: "where I learnt it" };
const photos = hall.pedestals.map((p) => {
  const pol = makePolaroid(worlds[p.id], labels[p.id]);
  pol.position.copy(p.base);
  pol.lookAt(p.base.x * -1, 1.7, p.base.z + 3);
  pol.rotateX(-0.25);
  hall.scene.add(pol);
  pol.userData.home = { pos: pol.position.clone(), quat: pol.quaternion.clone() };
  pol.userData.pedestal = p;
  return pol;
});
// one return photo per world (shows the hall)
const returnPhoto = makePolaroid(hall, "back to the hall");
const pickTargets = photos.map((p) => p.children[0]).concat(photos.map((p) => p.children[1]));
let previewIdx = 0;
function renderPreviews() {
  // one live photo per frame keeps the cost low
  if (active === hall) {
    const list = held && held !== returnPhoto ? [held, photos[previewIdx++ % photos.length]] : [photos[previewIdx++ % photos.length]];
    for (const pol of list) {
      renderer.setRenderTarget(pol.userData.rt);
      renderer.render(worlds[pol.userData.world].scene, pol.userData.cam);
    }
  } else if (held === returnPhoto) {
    renderer.setRenderTarget(returnPhoto.userData.rt);
    renderer.render(hall.scene, returnPhoto.userData.cam);
  }
  renderer.setRenderTarget(null);
}

// =====================================================================
//  Player
// =====================================================================
let active = hall;
let yaw = 0, pitch = 0, vy = 0, onGround = true;
const vel = new THREE.Vector3();
const keys = {};
let entered = false;
let held = null; // the polaroid in hand
let transition = null;
let fromPedestal = null;

function lookDir(out = new THREE.Vector3()) {
  return out.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
}
function enterWorld(w, pose) {
  if (camera.parent) camera.parent.remove(camera);
  active = w;
  w.scene.add(camera);
  camera.position.copy(pose.pos);
  yaw = pose.yaw; pitch = pose.pitch; vy = 0; onGround = true;
  if (w.trail) w.trail.lastZ = null;
  setHud();
}

// held position in view
const HOLD = new THREE.Vector3(0.4, -0.34, -1.3);
function pickUp(pol) {
  if (held) return;
  held = pol;
  if (pol !== returnPhoto) pol.parent.remove(pol);
  camera.add(pol);
  pol.position.copy(HOLD);
  pol.quaternion.setFromEuler(new THREE.Euler(0.05, -0.18, 0.06));
  pol.scale.setScalar(1);
  setHud();
}
function putBack() {
  if (!held || transition) return;
  const pol = held;
  camera.remove(pol);
  held = null;
  if (pol !== returnPhoto) {
    hall.scene.add(pol);
    pol.position.copy(pol.userData.home.pos);
    pol.quaternion.copy(pol.userData.home.quat);
  }
  setHud();
}
function stepIn() {
  if (!held || transition) return;
  // fill the view with the photo, then swap worlds so the photo becomes the world
  const aspect = camera.aspect, tanH = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  const coverDist = (PHOTO / 2) / (tanH * Math.max(1, aspect)) * 0.97;
  const photoOffsetY = held.userData.photo.position.y;
  transition = {
    t: 0, pol: held,
    fromPos: held.position.clone(), fromQuat: held.quaternion.clone(),
    toPos: new THREE.Vector3(0, -photoOffsetY, -coverDist), toQuat: new THREE.Quaternion(),
  };
  flash(0.0);
}

// ---------- placing a photo: its world is sliced into this one ----------
// The photo camera sees a square 70° view, so at this distance the photo exactly
// covers the cone it will cut: what was in the picture lands where it appeared.
const HALF_FOV = THREE.MathUtils.degToRad(FOV / 2);
const CONE_DIST = (PHOTO / 2) / Math.tan(HALF_FOV);
const noSlice = (o) => o.isCamera || o.userData.noSlice;
function placeHeld() {
  if (!held || transition) return;
  transition = {
    t: 0, pol: held, mode: "place",
    fromPos: held.position.clone(), fromQuat: held.quaternion.clone(),
    toPos: new THREE.Vector3(0, -held.userData.photo.position.y, -CONE_DIST), toQuat: new THREE.Quaternion(),
  };
}
function finishPlace() {
  const pol = transition.pol, source = worlds[pol.userData.world];
  camera.lookAt(tmp.copy(camera.position).add(lookDir(fwd)));
  camera.updateMatrixWorld(true);
  pol.userData.cam.updateMatrixWorld(true);
  // maps the photo's world onto this one so the photo camera sits where our eye is
  const transform = new THREE.Matrix4().multiplyMatrices(camera.matrixWorld, pol.userData.cam.matrixWorld.clone().invert());
  const planes = photoCone(camera.matrixWorld, HALF_FOV, CONE_DIST);
  camera.remove(pol);
  held = null;
  if (pol !== returnPhoto) { hall.scene.add(pol); pol.position.copy(pol.userData.home.pos); pol.quaternion.copy(pol.userData.home.quat); }

  const lit = active.scene.children.some((o) => o.isLight && o.visible);
  const record = placePhoto({ scene: active.scene, source: source.scene, planes, transform, skip: noSlice });
  // lit materials from the photo need light, even in a world that had none
  if (!lit) for (const l of source.scene.children) if (l.isLight) record.group.add(l.clone());
  record.group.traverse((o) => { if (o.userData.link) clickables.push(o); });
  (active.placed ??= []).push(record);
  refreshSolids(active);
  lastSafe.copy(camera.position);
  transition = null;
  flash(0.6);
  setHud();
}
function undoPlace() {
  if (transition || !active.placed?.length) return;
  undoPlacement(active.scene, active.placed.pop());
  refreshSolids(active);
  if (!active.placed.length) { camera.position.y = EYE; vy = 0; active.clamp(camera.position); }
  else if (groundAt(camera.position) === -Infinity) respawn();
  flash(0.3);
  setHud();
}

// ---------- walking on real geometry, once a world has photos placed in it ----------
const STEP = 0.55, RADIUS = 0.3;
const solidRay = new THREE.Raycaster(), rayO = new THREE.Vector3(), rayDir = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0), hitN = new THREE.Vector3();
const lastSafe = new THREE.Vector3();
function refreshSolids(w) {
  const solids = [];
  (function walk(o) {
    if (!o.visible || noSlice(o)) return;
    if (o.isMesh && o.layers.mask !== 0 && !o.material.wireframe) solids.push(o);
    for (const c of o.children) walk(c);
  })(w.scene);
  w.solids = solids;
  // faint glows and light beams are not walls
  w.walls = solids.filter((o) => !(o.material.transparent && o.material.opacity < 0.5) && o.material.visible);
}
function groundAt(p) {
  solidRay.set(rayO.set(p.x, p.y - EYE + STEP, p.z), DOWN);
  solidRay.far = 500;
  const h = solidRay.intersectObjects(active.solids, false)[0];
  return h ? h.point.y : -Infinity;
}
function blockWalls(dt) {
  const sp = Math.hypot(vel.x, vel.z);
  if (sp < 1e-4) return;
  rayDir.set(vel.x / sp, 0, vel.z / sp);
  for (const hgt of [0.35, 1.1]) {
    solidRay.set(rayO.set(camera.position.x, camera.position.y - EYE + hgt, camera.position.z), rayDir);
    solidRay.far = sp * dt + RADIUS;
    const h = solidRay.intersectObjects(active.walls, false)[0];
    if (!h?.face) continue;
    hitN.copy(h.face.normal).transformDirection(h.object.matrixWorld);
    hitN.y = 0;
    if (hitN.lengthSq() < 1e-4) continue;
    hitN.normalize();
    if (hitN.dot(rayDir) > 0) hitN.negate();
    const into = vel.x * hitN.x + vel.z * hitN.z;
    if (into < 0) { vel.x -= hitN.x * into; vel.z -= hitN.z * into; }
  }
}
function respawn() {
  const p = groundAt(lastSafe) > -Infinity ? lastSafe : active.spawn.pos;
  camera.position.copy(p);
  vel.set(0, 0, 0); vy = 0;
}

function finishStep() {
  const pol = transition.pol;
  camera.remove(pol);
  held = null;
  if (pol === returnPhoto) {
    // back to the hall, in front of the photo we came from
    const ped = fromPedestal;
    const p = ped ? ped.base.clone() : hall.spawn.pos.clone();
    const pose = { pos: new THREE.Vector3(p.x * 0.15, EYE, p.z + 3.2), yaw: Math.atan2(-(p.x - p.x * 0.15), -(p.z - (p.z + 3.2))), pitch: -0.12 };
    enterWorld(hall, pose);
    const home = photos.find((x) => x.userData.pedestal === ped);
    if (home) { hall.scene.add(home); home.position.copy(home.userData.home.pos); home.quaternion.copy(home.userData.home.quat); }
  } else {
    fromPedestal = pol.userData.pedestal;
    hall.scene.add(pol);
    pol.position.copy(pol.userData.home.pos);
    pol.quaternion.copy(pol.userData.home.quat);
    const w = worlds[pol.userData.world];
    enterWorld(w, w.spawn);
    if (w.trail) {
      const left = w.trail.stations.filter((st) => !st.got).length, star = progress.stars.includes(w.trail.sec.id);
      toast(left || !star ? `Follow the trail: ${left ? `${left} insight${left > 1 ? "s" : ""} to read` : "all insights read"}${star ? "" : ", then a question at the end"}` : "Trail complete. Explore, or R to head back", 4200);
    }
    // the return photo shows the hall from where we'll land
    const p = fromPedestal.base;
    returnPhoto.userData.cam.position.set(p.x * 0.15, EYE, p.z + 3.2);
    returnPhoto.userData.cam.lookAt(p.x, 1.3, p.z);
  }
  transition = null;
  flash(1);
}
const flashEl = document.getElementById("flash");
function flash(strength) {
  if (!flashEl) return;
  flashEl.style.transition = "none"; flashEl.style.opacity = String(0.55 * strength);
  requestAnimationFrame(() => { flashEl.style.transition = "opacity .6s ease"; flashEl.style.opacity = "0"; });
}

// ---------- input ----------
const isTouch = matchMedia("(pointer: coarse)").matches;
const ray = new THREE.Raycaster();
const center = new THREE.Vector2(0, 0);
let aimed = null, aimedLink = null;

canvas.addEventListener("click", () => {
  if (!entered) return;
  if (!isTouch && document.pointerLockElement !== canvas) { canvas.requestPointerLock?.(); return; }
  primaryAction();
});
function primaryAction() {
  if (transition) return;
  if (held) { stepIn(); return; }
  if (aimed) { pickUp(aimed); return; }
  if (aimedLink) window.open(aimedLink, "_blank", "noopener");
}
addEventListener("mousemove", (e) => {
  if (document.pointerLockElement !== canvas) return;
  yaw -= e.movementX * 0.0022;
  pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0022, -1.45, 1.45);
});
// touch: drag to look, tap to act
let touchStart = null;
canvas.addEventListener("pointerdown", (e) => { if (isTouch) touchStart = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, moved: 0 }; });
canvas.addEventListener("pointermove", (e) => {
  if (!isTouch || !touchStart) return;
  const dx = e.clientX - touchStart.lx, dy = e.clientY - touchStart.ly;
  touchStart.moved += Math.abs(dx) + Math.abs(dy); touchStart.lx = e.clientX; touchStart.ly = e.clientY;
  yaw += dx * 0.004; pitch = THREE.MathUtils.clamp(pitch + dy * 0.004, -1.45, 1.45);
});
canvas.addEventListener("pointerup", () => { if (isTouch && touchStart && touchStart.moved < 8 && entered) primaryAction(); touchStart = null; });

addEventListener("keydown", (e) => {
  if (!entered) { if (e.key === "Enter") enter(); return; }
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (k === " ") { e.preventDefault(); jump(); }
  if (k === "e") { if (held) stepIn(); else if (aimed) pickUp(aimed); }
  if (k === "f") placeHeld();
  if (k === "q") putBack();
  if (k === "r" && active !== hall && !held) pickUp(returnPhoto);
  if (k === "z" || k === "backspace") undoPlace();
});
addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; });
function jump() { if (onGround) { vy = 5.4; onGround = false; } }

// on-screen buttons (touch)
const bind = (id, fn) => { const el = document.getElementById(id); if (el) el.addEventListener("click", (e) => { e.stopPropagation(); fn(); }); };
bind("btnJump", jump);
bind("btnPlace", placeHeld);
bind("btnUndo", undoPlace);
bind("btnBack", () => { if (active !== hall && !held) pickUp(returnPhoto); else if (held) putBack(); });
const walkBtn = document.getElementById("btnWalk");
if (walkBtn) {
  walkBtn.addEventListener("pointerdown", (e) => { e.stopPropagation(); keys["w"] = true; });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) walkBtn.addEventListener(ev, () => (keys["w"] = false));
}

// ---------- HUD ----------
const hudWhere = document.getElementById("hudT"), hudN = document.getElementById("hudN"), prompt = document.getElementById("prompt");
const names = { hall: "The data hall", tvg: "The Venture Group", fide: "Fide Partners", titans: "MSc dissertation", search: "Search engine", hum: "Which song is this?", education: "Education" };
function setHud() {
  hudN.textContent = active === hall ? "HUB" : "WORLD";
  hudWhere.textContent = names[active.id];
  updatePrompt();
}
function updatePrompt() {
  let t = "";
  const act = isTouch ? "Tap" : "Click";
  const placeKey = isTouch ? "Place" : "F", backKey = isTouch ? "Back" : "Q";
  if (transition) t = "";
  else if (held === returnPhoto) t = `${act} to step back into the hall  ·  ${placeKey} to cut the hall into this world  ·  ${backKey} to put it down`;
  else if (held) t = `${act} to step into the photo  ·  ${placeKey} to cut it into this world  ·  ${backKey} to put it back`;
  else if (aimed) t = `${act} to pick up the photo`;
  else if (aimedLink) t = `${act} to open on GitHub`;
  else if (active !== hall) t = isTouch ? "Back: return to the hall" : "R: hold up the photo of the hall to go back";
  if (!transition && !held && active.placed?.length) t = (t ? t + "  ·  " : "") + (isTouch ? "Undo: remove the last photo" : "Z: undo the last photo");
  if (prompt.textContent !== t) prompt.textContent = t;
}

function enter() {
  if (entered) return;
  entered = true;
  document.getElementById("landing").classList.add("gone");
  document.getElementById("hud").classList.add("on");
  if (!isTouch) canvas.requestPointerLock?.();
  setTimeout(() => { const h = document.getElementById("hint"); if (h) h.style.opacity = 0; }, 12000);
  setHud();
}
document.getElementById("enter").onclick = enter;
document.addEventListener("pointerlockchange", () => {
  document.body.classList.toggle("locked", document.pointerLockElement === canvas);
});

// =====================================================================
//  Loop
// =====================================================================
enterWorld(hall, hall.spawn);
const clock = new THREE.Clock();
const tmp = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3();
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  tick(dt, clock.elapsedTime);
  requestAnimationFrame(frame);
}
function tick(dt, t) {

  if (!entered) {
    camera.position.set(Math.sin(t * 0.12) * 1.2, 1.8 + Math.sin(t * 0.3) * 0.05, 7 - (Math.sin(t * 0.05) * 0.5 + 0.5) * 5);
    yaw = Math.sin(t * 0.09) * 0.16; pitch = 0.03;
  } else if (!transition) {
    // walk
    fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
    right.set(Math.cos(yaw), 0, -Math.sin(yaw));
    const f = (keys["w"] || keys["arrowup"] ? 1 : 0) - (keys["s"] || keys["arrowdown"] ? 1 : 0);
    const r = (keys["d"] || keys["arrowright"] ? 1 : 0) - (keys["a"] || keys["arrowleft"] ? 1 : 0);
    const speed = keys["shift"] ? 8 : 4.2;
    const target = tmp.copy(fwd).multiplyScalar(f).addScaledVector(right, r);
    if (target.lengthSq() > 1) target.normalize();
    target.multiplyScalar(speed);
    vel.lerp(target, onGround ? 0.18 : 0.05);
    if (active.placed?.length) {
      // a world with photos placed in it: walk on its real, sliced geometry
      blockWalls(dt);
      camera.position.addScaledVector(vel, dt);
      vy -= 14 * dt;
      camera.position.y += vy * dt;
      const g = groundAt(camera.position);
      if (vy <= 0 && camera.position.y - EYE <= g) {
        camera.position.y = g + EYE; vy = 0; onGround = true;
        lastSafe.copy(camera.position);
      } else onGround = false;
      if (camera.position.y < -40) respawn();
    } else {
      camera.position.addScaledVector(vel, dt);
      // gravity & jump
      vy -= 14 * dt;
      camera.position.y += vy * dt;
      if (camera.position.y <= EYE) { camera.position.y = EYE; vy = 0; onGround = true; }
      else onGround = false;
      active.clamp(camera.position);
    }
  }

  // what are we looking at?
  aimed = null; aimedLink = null;
  if (entered && !held && !transition) {
    ray.setFromCamera(center, camera);
    ray.far = 3.2;
    if (active === hall) {
      const hit = ray.intersectObjects(pickTargets, false)[0];
      if (hit) aimed = hit.object.parent;
    }
    ray.far = 14;
    const lk = ray.intersectObjects(clickables.filter((c) => isShownIn(c, active.scene)), false)[0];
    if (lk) aimedLink = lk.object.userData.link;
  }
  photos.forEach((p) => { const on = p === aimed; p.scale.setScalar(THREE.MathUtils.lerp(p.scale.x, on ? 1.12 : 1, 0.2)); });
  updatePrompt();

  // the step-into-photo animation
  if (transition) {
    transition.t = Math.min(1, transition.t + dt / 0.75);
    const e = ease(transition.t);
    transition.pol.position.lerpVectors(transition.fromPos, transition.toPos, e);
    transition.pol.quaternion.slerpQuaternions(transition.fromQuat, transition.toQuat, e);
    if (transition.t >= 1) (transition.mode === "place" ? finishPlace : finishStep)();
  } else if (held) {
    // gentle sway while holding
    held.position.y = HOLD.y + Math.sin(t * 1.7) * 0.008;
  }

  camera.lookAt(tmp.copy(camera.position).add(lookDir(fwd)));
  if (entered && !transition) updateTrail(dt, t);
  for (const w of Object.values(worlds)) if (w === active || active === hall) w.update(dt, t);
  renderPreviews();
  renderer.render(active.scene, camera);
}
function isShownIn(obj, scene) { if (obj.layers.mask === 0) return false; let o = obj; while (o.parent) { if (!o.visible) return false; o = o.parent; } return o === scene; }

addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

document.fonts.ready.then(() => { window.__ready = true; });
setTimeout(() => (window.__ready = true), 3000);
frame();
window.__hall = {
  enter, pickUpIndex: (i) => pickUp(photos[i]), stepIn, place: placeHeld, undo: undoPlace, back: () => pickUp(returnPhoto),
  look: (y, p) => { yaw = y; pitch = p; }, goto: (x, z) => { camera.position.set(x, EYE, z); },
  state: () => ({ world: active.id, held: held ? held.userData.world : null, placed: active.placed?.length || 0, pos: camera.position.toArray().map((v) => +v.toFixed(2)) }),
};
