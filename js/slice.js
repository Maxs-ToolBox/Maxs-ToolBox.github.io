// Photo placement by real mesh slicing.
//
// A placed photo defines a view cone: the four edge planes of the photo camera plus
// the plane of the photo itself. Everything in the current world inside that cone is
// cut away, and everything in the photo's world inside it is carried over, with every
// triangle, line and point clipped exactly against the cone. The result is ordinary
// geometry: it renders, it can be raycast against, and it can be sliced again.
import * as THREE from "three";

// Instances of an InstancedMesh that have been cut away are parked here, out of view
// and out of reach of raycasts, so the live (animated) instances keep working.
export const PARKED = new THREE.Matrix4().compose(new THREE.Vector3(0, -1e5, 0), new THREE.Quaternion(), new THREE.Vector3(1e-4, 1e-4, 1e-4));

const EPS = 1e-6;

// The cone of a camera with a square view of 2·halfAngle, starting `near` in front
// of it. Plane normals point into the cone: inside means distance >= 0 for all planes.
export function photoCone(cameraMatrixWorld, halfAngle, near) {
  const t = Math.tan(halfAngle);
  return [
    new THREE.Plane(new THREE.Vector3(-1, 0, -t).normalize(), 0),
    new THREE.Plane(new THREE.Vector3(1, 0, -t).normalize(), 0),
    new THREE.Plane(new THREE.Vector3(0, -1, -t).normalize(), 0),
    new THREE.Plane(new THREE.Vector3(0, 1, -t).normalize(), 0),
    new THREE.Plane(new THREE.Vector3(0, 0, -1), -near),
  ].map((p) => p.applyMatrix4(cameraMatrixWorld));
}

// ---- classification ---------------------------------------------------
const _sphere = new THREE.Sphere();
// -1 entirely outside the cone, 1 entirely inside, 0 straddles it
function classify(geometry, matrix, planes) {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  _sphere.copy(geometry.boundingSphere).applyMatrix4(matrix);
  let inside = true;
  for (const p of planes) {
    const d = p.distanceToPoint(_sphere.center);
    if (d < -_sphere.radius) return -1;
    if (d < _sphere.radius) inside = false;
  }
  return inside ? 1 : 0;
}

// ---- vertices ---------------------------------------------------------
// A vertex is a flat array: position (3), then normal (3), uv (2), color (3) when present.
function layoutOf(geometry, withColor) {
  const a = geometry.attributes, L = [{ name: "position", size: 3 }];
  if (a.normal) L.push({ name: "normal", size: 3 });
  if (a.uv) L.push({ name: "uv", size: 2 });
  if (a.color || withColor) L.push({ name: "color", size: 3 });
  let o = 0;
  for (const e of L) { e.offset = o; o += e.size; }
  L.stride = o;
  return L;
}

const _v = new THREE.Vector3(), _n = new THREE.Vector3(), _nm = new THREE.Matrix3();
// Read every vertex of a geometry into world space, in draw order (index expanded).
function readVertices(geometry, matrix, layout, tint) {
  const a = geometry.attributes, idx = geometry.index, count = idx ? idx.count : a.position.count;
  _nm.getNormalMatrix(matrix);
  const verts = new Array(count), cache = new Map();
  for (let k = 0; k < count; k++) {
    const i = idx ? idx.getX(k) : k;
    let v = cache.get(i);
    if (!v) {
      v = new Float64Array(layout.stride);
      for (const e of layout) {
        if (e.name === "position") { _v.fromBufferAttribute(a.position, i).applyMatrix4(matrix); v[0] = _v.x; v[1] = _v.y; v[2] = _v.z; }
        else if (e.name === "normal") { _n.fromBufferAttribute(a.normal, i).applyMatrix3(_nm).normalize(); v[e.offset] = _n.x; v[e.offset + 1] = _n.y; v[e.offset + 2] = _n.z; }
        else if (e.name === "uv") { v[e.offset] = a.uv.getX(i); v[e.offset + 1] = a.uv.getY(i); }
        else if (e.name === "color") {
          const c = a.color;
          v[e.offset] = (c ? c.getX(i) : 1) * (tint ? tint.r : 1);
          v[e.offset + 1] = (c ? c.getY(i) : 1) * (tint ? tint.g : 1);
          v[e.offset + 2] = (c ? c.getZ(i) : 1) * (tint ? tint.b : 1);
        }
      }
      cache.set(i, v);
    }
    verts[k] = v;
  }
  return verts;
}

const dist = (plane, v) => plane.normal.x * v[0] + plane.normal.y * v[1] + plane.normal.z * v[2] + plane.constant;
function lerpVertex(a, b, t) {
  const out = new Float64Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = a[i] + (b[i] - a[i]) * t;
  return out;
}

// Sutherland–Hodgman: the part of a convex polygon on one side of a plane.
// side = 1 keeps the inside (d >= 0), side = -1 keeps the outside.
function clipPolygon(poly, plane, side) {
  const out = [], n = poly.length;
  for (let i = 0; i < n; i++) {
    const a = poly[i], b = poly[(i + 1) % n];
    const da = dist(plane, a) * side, db = dist(plane, b) * side;
    if (da >= -EPS) out.push(a);
    if ((da > EPS && db < -EPS) || (da < -EPS && db > EPS)) out.push(lerpVertex(a, b, da / (da - db)));
  }
  return out;
}
// The part of a segment on one side of a plane, or null.
function clipSegment(a, b, plane, side) {
  const da = dist(plane, a) * side, db = dist(plane, b) * side;
  if (da < -EPS && db < -EPS) return null;
  if (da >= -EPS && db >= -EPS) return [a, b];
  const m = lerpVertex(a, b, da / (da - db));
  return da >= -EPS ? [a, m] : [m, b];
}

// Pieces of a primitive inside the cone (one piece at most, the cone is convex).
function insidePieces(prim, planes, clip) {
  let p = prim;
  for (const pl of planes) { p = clip(p, pl, 1); if (!p || p.length < 2) return []; }
  return [p];
}
// Pieces outside the cone: peel off what lies outside each plane in turn; whatever
// survives every plane is inside the cone and is dropped.
function outsidePieces(prim, planes, clip) {
  const out = [];
  let rest = prim;
  for (const pl of planes) {
    const o = clip(rest, pl, -1);
    if (o && o.length >= 2) out.push(o);
    rest = clip(rest, pl, 1);
    if (!rest || rest.length < 2) break;
  }
  return out;
}

// ---- building output --------------------------------------------------
class Builder {
  constructor(layout) { this.layout = layout; this.data = Object.fromEntries(layout.map((e) => [e.name, []])); this.count = 0; }
  push(v) {
    for (const e of this.layout) {
      const arr = this.data[e.name];
      if (e.name === "normal") {
        const x = v[e.offset], y = v[e.offset + 1], z = v[e.offset + 2], l = Math.hypot(x, y, z) || 1;
        arr.push(x / l, y / l, z / l);
      } else for (let i = 0; i < e.size; i++) arr.push(v[e.offset + i]);
    }
    this.count++;
  }
  polygon(poly) { for (let i = 1; i + 1 < poly.length; i++) { this.push(poly[0]); this.push(poly[i]); this.push(poly[i + 1]); } }
  geometry() {
    if (!this.count) return null;
    const g = new THREE.BufferGeometry();
    for (const e of this.layout) g.setAttribute(e.name, new THREE.Float32BufferAttribute(this.data[e.name], e.size));
    g.computeBoundingSphere();
    return g;
  }
}

// One piece of one object (or one instance), clipped to inside or outside the cone.
function slicePiece(obj, geometry, matrix, planes, keepInside, builder, tint) {
  const verts = readVertices(geometry, matrix, builder.layout, tint);
  const pieces = keepInside ? insidePieces : outsidePieces;
  if (obj.isPoints) {
    for (const v of verts) if (planes.every((p) => dist(p, v) >= 0) === keepInside) builder.push(v);
  } else if (obj.isLineSegments) {
    for (let i = 0; i + 1 < verts.length; i += 2)
      for (const s of pieces([verts[i], verts[i + 1]], planes, (s, pl, side) => clipSegment(s[0], s[1], pl, side))) { builder.push(s[0]); builder.push(s[1]); }
  } else {
    for (let i = 0; i + 2 < verts.length; i += 3)
      for (const poly of pieces([verts[i], verts[i + 1], verts[i + 2]], planes, clipPolygon)) if (poly.length >= 3) builder.polygon(poly);
  }
}

const tintedMaterials = new WeakMap();
function materialFor(obj, addsColor) {
  if (!addsColor || obj.material.vertexColors) return obj.material;
  let m = tintedMaterials.get(obj.material);
  if (!m) { m = obj.material.clone(); m.vertexColors = true; tintedMaterials.set(obj.material, m); }
  return m;
}

function makeObject(obj, geometry, material, keepInside) {
  const o = obj.isPoints ? new THREE.Points(geometry, material) : obj.isLineSegments ? new THREE.LineSegments(geometry, material) : new THREE.Mesh(geometry, material);
  o.userData = { link: obj.userData.link, sliced: keepInside ? "from photo" : "kept" };
  o.renderOrder = obj.renderOrder;
  return o;
}

// Every drawable leaf of a scene that is currently shown, skipping excluded subtrees.
export function drawables(scene, skip) {
  const out = [];
  (function walk(o) {
    if (!o.visible || o.layers.mask === 0 || skip(o)) return;
    if ((o.isMesh || o.isPoints || o.isLineSegments) && o.geometry?.attributes.position && !Array.isArray(o.material)) out.push(o);
    for (const c of o.children) walk(c);
  })(scene);
  return out;
}

const _im = new THREE.Matrix4(), _wm = new THREE.Matrix4(), _c = new THREE.Color();

// Slice one object. keepInside = true keeps what is inside the cone (the photo's
// world, moved by `transform`); false keeps what is outside it (the current world).
// Returns { object, hide, park } describing what to add and what to take away.
function sliceObject(obj, planes, keepInside, transform) {
  const base = transform ? _wm.multiplyMatrices(transform, obj.matrixWorld) : _wm.copy(obj.matrixWorld);
  const result = { object: null, hide: false, park: [] };

  if (obj.isInstancedMesh) {
    const hasTint = !!obj.instanceColor, layout = layoutOf(obj.geometry, hasTint), b = new Builder(layout);
    for (let i = 0; i < obj.count; i++) {
      obj.getMatrixAt(i, _im);
      if (_im.equals(PARKED)) continue;
      const m = new THREE.Matrix4().multiplyMatrices(base, _im);
      const c = classify(obj.geometry, m, planes);
      if (hasTint) obj.getColorAt(i, _c);
      if (keepInside) { if (c >= 0) slicePiece(obj, obj.geometry, m, planes, true, b, hasTint ? _c : null); }
      else if (c >= 0) { result.park.push(i); if (c === 0) slicePiece(obj, obj.geometry, m, planes, false, b, hasTint ? _c : null); }
    }
    const g = b.geometry();
    if (g) result.object = makeObject(obj, g, materialFor(obj, hasTint && !obj.geometry.attributes.color), keepInside);
    return result;
  }

  const c = classify(obj.geometry, base, planes);
  // entirely outside: the current world keeps it untouched, and nothing comes from the photo
  if (c < 0) return result;
  if (!keepInside) { result.hide = true; if (c === 1) return result; } // entirely inside: just cut away
  const b = new Builder(layoutOf(obj.geometry, false));
  slicePiece(obj, obj.geometry, base, planes, keepInside, b, null);
  const g = b.geometry();
  if (g) result.object = makeObject(obj, g, obj.material, keepInside);
  return result;
}

// Cut the cone out of `scene`, and carry the part of `source` inside the photo
// camera's view into it. `transform` maps the source world onto the current one.
// Returns a record that `undoPlacement` reverses.
export function placePhoto({ scene, source, planes, transform, skip }) {
  scene.updateMatrixWorld(true);
  source.updateMatrixWorld(true);
  const record = { group: new THREE.Group(), hidden: [], parked: [], planes };
  record.group.name = "placed photo";

  for (const obj of drawables(scene, skip)) {
    const r = sliceObject(obj, planes, false, null);
    // hidden by layer, not visibility, so animations that blink objects cannot bring it back
    if (r.hide) { record.hidden.push([obj, obj.layers.mask]); obj.layers.mask = 0; }
    if (r.park.length) {
      const saved = r.park.map((i) => { const m = new THREE.Matrix4(); obj.getMatrixAt(i, m); obj.setMatrixAt(i, PARKED); return [i, m]; });
      obj.instanceMatrix.needsUpdate = true;
      (obj.userData.parked ??= new Set()); for (const [i] of saved) obj.userData.parked.add(i);
      record.parked.push({ obj, saved });
    }
    if (r.object) record.group.add(r.object);
  }
  for (const obj of drawables(source, skip)) {
    const r = sliceObject(obj, planes, true, transform);
    if (r.object) record.group.add(r.object);
  }
  scene.add(record.group);
  return record;
}

export function undoPlacement(scene, record) {
  scene.remove(record.group);
  record.group.traverse((o) => o.geometry?.dispose());
  for (const [o, mask] of record.hidden) o.layers.mask = mask;
  for (const { obj, saved } of record.parked) {
    for (const [i, m] of saved) { obj.setMatrixAt(i, m); obj.userData.parked.delete(i); }
    obj.instanceMatrix.needsUpdate = true;
  }
}
