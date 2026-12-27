import {
  Box3,
  Raycaster,
  Vector3,
} from "three";
import { MeshBVH, acceleratedRaycast } from "three-mesh-bvh";

const EPS = 1e-5;
const _raycaster = new Raycaster();
const _origin = new Vector3();
const _direction = new Vector3();
const _normal = new Vector3();

export function pointInPolygon(x, z, polygon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i], b = polygon[j];
    if ((a.z > z) !== (b.z > z) && x < ((b.x - a.x) * (z - a.z)) / (b.z - a.z) + a.x) inside = !inside;
  }
  return inside;
}

export function closestPointOnSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz || 1)));
  return { x: ax + dx * t, z: az + dz * t, t };
}

export function circlePolygonPenetration(x, z, radius, polygon) {
  let nearest = null;
  for (let i = 0; i < polygon.length; i++) {
    const a = polygon[i], b = polygon[(i + 1) % polygon.length];
    const q = closestPointOnSegment(x, z, a.x, a.z, b.x, b.z);
    const dx = x - q.x, dz = z - q.z, d2 = dx * dx + dz * dz;
    if (!nearest || d2 < nearest.d2) nearest = { ...q, dx, dz, d2, a, b };
  }
  if (!nearest) return null;
  const inside = pointInPolygon(x, z, polygon);
  if (!inside && nearest.d2 >= radius * radius) return null;
  let distance = Math.sqrt(nearest.d2);
  let nx, nz;
  if (distance > EPS) {
    nx = nearest.dx / distance;
    nz = nearest.dz / distance;
    if (inside) { nx = -nx; nz = -nz; }
  } else {
    const ex = nearest.b.x - nearest.a.x, ez = nearest.b.z - nearest.a.z;
    const length = Math.hypot(ex, ez) || 1;
    nx = -ez / length;
    nz = ex / length;
    const test = { x: x + nx * 0.02, z: z + nz * 0.02 };
    if (pointInPolygon(test.x, test.z, polygon)) { nx = -nx; nz = -nz; }
    distance = 0;
  }
  const depth = inside ? radius + distance : radius - distance;
  return { x: nx * depth, z: nz * depth, nx, nz, depth };
}

export function resolveCirclePolygons(position, radius, polygons, passes = 3) {
  const out = { x: position.x, z: position.z, hit: false, nx: 0, nz: 0 };
  for (let pass = 0; pass < passes; pass++) {
    let moved = false;
    for (const polygon of polygons) {
      const p = circlePolygonPenetration(out.x, out.z, radius, polygon);
      if (!p) continue;
      out.x += p.x + p.nx * EPS;
      out.z += p.z + p.nz * EPS;
      out.nx += p.nx;
      out.nz += p.nz;
      out.hit = moved = true;
    }
    if (!moved) break;
  }
  return out;
}

function segmentIntersection(a, b, c, d) {
  const rx = b.x - a.x, rz = b.z - a.z, sx = d.x - c.x, sz = d.z - c.z;
  const den = rx * sz - rz * sx;
  if (Math.abs(den) < EPS) return null;
  const qx = c.x - a.x, qz = c.z - a.z;
  const t = (qx * sz - qz * sx) / den, u = (qx * rz - qz * rx) / den;
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : null;
}

export function segmentPolygonHit(a, b, polygon) {
  let best = pointInPolygon(a.x, a.z, polygon) ? 0 : Infinity;
  for (let i = 0; i < polygon.length; i++) {
    const t = segmentIntersection(a, b, polygon[i], polygon[(i + 1) % polygon.length]);
    if (t !== null) best = Math.min(best, t);
  }
  return Number.isFinite(best) ? best : null;
}

function cellKey(x, z) { return `${x},${z}`; }

export class CollisionWorld {
  constructor({ heightAt = () => 0, isWater = () => false, insideCut = () => false, ownFloor = insideCut, cellSize = 64 } = {}) {
    this.heightAt = heightAt;
    this.isWater = isWater;
    this.insideCut = insideCut;
    // Where a modelled place brings its own ground.
    this.ownFloor = ownFloor;
    this.cellSize = cellSize;
    this.cells = new Map();
    this.polygons = [];
    this.colliderMeshes = [];
    this.wallMeshes = [];
    this.floorMeshes = [];
    this.colliderCells = new Map();
    this.colliderCellSize = Math.min(cellSize, 32);
    this.stats = { bvhTests: 0 };
    // What drives about: movers(x, z, reach) lists the cars within reach of a spot as {polygon, top}.
    this.movers = null;
  }

  addBuildingOutlines(data, { insideCut = this.insideCut } = {}) {
    const { n, start, xz, height } = data;
    for (let i = 0; i < n; i++) {
      const polygon = [];
      for (let p = start[i]; p < start[i + 1]; p++) polygon.push({ x: xz[p * 2], z: xz[p * 2 + 1] });
      if (polygon.length < 3) continue;
      const box = polygon.reduce((b, p) => ({ minX: Math.min(b.minX, p.x), maxX: Math.max(b.maxX, p.x), minZ: Math.min(b.minZ, p.z), maxZ: Math.max(b.maxZ, p.z) }), { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity });
      // The middle of a house as houses.js takes it: what is drawn is solid, and nothing else.
      if (insideCut((box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2)) continue;
      const item = { polygon, height: height?.[i] ?? 100, box };
      this.polygons.push(item);
      const x0 = Math.floor(box.minX / this.cellSize), x1 = Math.floor(box.maxX / this.cellSize);
      const z0 = Math.floor(box.minZ / this.cellSize), z1 = Math.floor(box.maxZ / this.cellSize);
      for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
        const key = cellKey(ix, iz);
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(item);
      }
    }
    return this;
  }

  // Walls and fences that no house belongs to: [{polygon: [{x, z} ...], height}].
  addOutlines(list) {
    for (const { polygon, height } of list) {
      const xs = polygon.map((p) => p.x), zs = polygon.map((p) => p.z), box = { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }, item = { polygon, height, box };
      this.polygons.push(item);
      for (let ix = Math.floor(box.minX / this.cellSize); ix <= Math.floor(box.maxX / this.cellSize); ix++) for (let iz = Math.floor(box.minZ / this.cellSize); iz <= Math.floor(box.maxZ / this.cellSize); iz++) {
        const key = cellKey(ix, iz);
        if (!this.cells.has(key)) this.cells.set(key, []);
        this.cells.get(key).push(item);
      }
    }
    return this;
  }

  // Where a modelled place takes over, the outlines of the map go.
  removeOutlines([x0, z0, x1, z1]) {
    const gone = new Set(this.polygons.filter(({ box }) => { const x = (box.minX + box.maxX) / 2, z = (box.minZ + box.maxZ) / 2; return x >= x0 && x <= x1 && z >= z0 && z <= z1; }));
    if (!gone.size) return this;
    this.polygons = this.polygons.filter((item) => !gone.has(item));
    for (const [key, list] of this.cells) if (list.some((item) => gone.has(item))) this.cells.set(key, list.filter((item) => !gone.has(item)));
    return this;
  }

  addScene(root) {
    root.updateWorldMatrix(true, true);
    root.traverse((mesh) => {
      if (!mesh.isMesh || !/^COL_/.test(mesh.name)) return;
      // GLTFLoader can reuse one index accessor across otherwise distinct walls.
      // The BVH partitions triangles in place, so no collider may share that buffer.
      mesh.geometry = mesh.geometry.clone();
      if (mesh.geometry.index) mesh.geometry.setIndex(mesh.geometry.index.clone());
      mesh.geometry.boundsTree = new MeshBVH(mesh.geometry);
      mesh.raycast = acceleratedRaycast;
      mesh.visible = false;
      mesh.userData.collisionVisible = true;
      const record = {
        mesh,
        box: new Box3().setFromObject(mesh),
        wall: /^COL_WALL/.test(mesh.name),
        floor: /^COL_(FLOOR|GROUND|RAMP)/.test(mesh.name),
        thin: /_POSTS$/.test(mesh.name),
      };
      // Stalls, trunks, a low wall: a camera looks through them (light.js). It stays out of houses and closed things.
      const {x, y, z} = record.box.getSize(new Vector3());
      record.small = record.wall && !mesh.userData.solid && (Math.max(x, z) < 5.5 || y < 1.6);
      this.colliderMeshes.push(record);
      if (record.wall) this.wallMeshes.push(record);
      if (record.floor) this.floorMeshes.push(record);
      const size = this.colliderCellSize;
      const x0 = Math.floor(record.box.min.x / size), x1 = Math.floor(record.box.max.x / size);
      const z0 = Math.floor(record.box.min.z / size), z1 = Math.floor(record.box.max.z / size);
      for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
        const key = cellKey(ix, iz);
        if (!this.colliderCells.has(key)) this.colliderCells.set(key, []);
        this.colliderCells.get(key).push(record);
      }
    });
    return this;
  }

  nearbyColliders(x, z, radius = 1, kind = "all") {
    const found = new Set(), out = [], size = this.colliderCellSize;
    const x0 = Math.floor((x - radius) / size), x1 = Math.floor((x + radius) / size);
    const z0 = Math.floor((z - radius) / size), z1 = Math.floor((z + radius) / size);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      for (const record of this.colliderCells.get(cellKey(ix, iz)) || []) {
        if (found.has(record) || (kind !== "all" && !record[kind])) continue;
        if (record.box.max.x < x - radius || record.box.min.x > x + radius || record.box.max.z < z - radius || record.box.min.z > z + radius) continue;
        found.add(record);
        out.push(record);
      }
    }
    return out;
  }

  // The houses whose box comes within `radius` of a spot, and a step more: whoever is pushed out of one may land at the next.
  nearbyPolygons(x, z, radius = 1) {
    const found = new Set(), out = [], reach = radius + 1.5;
    const x0 = Math.floor((x - radius) / this.cellSize), x1 = Math.floor((x + radius) / this.cellSize);
    const z0 = Math.floor((z - radius) / this.cellSize), z1 = Math.floor((z + radius) / this.cellSize);
    for (let ix = x0; ix <= x1; ix++) for (let iz = z0; iz <= z1; iz++) {
      for (const item of this.cells.get(cellKey(ix, iz)) || []) {
        const { box } = item;
        if (box.minX > x + reach || box.maxX < x - reach || box.minZ > z + reach || box.maxZ < z - reach || found.has(item)) continue;
        found.add(item); out.push(item);
      }
    }
    return out;
  }

  _raycast(origin, direction, far, records) {
    if (!records.length) return null;
    _raycaster.set(origin, direction);
    _raycaster.near = 0;
    _raycaster.far = far;
    _raycaster.firstHitOnly = true;
    this.stats.bvhTests += records.length;
    const hits = _raycaster.intersectObjects(records.map((record) => record.mesh), false);
    return hits[0] || null;
  }

  floorHeight(x, z, fromY = 2000) {
    _origin.set(x, fromY, z);
    _direction.set(0, -1, 0);
    const floors = this.nearbyColliders(x, z, 0.05, "floor");
    const sceneHit = this._raycast(_origin, _direction, 4000, floors);
    if (sceneHit) {
      const normal = sceneHit.face?.normal?.clone().transformDirection(sceneHit.object.matrixWorld);
      return { y: sceneHit.point.y, scene: true, normal };
    }
    if (this.ownFloor(x, z)) return null;
    const y = this.heightAt(x, z);
    return Number.isFinite(y) ? { y, scene: false, normal: null } : null;
  }

  _resolveScene(position, radius, height) {
    const out = position.clone(), samples = [Math.max(0.4, height * 0.55)];
    const directions = 12;
    for (let pass = 0; pass < 2; pass++) {
      let moved = false;
      const walls = this.nearbyColliders(out.x, out.z, radius + 0.05, "wall");
      if (!walls.length) break;
      for (const y of samples) for (let i = 0; i < directions; i++) {
        const angle = (i / directions) * Math.PI * 2;
        _direction.set(Math.sin(angle), 0, Math.cos(angle));
        _origin.set(out.x, out.y + y, out.z);
        const hit = this._raycast(_origin, _direction, radius, walls);
        if (!hit) continue;
        const depth = radius - hit.distance;
        out.addScaledVector(_direction, -depth - EPS);
        moved = true;
      }
      if (!moved) break;
    }
    return out;
  }

  _sweepScene(start, end, radius, height) {
    const current = start.clone(), targetY = end.y;
    for (let pass = 0; pass < 2; pass++) {
      const motion = end.clone().sub(current);
      motion.y = 0;
      const distance = motion.length();
      if (distance < EPS) break;
      const direction = motion.divideScalar(distance);
      const midX = (current.x + end.x) / 2, midZ = (current.z + end.z) / 2;
      const walls = this.nearbyColliders(midX, midZ, distance / 2 + radius, "wall");
      _origin.set(current.x, current.y + Math.max(0.4, height * 0.55), current.z);
      const hit = this._raycast(_origin, direction, distance + radius, walls);
      if (!hit || hit.distance >= distance + radius) { current.x = end.x; current.z = end.z; break; }
      const safe = Math.max(0, Math.min(distance, hit.distance - radius - EPS));
      current.addScaledVector(direction, safe);
      _normal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
      _normal.y = 0;
      if (_normal.lengthSq() < EPS) break;
      _normal.normalize();
      if (_normal.dot(direction) > 0) _normal.negate();
      const remaining = end.clone().sub(current);
      remaining.y = 0;
      remaining.addScaledVector(_normal, -remaining.dot(_normal));
      end.x = current.x + remaining.x;
      end.z = current.z + remaining.z;
    }
    current.y = targetY;
    return current;
  }

  // Is a car so near that it touches somebody here?
  touched(position, radius) { return Boolean(this.movers?.(position.x, position.z, radius).length); }

  // A car pushes people aside, unless they are higher up than its roof.
  // Where something round has to stand to be clear of cars, houses and walls. It asks for no floor and climbs no step.
  pushOut(position, radius, height = 1.2) {
    const at = this._aside(new Vector3(position.x, position.y, position.z), radius);
    const city = resolveCirclePolygons(at, radius, this.nearbyPolygons(at.x, at.z, radius).filter((item) => item.height + this.heightAt(at.x, at.z) > at.y + 0.3).map((item) => item.polygon));
    at.x = city.x;
    at.z = city.z;
    return this._resolveScene(at, radius, height);
  }
  _aside(position, radius) {
    const cars = this.movers?.(position.x, position.z, radius);
    if (!cars?.length) return position;
    const out = resolveCirclePolygons(position, radius, cars.filter((car) => car.top > position.y + 0.05).map((car) => car.polygon));
    position.x = out.x;
    position.z = out.z;
    return position;
  }

  resolve(position, delta, radius = 0.22, height = 0.85, stepHeight = 0.35) {
    // Cars first, walls last: no car pushes anybody through a wall.
    const start = position.clone(), candidate = this._sweepScene(start, this._aside(position.clone().add(delta), radius), radius, height);
    const city = resolveCirclePolygons(candidate, radius, this.nearbyPolygons(candidate.x, candidate.z, radius).filter((item) => item.height + this.heightAt(candidate.x, candidate.z) > candidate.y + 0.05).map((item) => item.polygon));
    candidate.x = city.x;
    candidate.z = city.z;
    const scene = this._resolveScene(candidate, radius, height);
    candidate.x = scene.x;
    candidate.z = scene.z;

    const floor = this.floorHeight(candidate.x, candidate.z, candidate.y + stepHeight + 2);
    if (!floor) {
      candidate.x = start.x;
      candidate.z = start.z;
      return { position: candidate, hit: true, water: true, stepped: false };
    }
    if (!floor.scene && this.isWater(candidate.x, candidate.z)) {
      candidate.x = start.x;
      candidate.z = start.z;
      return { position: candidate, hit: true, water: true, stepped: false };
    }
    const rise = floor.y - start.y;
    if (rise > stepHeight + 0.02) {
      candidate.x = start.x;
      candidate.z = start.z;
      return { position: candidate, hit: true, water: false, stepped: false, floor };
    }
    if (rise >= -stepHeight && delta.y <= 0) candidate.y = floor.y;
    return { position: candidate, hit: city.hit || candidate.distanceToSquared(position.clone().add(delta)) > EPS, water: false, stepped: rise > 0.02, floor };
  }

  // How far a camera gets from `focus` to `desired`. `big`: only houses, long walls and the ground are in its way.
  clipCamera(focus, desired, radius = 0.16, big = false) {
    const direction = desired.clone().sub(focus), distance = direction.length();
    if (distance < EPS) return desired.clone();
    direction.divideScalar(distance);
    let best = distance;
    const records = this.nearbyColliders((focus.x + desired.x) / 2, (focus.z + desired.z) / 2, distance / 2 + radius, "all").filter((record) => !record.thin && !(big && record.small));
    const hit = this._raycast(focus, direction, distance, records);
    if (hit) best = Math.min(best, hit.distance - radius);
    const a = { x: focus.x, z: focus.z }, b = { x: desired.x, z: desired.z };
    for (const item of this.nearbyPolygons((a.x + b.x) / 2, (a.z + b.z) / 2, distance / 2 + radius)) {
      const t = segmentPolygonHit(a, b, item.polygon);
      if (t === null) continue;
      // Over a low roof there is nothing in the way.
      if (big && focus.y + direction.y * t * distance > this.heightAt(item.box.minX, item.box.minZ) + item.height + .3) continue;
      best = Math.min(best, t * distance - radius);
    }
    return focus.clone().addScaledVector(direction, Math.max(0.35, best));
  }
}
