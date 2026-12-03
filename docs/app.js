import * as THREE from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';
import { GROUPS, BONES, LM_AR } from './data.js';

const $ = (s) => document.querySelector(s);
const T = (en, ar) => `<span class="en">${en}</span>${ar ? `<span class="ar">${ar}</span>` : ''}`;
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} } };

// ---------- state ----------
const S = { lang: store.get('lang') || 'both', sel: null, iso: null, hidden: new Set(), lm: -1, view: null };
const meshes = {}; // id -> mesh
let manifest = [];

// ---------- three setup ----------
const canvas = $('#c'), viewEl = $('#view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.8;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 2000);
const head = new THREE.DirectionalLight(0xfff4e6, 0.9); head.position.set(0.4, 0.6, 1); camera.add(head); scene.add(camera);
scene.add(new THREE.HemisphereLight(0xffffff, 0x2a3440, 0.25));
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.12; controls.rotateSpeed = 0.9; controls.zoomSpeed = 1.1;
controls.minDistance = 2; controls.maxDistance = 400;

const COL = { bone: new THREE.Color(0xe6d6b8), sel: new THREE.Color(0x5aa9ff) };
const mat = () => new THREE.MeshStandardMaterial({ color: COL.bone.clone(), roughness: 0.72, metalness: 0, envMapIntensity: 0.9 });

let dirty = true;
const req = () => { dirty = true; };
controls.addEventListener('change', req);

// In isolate mode the card covers part of the view (right side in landscape, bottom in portrait):
// shift the projection centre into the free area and fit the bone there.
let L = { fullW: 1, fullH: 1, visW: 1, visH: 1 };
function resize() {
  const w = viewEl.clientWidth, h = viewEl.clientHeight;
  let fullW = w, fullH = h, offX = 0, offY = 0, visW = w, visH = h;
  if (S.iso && w > 900) { const p = 388; fullW = w + p; offX = p; visW = w - p; visH = h - 150; }
  else if (S.iso) { const p = Math.round(h * 0.4 + 94); fullH = h + p; offY = p; visH = h - p - 120; }
  L = { fullW, fullH, visW, visH };
  renderer.setSize(w, h, false);
  camera.aspect = fullW / fullH;
  if (offX || offY) camera.setViewOffset(fullW, fullH, offX, offY, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix(); req();
}
new ResizeObserver(resize).observe(viewEl);

// ---------- camera animation ----------
let anim = null;
function flyTo(target, pos, ms = 550) {
  anim = { t0: performance.now(), ms, p0: camera.position.clone(), q0: controls.target.clone(), p1: pos, q1: target };
}
function boxOf(list) { const b = new THREE.Box3(); list.forEach((m) => b.expandByObject(m)); return b; }
function fit(list, dir = new THREE.Vector3(0, 0, 1), ms) {
  const b = boxOf(list), c = b.getCenter(new THREE.Vector3()), r = b.getBoundingSphere(new THREE.Sphere()).radius;
  const tv = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const half = Math.min(tv * L.visH / L.fullH, tv * L.visW / L.fullH);
  const d = (r / Math.sin(Math.atan(half))) * 1.06;
  const dd = dir.clone().normalize(); if (Math.abs(dd.y) > 0.999) dd.z += 0.002; // avoid pole lock
  flyTo(c, c.clone().add(dd.normalize().multiplyScalar(d)), ms);
}

// ---------- load model ----------
async function load() {
  manifest = await (await fetch('models/upper_limb.json')).json();
  const buf = await (await fetch('models/upper_limb.bin')).arrayBuffer();
  for (const m of manifest) {
    const q = new Uint16Array(buf, m.po, m.nv * 3), pos = new Float32Array(m.nv * 3);
    for (let i = 0; i < m.nv * 3; i++) { const a = i % 3; pos[i] = m.min[a] + (q[i] / 65535) * (m.max[a] - m.min[a]); }
    const idx = m.it === 2 ? new Uint16Array(buf, m.io, m.nf * 3) : new Uint32Array(buf, m.io, m.nf * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, mat());
    mesh.userData = { id: m.id, lm: m.lm };
    meshes[m.id] = mesh; scene.add(mesh);
  }
}

// ---------- UI: sidebar ----------
function buildSide() {
  const side = $('#side');
  let html = '';
  for (const g of GROUPS) {
    html += `<div class="grp"><div class="grp-h">${T(g.en, g.ar)}</div>`;
    for (const m of manifest) {
      const b = BONES[m.id]; if (b.g !== g.id) continue;
      html += `<button class="it" data-id="${m.id}"><span class="en">${b.en}</span><small class="ar">${b.ar}</small></button>`;
    }
    html += '</div>';
  }
  html += `<div class="grp soon"><div class="grp-h">${T('Coming soon', 'قريباً')}</div>
    <div class="it">${T('Lower limb', 'الطرف السفلي')}</div><div class="it">${T('Skull', 'الجمجمة')}</div><div class="it">${T('Vertebral column', 'العمود الفقري')}</div><div class="it">${T('Thorax', 'القفص الصدري')}</div></div>`;
  side.innerHTML = html;
  side.addEventListener('click', (e) => {
    const b = e.target.closest('.it[data-id]'); if (!b) return;
    const id = b.dataset.id;
    if (S.iso) isolate(id); else { S.hidden.delete(id); applyVis(); select(id, true); }
    document.body.classList.remove('side-open');
  });
}
function syncSide() {
  document.querySelectorAll('#side .it[data-id]').forEach((el) => {
    el.classList.toggle('sel', el.dataset.id === (S.iso || S.sel));
    el.classList.toggle('hid', S.hidden.has(el.dataset.id));
  });
}
$('#search').addEventListener('input', (e) => {
  const q = e.target.value.trim().toLowerCase();
  document.querySelectorAll('#side .it[data-id]').forEach((el) => {
    const b = BONES[el.dataset.id];
    el.hidden = q && !(b.en.toLowerCase().includes(q) || b.ar.includes(q) || b.la.toLowerCase().includes(q));
  });
  document.querySelectorAll('#side .grp:not(.soon)').forEach((g) => { g.hidden = q && !g.querySelector('.it[data-id]:not([hidden])'); });
  if (q) document.body.classList.add('side-open');
});
$('#menuBtn').onclick = () => document.body.classList.toggle('side-open');

// ---------- language ----------
function setLang(l) {
  S.lang = l; store.set('lang', l);
  document.body.classList.remove('lang-both', 'lang-en', 'lang-ar'); document.body.classList.add('lang-' + l);
  document.querySelectorAll('#langSeg button').forEach((b) => b.classList.toggle('on', b.dataset.lang === l));
  updatePins(true);
}
$('#langSeg').onclick = (e) => { const b = e.target.closest('button'); if (b) setLang(b.dataset.lang); };

// ---------- selection / card ----------
function paint() {
  for (const [id, m] of Object.entries(meshes)) m.material.color.copy(id === S.sel && !S.iso ? COL.sel : COL.bone);
  req();
}
function select(id, fromList = false) {
  S.sel = id; paint(); syncSide();
  if (!id) { $('#card').hidden = true; return; }
  const b = BONES[id], m = meshes[id];
  const lms = m.userData.lm;
  $('#card').innerHTML = `
    <button class="close-x" id="cardClose">✕</button>
    <h2 class="en">${b.en}</h2><div class="arname ar">${b.ar}</div><div class="lat">${b.la}</div>
    <div class="sec">${T('Location', 'الموقع')}</div>
    <p class="en">${b.locEn}</p><p class="ar" dir="rtl">${b.locAr}</p>
    <div class="sec">${T('Articulations', 'المفاصل')}</div>
    <p class="en">${b.artEn}</p><p class="ar" dir="rtl">${b.artAr}</p>
    ${b.noteEn ? `<div class="sec">${T('Clinical / key fact', 'معلومة مهمة')}</div><p class="en">${b.noteEn}</p><p class="ar" dir="rtl">${b.noteAr}</p>` : ''}
    ${lms.length ? `<div class="sec">${T(`Key parts (${lms.length})`, 'أهم الأجزاء')}</div>
      <div class="tags">${lms.map((l, i) => `<button class="tag" data-lm="${i}"><span class="en">${l.n}</span><span class="ar">${LM_AR[l.n] || ''}</span></button>`).join('')}</div>` : ''}
    <div class="btns"><button class="btn pri" id="isoBtn">${T('⊙ Isolate', 'عزل')}</button><button class="btn" id="hideBtn">${T('Hide', 'إخفاء')}</button></div>`;
  $('#card').hidden = false; $('#card').scrollTop = 0;
  $('#cardClose').onclick = () => select(null);
  $('#isoBtn').onclick = () => isolate(id);
  $('#hideBtn').onclick = () => { S.hidden.add(id); select(null); applyVis(); };
  $('#card').querySelectorAll('[data-lm]').forEach((t) => (t.onclick = () => { isolate(id); focusLm(+t.dataset.lm); }));
  if (fromList) { const c = m.geometry.boundingSphere.center; flyTo(c.clone(), camera.position.clone().sub(controls.target).normalize().multiplyScalar(Math.max(m.geometry.boundingSphere.radius * 6, 25)).add(c)); }
}
function applyVis() {
  for (const [id, m] of Object.entries(meshes)) m.visible = S.iso ? id === S.iso : !S.hidden.has(id);
  $('#showAllBtn').hidden = !!S.iso || S.hidden.size === 0;
  syncSide(); req();
}
$('#showAllBtn').onclick = () => { S.hidden.clear(); applyVis(); };

// ---------- isolate mode ----------
const VIEWS = [
  ['ant', 'Anterior', 'أمامي', [0, 0, 1]], ['post', 'Posterior', 'خلفي', [0, 0, -1]],
  ['lat', 'Lateral', 'وحشي', [-1, 0, 0]], ['med', 'Medial', 'إنسي', [1, 0, 0]], // right limb: lateral = -X
  ['sup', 'Superior', 'علوي', [0, 1, 0]], ['inf', 'Inferior', 'سفلي', [0, -1, 0]],
];
$('#views').innerHTML = VIEWS.map(([k, en, ar]) => `<button data-v="${k}"><span class="en">${en}</span><small class="ar">${ar}</small></button>`).join('');
$('#views').onclick = (e) => { const b = e.target.closest('button'); if (b) setView(b.dataset.v); };
function setView(k) {
  S.view = k; const v = VIEWS.find((x) => x[0] === k);
  document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.dataset.v === k));
  fit([meshes[S.iso]], new THREE.Vector3(...v[3]));
}

function isolate(id) {
  S.iso = id; S.sel = id; S.lm = -1; document.body.classList.add('iso');
  applyVis(); paint();
  const b = BONES[id];
  $('#isoTitle').innerHTML = `<div class="k">${T('ISOLATED', 'معزولة')}</div><div class="n"><span class="en" style="color:var(--text)">${b.en}</span> <span class="ar">${b.ar}</span></div>`;
  $('#isoTitle').hidden = false; $('#views').hidden = false; $('#backBtn').hidden = false; $('#hint').hidden = true;
  resize(); buildPins(); isoCard(); setView('ant');
}
function exitIso() {
  const id = S.iso; S.iso = null; S.lm = -1; document.body.classList.remove('iso');
  $('#isoTitle').hidden = true; $('#views').hidden = true; $('#backBtn').hidden = true; $('#hint').hidden = false;
  $('#pins').innerHTML = ''; pins = [];
  resize(); applyVis(); select(id); fit(Object.values(meshes).filter((m) => m.visible), new THREE.Vector3(0, 0, 1));
}
$('#backBtn').onclick = exitIso;

function isoCard() {
  const id = S.iso, b = BONES[id], lms = meshes[id].userData.lm;
  $('#card').innerHTML = `
    <div class="sec" style="margin-top:0">${T('Landmarks — tap to locate', 'المعالم — اضغط لتشوف مكانها')}</div>
    ${lms.length ? lms.map((l, i) => `<button class="lm" data-i="${i}"><span class="num">${i + 1}</span><span class="t en">${l.n}</span><span class="ar">${LM_AR[l.n] || ''}</span></button>`).join('')
      : `<p class="en" style="color:var(--muted)">No labelled landmarks for this bone yet.</p><p class="ar" dir="rtl" style="color:var(--muted)">ماكو معالم مؤشّرة لهذا العظم بعد.</p>`}
    <div class="sec">${T('Location', 'الموقع')}</div><p class="en">${b.locEn}</p><p class="ar" dir="rtl">${b.locAr}</p>
    <div class="sec">${T('Articulations', 'المفاصل')}</div><p class="en">${b.artEn}</p><p class="ar" dir="rtl">${b.artAr}</p>`;
  $('#card').hidden = false; $('#card').scrollTop = 0;
  $('#card').querySelectorAll('.lm').forEach((el) => (el.onclick = () => focusLm(+el.dataset.i)));
}

// ---------- landmark pins ----------
let pins = [];
function buildPins() {
  const lms = meshes[S.iso].userData.lm;
  $('#pins').innerHTML = lms.map((l, i) => `<div class="pin" data-i="${i}">${i + 1}</div>`).join('') + '<div class="pin-label" id="pinLabel" hidden></div>';
  pins = lms.map((l, i) => ({ p: new THREE.Vector3(...l.p), el: $('#pins').children[i] }));
  pins.forEach((pn, i) => pn.el.addEventListener('click', () => focusLm(i, false)));
  req();
}
function focusLm(i, move = true) {
  S.lm = i;
  document.querySelectorAll('#card .lm').forEach((el) => el.classList.toggle('on', +el.dataset.i === i));
  const row = $(`#card .lm[data-i="${i}"]`); if (row) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  if (move) {
    const m = meshes[S.iso], c = m.geometry.boundingSphere.center, p = pins[i].p;
    // look at the landmark from outside the bone along its surface normal
    const n = nearestNormal(m, p) || p.clone().sub(c).normalize();
    const d = camera.position.distanceTo(controls.target) * 0.75;
    const tgt = c.clone().lerp(p, 0.6);
    flyTo(tgt, tgt.clone().add(n.multiplyScalar(d)));
    S.view = null; document.querySelectorAll('#views button').forEach((b) => b.classList.remove('on'));
  }
  updatePins(true);
}
function nearestNormal(m, p) {
  const pos = m.geometry.attributes.position, nor = m.geometry.attributes.normal; let best = -1, bd = Infinity;
  for (let i = 0; i < pos.count; i++) { const dx = pos.getX(i) - p.x, dy = pos.getY(i) - p.y, dz = pos.getZ(i) - p.z, d = dx * dx + dy * dy + dz * dz; if (d < bd) { bd = d; best = i; } }
  if (best < 0) return null;
  // average normals in a small neighbourhood for stability
  const r2 = Math.max(bd, 0.25), acc = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) { const dx = pos.getX(i) - p.x, dy = pos.getY(i) - p.y, dz = pos.getZ(i) - p.z; if (dx * dx + dy * dy + dz * dz < r2 * 4) acc.add(new THREE.Vector3(nor.getX(i), nor.getY(i), nor.getZ(i))); }
  return acc.lengthSq() > 0 ? acc.normalize() : null;
}
const ray = new THREE.Raycaster(), v3 = new THREE.Vector3();
function updatePins(force) {
  if (!S.iso || !pins.length) return;
  const w = viewEl.clientWidth, h = viewEl.clientHeight, m = meshes[S.iso];
  const tol = m.geometry.boundingSphere.radius * 0.03;
  pins.forEach((pn, i) => {
    v3.copy(pn.p).project(camera);
    const x = (v3.x * 0.5 + 0.5) * w, y = (-v3.y * 0.5 + 0.5) * h;
    pn.el.style.left = x + 'px'; pn.el.style.top = y + 'px';
    const dir = pn.p.clone().sub(camera.position), dist = dir.length();
    ray.set(camera.position, dir.normalize()); ray.far = dist + tol;
    const hit = ray.intersectObject(m, false)[0];
    pn.back = hit && hit.distance < dist - tol;
    pn.el.classList.toggle('back', !!pn.back);
    pn.el.classList.toggle('on', i === S.lm);
    pn.x = x; pn.y = y;
  });
  const lab = $('#pinLabel');
  if (S.lm >= 0 && pins[S.lm]) {
    const l = meshes[S.iso].userData.lm[S.lm];
    lab.innerHTML = `<span class="en">${l.n}</span> <span class="ar">${LM_AR[l.n] || ''}</span>`;
    lab.style.left = pins[S.lm].x + 'px'; lab.style.top = pins[S.lm].y + 'px'; lab.hidden = false;
  } else lab.hidden = true;
}

// ---------- tap to select ----------
// Fingers are fat: if the exact point misses, try a ring of nearby points and take the closest hit.
function pick(cx, cy) {
  const r = canvas.getBoundingClientRect(), vis = Object.values(meshes).filter((m) => m.visible);
  const at = (x, y) => {
    ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), camera); ray.far = Infinity;
    return ray.intersectObjects(vis, false)[0];
  };
  let h = at(cx, cy); if (h) return h;
  for (const rad of [8, 16]) for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2; h = at(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad); if (h) return h;
  }
  return null;
}
let down = null;
canvas.addEventListener('pointerdown', (e) => { if (e.isPrimary) down = { x: e.clientX, y: e.clientY, t: performance.now(), n: 1 }; else if (down) down.n++; });
canvas.addEventListener('pointerup', (e) => {
  if (!down || !e.isPrimary) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y), dt = performance.now() - down.t, multi = down.n > 1; down = null;
  if (moved > 8 || dt > 500 || multi) return;
  const hit = pick(e.clientX, e.clientY);
  if (S.iso) {
    if (!hit) return;
    // tap on isolated bone: pick nearest landmark to tap point
    let bi = -1, bd = Infinity; pins.forEach((pn, i) => { const d = pn.p.distanceTo(hit.point); if (d < bd) { bd = d; bi = i; } });
    if (bi >= 0 && bd < meshes[S.iso].geometry.boundingSphere.radius * 0.25) focusLm(bi, false);
    return;
  }
  document.body.classList.remove('side-open');
  select(hit ? hit.object.userData.id : null);
});

$('#resetBtn').onclick = () => { if (S.iso) setView('ant'); else fit(Object.values(meshes).filter((m) => m.visible), new THREE.Vector3(0, 0, 1)); };
$('#aboutBtn').onclick = () => ($('#about').hidden = false);
$('#aboutClose').onclick = () => ($('#about').hidden = true);

// ---------- loop ----------
function loop(now) {
  requestAnimationFrame(loop);
  if (anim) {
    let k = Math.min(1, (now - anim.t0) / anim.ms); k = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
    camera.position.lerpVectors(anim.p0, anim.p1, k); controls.target.lerpVectors(anim.q0, anim.q1, k);
    if (k >= 1) anim = null; dirty = true;
  }
  controls.update();
  if (dirty) { dirty = false; renderer.render(scene, camera); updatePins(); }
}

// ---------- start ----------
window.__ana = { meshes, camera, THREE };
(async () => {
  setLang(S.lang);
  try { await load(); } catch (err) { $('#loading').innerHTML = `<div>Failed to load model: ${err.message}</div>`; return; }
  buildSide(); resize();
  const all = Object.values(meshes);
  const b = boxOf(all), c = b.getCenter(new THREE.Vector3());
  camera.position.set(c.x, c.y, c.z + 200); controls.target.copy(c);
  fit(all, new THREE.Vector3(0, 0, 1), 1);
  $('#loading').hidden = true;
  requestAnimationFrame(loop);
})();
