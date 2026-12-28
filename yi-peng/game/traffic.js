import * as THREE from "three";
import { RIVER, driver } from "./wheel.js";
import { flyer } from "./wings.js";
import { bunch } from "./bunch.js";
import { wake } from "./wake.js";
import { UNSEEN, sight } from "./sight.js";
import { HILLS } from "./beds.js";
// West of this line the ride by red truck is on the mountain.
const STEEP = -4250;
import streets from "./shut-streets.json" with {type:"json"};
import { signalClock, signalPlan } from "./crossings.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { buildWorld, makeFleet } from "../city/src/world.js";
import { packWorld } from "../city/src/pack.js";
import { jsEngine, LANE } from "../city/src/engine.js";
import { wasmEngine } from "../city/src/wasm.js";
import { segmentPolygonHit } from "./collision.js";
import { createDrivers, DIMENSIONS } from "./drivers.js";
import { through, veils } from "./veil.js";
import { BOAT_LAMPS, WHEEL, lamplight, polish, rolled, rolling, underneath, vehicleGeometry } from "./bodies.js";

export const FULL_TRAFFIC = 6000;
export const LITE_TRAFFIC = 600;
export const LEFT_LANE_OFFSET = LANE;
export const RIDE_LANE_OFFSET = 2.05;

const SEA_CITY_EDGE = [-2280.1, 4237.5];
const SEA_SCENE_JOIN = [-2285.1, 4240];
const COLOURS = [0xf4ead5, 0x486278, 0xb5483f, 0xd7a943, 0x668a67, 0xa7b1b2];
export const ROOF_HEIGHT = { car: 1.595, truck: 2.725, bus: 2.88, songthaew: 2.27, scooter: .845, tuktuk: 1.87, boat: 2.96, plane: 2.23 };
// How far behind the middle of its roof somebody sits.
export const SEAT_BACK = { songthaew: 1.1, scooter: .68, tuktuk: .35, boat: .5 };
// The cars that a player has had in hand. A borrowed one waits this long, in seconds, before its driver goes on.
const OWN = 1e6, WAITS = 25;
// Seconds in which a car dissolves, see veil.js.
const SOON = .45;
const FRONT = { car: 2.25, truck: 3.2, bus: 4.5, songthaew: 2.45, scooter: .62 };
// So many cars at most are drawn with every door handle, and so many with lamps that shine on the road.
const CLOSE_UP = 40, LIT = 420;

function farVehicleGeometry(kind) {
  const box = (w, h, l, x, y, z) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
  const parts = kind === "car" ? [box(1.8, 0.8, 4.5, 0, 0.65, 0), box(1.65, 0.55, 2.25, 0, 1.3, -0.2)]
    : kind === "truck" ? [box(2.25, 2.5, 5, 0, 1.5, -1.1), box(2.15, 2, 1.8, 0, 1.25, 2.2)]
      : kind === "bus" ? [box(2.4, 2.7, 9, 0, 1.55, 0)] : kind === "scooter" ? [box(.3, .55, 1.7, 0, .52, 0), box(.42, .85, .4, 0, 1.25, -.2)]
        : [box(1.85, 1, 4.8, 0, 0.75, 0), box(1.7, 0.75, 1.4, 0, 1.45, 1.5)];
  return mergeGeometries(parts);
}

const mulberry32 = (seed) => () => {
  seed |= 0;
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export function smoothConnector(a, b, samples = 36, bend = 0.09) {
  const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz) || 1;
  const nx = -dz / length, nz = dx / length;
  const c1 = [a[0] + dx * 0.34 + nx * length * bend, a[1] + dz * 0.34 + nz * length * bend];
  const c2 = [a[0] + dx * 0.72 - nx * length * bend * 0.45, a[1] + dz * 0.72 - nz * length * bend * 0.45];
  const n = Math.max(2, samples);
  return Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), q = 1 - t;
    return [
      q ** 3 * a[0] + 3 * q * q * t * c1[0] + 3 * q * t * t * c2[0] + t ** 3 * b[0],
      q ** 3 * a[1] + 3 * q * q * t * c1[1] + 3 * q * t * t * c2[1] + t ** 3 * b[1],
    ];
  });
}

export const SOUTHERN_ROAD = smoothConnector(SEA_CITY_EDGE, SEA_SCENE_JOIN, 24, 0.025);

export function nearestRoadNode(nodes, x, z) {
  let best = null, bestD2 = Infinity;
  for (const node of nodes) {
    const dx = node.x - x, dz = node.z - z, d2 = dx * dx + dz * dz;
    if (d2 < bestD2) { best = node; bestD2 = d2; }
  }
  return best;
}

export function polylineMetrics(points) {
  const cumulative = new Float64Array(points.length);
  for (let i = 1; i < points.length; i++) cumulative[i] = cumulative[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]);
  return { points, cumulative, length: cumulative.at(-1) || 0 };
}

export function sampleRoute(route, distance) {
  const { points, cumulative, length } = route;
  if (!points.length) return { x: 0, z: 0, hx: 0, hz: 1, progress: 1 };
  if (points.length === 1 || length === 0) return { x: points[0][0], z: points[0][1], hx: 0, hz: 1, progress: 1 };
  const d = Math.max(0, Math.min(length, distance));
  let lo = 1, hi = cumulative.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (cumulative[mid] < d) lo = mid + 1; else hi = mid; }
  const a = points[lo - 1], b = points[lo], span = cumulative[lo] - cumulative[lo - 1] || 1, t = (d - cumulative[lo - 1]) / span;
  const dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz) || 1;
  return { x: a[0] + dx * t, z: a[1] + dz * t, hx: dx / n, hz: dz / n, progress: d / length };
}

/** Offsets a route to its travel-left, easing to exact endpoints and clamping sharp-turn mitres. */
export function offsetRouteLeft(points, offset = RIDE_LANE_OFFSET) {
  if (points.length < 3 || offset === 0) return points.map((point) => [...point]);
  const unit = (a, b) => {
    const dx = b[0] - a[0], dz = b[1] - a[1], length = Math.hypot(dx, dz) || 1;
    return [dx / length, dz / length];
  };
  return points.map((point, i) => {
    if (i === 0 || i === points.length - 1) return [...point];
    const incoming = unit(points[i - 1], point), outgoing = unit(point, points[i + 1]);
    const leftIn = [incoming[1], -incoming[0]], leftOut = [outgoing[1], -outgoing[0]];
    let nx = leftIn[0] + leftOut[0], nz = leftIn[1] + leftOut[1], length = Math.hypot(nx, nz);
    if (length < 0.2) { nx = leftOut[0]; nz = leftOut[1]; length = 1; }
    nx /= length; nz /= length;
    const denominator = Math.max(0.35, nx * leftOut[0] + nz * leftOut[1]);
    const ease = Math.min(1, i / 2, (points.length - 1 - i) / 2);
    const amount = Math.min(offset / denominator, offset * 1.45) * ease;
    return [point[0] + nx * amount, point[1] + nz * amount];
  });
}

export function leftLanePoint(x, z, yaw = 0, offset = RIDE_LANE_OFFSET) {
  return [x + Math.cos(yaw) * offset, z - Math.sin(yaw) * offset];
}

function graphRoute(graph, engine, from, to) {
  const src = nearestRoadNode(graph.usable, from[0], from[1]);
  const dst = nearestRoadNode(graph.usable, to[0], to[1]);
  if (!src || !dst) return [];
  const count = engine.route(src.id, dst.id);
  engine.sync();
  if (!count) return src === dst ? [[src.x, src.z]] : [];
  const points = [[...from], [src.x, src.z]];
  for (const id of Array.from(engine.ROUTE.subarray(0, count))) points.push([graph.edges[id].b.x, graph.edges[id].b.z]);
  return points;
}

function withConnector(points, connector) {
  const out = points.slice();
  if (!out.length) return connector.map((point) => [...point]);
  const last = out.at(-1), first = connector[0];
  if (Math.hypot(last[0] - first[0], last[1] - first[1]) > 0.25) out.push([...first]);
  out.push(...connector.slice(1).map((point) => [...point]));
  return out;
}

function prependConnector(connector, points) {
  const out = connector.slice().reverse().map((point) => [...point]);
  if (!points.length) return out;
  const last = out.at(-1), first = points[0];
  if (Math.hypot(last[0] - first[0], last[1] - first[1]) > 0.25) out.push([...first]);
  out.push(...points.slice(1).map((point) => [...point]));
  return out;
}

function normalizeStops(stops, world) {
  if (stops && !Array.isArray(stops)) return Object.entries(stops).map(([id, stop]) => ({ id, roadCenter: true, ...stop }));
  if (Array.isArray(stops)) return stops.map((stop) => ({ roadCenter: true, ...stop }));
  return Object.entries(world || {}).map(([id, place]) => ({ id, x: place.at[0], y: place.ground || 0, z: place.at[1], yaw: 0, roadCenter: false }));
}

// Reuse the walker's building index for the rare recovery of a blocked car.
// A wall must hide both ends of a ten-metre-wide silhouette, including the
// roof. Above street level or without outlines, err on the side of visibility.
export function trafficOcclusion(collision, groundAt = () => 0) {
  const size = collision?.cellSize, grid = new Map();
  const frustum = new THREE.Frustum(), view = new THREE.Matrix4(), body = new THREE.Sphere(new THREE.Vector3(), 6);
  for (const [key, items] of collision?.cells ?? []) {
    const [u, v] = key.split(",").map(Number);
    grid.set(u * 4096 + v, items);
  }
  const a = {x:0, z:0}, b = {x:0, z:0};
  return (eye, x, z, camera) => {
    if (camera?.projectionMatrix && camera.matrixWorldInverse) {
      view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      body.center.set(x, groundAt(x, z) + 1.5, z);
      if (!frustum.setFromProjectionMatrix(view, camera.coordinateSystem, camera.reversedDepth).intersectsSphere(body)) return true;
    }
    if (!collision) return false;
    const dx = x - eye.x, dz = z - eye.z, d = Math.sqrt(dx * dx + dz * dz);
    if (d < 45 || eye.y > collision.heightAt(eye.x, eye.z) + 12) return false;
    a.x = x + 5.2 * dz / d; a.z = z - 5.2 * dx / d;
    b.x = x - 5.2 * dz / d; b.z = z + 5.2 * dx / d;
    const roof = Math.max(eye.y, collision.heightAt(x, z) + 3.3);
    for (let t = 0; t < 1; t += size * .5 / d) {
      const u = Math.floor((eye.x + t * dx) / size), v = Math.floor((eye.z + t * dz) / size);
      const bucket = grid.get(u * 4096 + v);
      if (!bucket) continue;
      for (let j = 0; j < bucket.length; j++) {
        const {polygon, height, box} = bucket[j];
        const hit = segmentPolygonHit(eye, a, polygon);
        if (hit === null || hit < .001 || hit * d > d - 6) continue;
        const hitB = segmentPolygonHit(eye, b, polygon);
        if (hitB === null || hitB < .001 || hitB * d > d - 6) continue;
        if (collision.heightAt((box.minX + box.maxX) / 2, (box.minZ + box.maxZ) / 2) + height > roof) return true;
      }
    }
    return false;
  };
}

export async function createTraffic(scene, {
  city = null,
  collision = null,
  world = {},
  stops: stopInput = null,
  lite = false,
  light = null,
  count = lite ? LITE_TRAFFIC : FULL_TRAFFIC,
  seed = 0x59495045,
  groundAt = () => 0,
  fetchImpl = globalThis.fetch,
  cityUrl = "./city/city.json",
  signals = null,
  wasmUrl = "./city/engine.wasm",
} = {}) {
  let runtimeLite = Boolean(lite), activeLimit = Math.min(count, runtimeLite ? LITE_TRAFFIC : count), keep = activeLimit;
  if (!city) city = await (await fetchImpl(cityUrl)).json();
  const random = mulberry32(seed), graph = buildWorld(city, random, streets);
  const fleetData = makeFleet(graph, count, random), fleet = fleetData.fleet;
  const outOfSight = trafficOcclusion(collision, groundAt);
  // The lights of the old town: the drivers and the lamps look at one clock.
  const crossings = signals ? signalPlan(signals, graph.nodeList) : null, lights = crossings && signalClock(crossings, graph.nodeList.length);
  const drivers = createDrivers(graph, fleet, random, outOfSight, lights);
  const packed = packWorld(graph, fleet, (vehicle) => vehicle.id);
  let engine;
  try {
    const bytes = await (await fetchImpl(wasmUrl)).arrayBuffer();
    engine = await wasmEngine(bytes, packed, seed ^ 0x434d);
  } catch (error) {
    console.warn("Traffic WebAssembly unavailable, using its JavaScript twin", error);
    engine = jsEngine(packed, seed ^ 0x434d);
  }

  const group = new THREE.Group();
  group.name = "TRAFFIC_เชียงใหม่";
  scene.add(group);
  const nearMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.08 });
  nearMaterial.onBeforeCompile = shader => {
    const mask = THREE.ShaderChunk.color_vertex.replace('vColor.rgb *= instanceColor.rgb;', 'if (all(greaterThan(color.rgb,vec3(.999)))) vColor.rgb *= instanceColor.rgb;')
    shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>',mask)
  };
  const veil = veils(), inTheWay = [];
  polish(veil.dress(rolling(nearMaterial)), light);
  const farMaterial = new THREE.MeshLambertMaterial();
  const meshes = {}, farMeshes = {}, closeMeshes = {};
  for (const kind of fleetData.names) {
    const mesh = new THREE.InstancedMesh(vehicleGeometry(kind, false), nearMaterial, fleetData.used[kind]);
    const closeMesh = new THREE.InstancedMesh(vehicleGeometry(kind), nearMaterial, CLOSE_UP);
    const farMesh = new THREE.InstancedMesh(farVehicleGeometry(kind), farMaterial, fleetData.used[kind]);
    mesh.name = `TRAFFIC_${kind}`;
    farMesh.name = `TRAFFIC_far_${kind}`;
    closeMesh.name = `TRAFFIC_close_${kind}`;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    farMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    closeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    closeMesh.setColorAt(0, new THREE.Color()); closeMesh.count = 0;
    for (const vehicle of fleet) if (vehicle.kind === kind) {
      const colour = kind === "songthaew" ? 0xc8322b : COLOURS[(vehicle.id * 5 + 1) % COLOURS.length];
      vehicle.color = new THREE.Color(colour);
      mesh.setColorAt(vehicle.slot, vehicle.color);
      farMesh.setColorAt(vehicle.slot, new THREE.Color(colour));
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    if (farMesh.instanceColor) farMesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = farMesh.frustumCulled = closeMesh.frustumCulled = false;
    farMesh.layers.set(UNSEEN);
    for (const near of [mesh, closeMesh]) near.geometry.setAttribute("roll", new THREE.InstancedBufferAttribute(new Float32Array(near.instanceMatrix.count), 1).setUsage(THREE.DynamicDrawUsage));
    meshes[kind] = mesh;
    farMeshes[kind] = farMesh;
    closeMeshes[kind] = closeMesh;
    group.add(mesh, farMesh, closeMesh);
  }

  const lampGeometry = new THREE.SphereGeometry(0.13, 5, 3);
  const lampMaterial = new THREE.MeshBasicMaterial({ color: 0xffd38a, toneMapped: false, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending });
  const lamps = new THREE.InstancedMesh(lampGeometry, lampMaterial, count);
  lamps.name = "TRAFFIC_headlamps";
  lamps.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  lamps.frustumCulled = false;
  group.add(lamps);

  // Those further away have one lamp, the near ones two in front and two behind, a shadow under them and light on the road.
  const shine = lamplight(LIT), ground = underneath(LIT, light);
  ground.mesh.layers.set(UNSEEN);
  group.add(ground.mesh, shine.mesh);

  const matrix = new THREE.Matrix4(), hidden = new THREE.Matrix4().makeScale(0, 0, 0), lampMatrix = new THREE.Matrix4();
  const own = [], returning = new Map(), tilt = new THREE.Euler(0, 0, 0, "YXZ"), spin = new THREE.Quaternion(), where = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  // busy: the one that moves by itself just now. No car is in its own way.
  let mine = null, busy = null, hours = 0, horn = null;
  let mounted = -1, ride = null, walkers = [], clear = null, away = new Set(), blinking = false, rideLit = false;
  const stops = normalizeStops(stopInput, world);
  const stopPosition = (stop) => stop.roadCenter ? leftLanePoint(stop.x, stop.z, stop.yaw || 0) : [stop.x, stop.z];
  const finish = new THREE.Color(0xba201b);
  const redTruck = (close) => {
    const geometry = vehicleGeometry("songthaew", close), paint = geometry.attributes.color;
    for (let i = 0; i < paint.count; i++) if (paint.getX(i) === 1 && paint.getY(i) === 1 && paint.getZ(i) === 1) paint.setXYZ(i, finish.r, finish.g, finish.b);
    return geometry;
  };
  const truckGeometry = redTruck(true), parkedGeometry = lite ? redTruck(false) : truckGeometry;
  const truckMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.46, metalness: 0.08 });
  const rideRoll = { value: 0 };
  polish(veil.dress(rolling(truckMaterial, rideRoll)), light);
  // The trucks at the stops stand still.
  parkedGeometry.setAttribute("roll", new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, stops.length)), 1));
  const stopTrucks = new THREE.Group();
  stopTrucks.name = "TRAFFIC_RIDE_stops";
  const stopTruckMesh = new THREE.InstancedMesh(parkedGeometry, truckMaterial, stops.length);
  stopTruckMesh.frustumCulled = false; stopTrucks.add(stopTruckMesh);
  const stopMatrices = [];
  for (let i = 0; i < stops.length; i++) {
    const stop = stops[i], [x, z] = stopPosition(stop), y = Number.isFinite(stop.y) ? stop.y : groundAt(x, z);
    matrix.compose(new THREE.Vector3(x, y + 0.035, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), stop.yaw || 0), new THREE.Vector3(1, 1, 1));
    stopMatrices.push(matrix.clone()); stopTruckMesh.setMatrixAt(i, matrix);
  }
  group.add(stopTrucks);
  const rideTruck = new THREE.Group();
  rideTruck.name = "TRAFFIC_RIDE_active";
  rideTruck.add(new THREE.Mesh(truckGeometry, truckMaterial));
  rideTruck.visible = false;
  group.add(rideTruck);

  // The tuk-tuk with the lanterns: there is one, and only the player drives it. See wheel.js.
  const tuktuk = new THREE.InstancedMesh(vehicleGeometry("tuktuk"), nearMaterial, 1), lanterns = bunch(light);
  tuktuk.name = "TUKTUK"; tuktuk.frustumCulled = false; tuktuk.count = 0;
  tuktuk.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tuktuk.setColorAt(0, new THREE.Color(0x27408f));
  tuktuk.geometry.setAttribute("roll", new THREE.InstancedBufferAttribute(new Float32Array(1), 1).setUsage(THREE.DynamicDrawUsage));
  // One boat lies at the landing stage of the River Ping.
  const boat = new THREE.InstancedMesh(vehicleGeometry("boat"), nearMaterial, 1), foam = wake(light);
  boat.name = "BOAT"; boat.frustumCulled = false; boat.count = 0;
  boat.setColorAt(0, new THREE.Color(0xffffff));
  boat.geometry.setAttribute("roll", new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
  group.add(tuktuk, lanterns.group, boat, foam.mesh);

  const allMeshes = [...Object.values(meshes), ...Object.values(farMeshes), ...Object.values(closeMeshes), tuktuk, boat];
  const rolls = new Float32Array(count);
  const driverTruck = { x: 0, z: 0, hx: 0, hz: 1 };
  const localVehicleIds = new Uint32Array(count);
  let localVehicleCount = 0, localEyeX = 0, localEyeZ = 0, localRadius = 0, localVehiclesValid = false;
  const uploadPrefix = (attribute, elements) => {
    if (!elements) return;
    attribute.clearUpdateRanges();
    attribute.addUpdateRange(0, elements);
    attribute.needsUpdate = true;
  };

  // rise: metres up for every metre ahead.
  function setVehicleMatrix(x, y, z, hx, hz, rise = 0) {
    const e = matrix.elements, c = 1 / Math.sqrt(1 + rise * rise), s = rise * c;
    e[0] = hz; e[1] = 0; e[2] = -hx; e[3] = 0;
    e[4] = -hx * s; e[5] = c; e[6] = -hz * s; e[7] = 0;
    e[8] = hx * c; e[9] = s; e[10] = hz * c; e[11] = 0;
    e[12] = x; e[13] = y; e[14] = z; e[15] = 1;
  }
  // On the mountain a car stands on its axles: how high its middle is, and how much the road rises under it.
  const AXLE = { car: 1.36, truck: 2.15, bus: 2.95, songthaew: 1.5, scooter: .62 }, stand = { y: 0, rise: 0 };
  function standing(x, z, hx, hz, kind) {
    if (x > HILLS) { stand.y = groundAt(x, z); stand.rise = 0; return stand; }
    const a = AXLE[kind] ?? 1.4, front = groundAt(x + hx * a, z + hz * a), back = groundAt(x - hx * a, z - hz * a);
    stand.y = (front + back) / 2; stand.rise = (front - back) / (2 * a); return stand;
  }

  // Any car is faster than a cat. When somebody runs after one, its driver sees that in the mirror, stops and waits.
  let runner = null, guest = -1, lost = 0, waited = 0, clock = 0, search = 0;
  const rested = new Float64Array(count);
  function attend(dt) {
    clock += dt;
    const p = runner?.position, pace = p ? Math.hypot(runner.velocity.x, runner.velocity.z) : 0;
    // How far car i is, and how straight the runner goes there: 1 is exactly.
    const look = (i) => {
      const dx = drivers.X[i] - p.x, dz = drivers.Z[i] - p.z, far = Math.hypot(dx, dz) || 1;
      return [far, pace > .5 ? (dx * runner.velocity.x + dz * runner.velocity.z) / far / pace : 0];
    };
    if (guest >= 0) {
      const [far, straight] = p && guest !== mounted && drivers.ON[guest] ? look(guest) : [Infinity, 0], here = far < 4.7 + DIMENSIONS[fleet[guest].kind][0] / 2;
      lost = here || straight > .5 ? 0 : lost + dt;
      waited = here ? waited + dt : 0;
      if (far > 75 || lost > 2 || waited > 12) { rested[guest] = clock + 15; guest = -1; }
    }
    if (guest < 0 && pace > 1.2 && clock > search && Math.abs(p.y - groundAt(p.x, p.z)) < 3) {
      search = clock + .12;
      let best = pace > 3 ? 45 : 16;
      for (let i = 0; i < activeLimit; i++) {
        if (!drivers.ON[i] || i === mounted || rested[i] > clock || Math.abs(drivers.X[i] - p.x) > best || Math.abs(drivers.Z[i] - p.z) > best) continue;
        const [far, straight] = look(i), cost = far * (3 - 2 * straight);
        if (cost < best && (straight > .9 || far < 10 && straight > .6)) { best = cost; guest = i; }
      }
      if (guest >= 0) {
        // Not for a car on the other side of a house.
        const from = new THREE.Vector3(p.x, p.y + 1, p.z), to = new THREE.Vector3(drivers.X[guest], groundAt(drivers.X[guest], drivers.Z[guest]) + 1, drivers.Z[guest]);
        if (collision?.clipCamera && collision.clipCamera(from, to, .1).distanceTo(from) < from.distanceTo(to) - 3) { rested[guest] = clock + 1; guest = -1; }
        lost = waited = 0;
      }
    }
    drivers.stopFor(guest, p);
    blinking = guest >= 0 && drivers.speed[guest] < 3 && clock % .8 < .45;
  }

  // Fewer cars for a slow device: those go that nobody sees, the others when the camera turns away.
  function thinOut(eye, camera, drawLimit) {
    for (let i = activeLimit - 1, looked = 0; i >= keep && looked < 400; i--) {
      if (!drivers.ON[i] || i === mounted || i === guest) continue;
      looked++;
      const d = eye ? Math.hypot(drivers.X[i] - eye.x, drivers.Z[i] - eye.z) : Infinity;
      if (d > drawLimit || d > 60 && outOfSight(eye, drivers.X[i], drivers.Z[i], camera)) drivers.remove(i);
    }
    while (activeLimit > keep && !drivers.ON[activeLimit - 1]) activeLimit--;
  }

  // Cars and parked trucks between the camera and the one who is played, who is at `clear`. Stops count from -1 down.
  const parked = i => { const m = stopMatrices[i].elements; return { x: m[12], y: m[13], z: m[14], hx: m[8], hz: m[10] }; };
  const stands = id => id < 0 ? parked(-1 - id) : drivers.ON[id] ? { x: drivers.X[id], z: drivers.Z[id] } : null;
  function dissolve(dt, eye) {
    inTheWay.length = 0;
    const look = (id, kind, pose, speed = 0) => {
      if (Math.hypot(pose.x - eye.x, pose.z - eye.z) > 25) return;
      // One that drives is gone by the time it gets there: it counts as longer, by the way it makes until then.
      const [length, width] = DIMENSIONS[kind], gone = veil.part(id) > 0, ahead = Math.min(8, speed * SOON);
      const nose = { ...pose, x: pose.x + pose.hx * ahead / 2, z: pose.z + pose.hz * ahead / 2 };
      const from = through(eye, clear, nose, length + ahead, width, ROOF_HEIGHT[kind], gone ? .4 : .1);
      // A car behind the one who is played is in nobody's way, even when the two touch.
      if (from !== null && from * eye.distanceTo(clear) < eye.distanceTo(clear) - (gone ? .5 : .75)) inTheWay.push({ id, x: pose.x, z: pose.z });
    };
    if (clear && eye) {
      for (let k = 0; k < localVehicleCount; k++) {
        const id = localVehicleIds[k], x = drivers.X[id], z = drivers.Z[id];
        look(id, fleet[id].kind, { x, y: groundAt(x, z), z, hx: drivers.HX[id], hz: drivers.HZ[id] }, drivers.speed[id]);
      }
      for (let i = 0; i < stopMatrices.length; i++) look(-1 - i, "songthaew", parked(i));
    }
    if (inTheWay.length || veil.list.length) veil.step(dt, inTheWay, stands);
  }

  // The red truck that somebody rides in. It moves after all the others, see updateRide().
  function lightRide() {
    const { x, y, z } = rideTruck.position, { hx, hz } = driverTruck;
    shine.add("songthaew", x, y, z, hx, hz);
    ground.add("songthaew", DIMENSIONS.songthaew, x, y, z, hx, hz, 1, 1, standing(x, z, hx, hz, "songthaew").rise);
  }
  function rideHeading() {
    const q = rideTruck.quaternion;
    driverTruck.x = rideTruck.position.x; driverTruck.z = rideTruck.position.z;
    driverTruck.hx = 2 * (q.x * q.z + q.w * q.y); driverTruck.hz = 1 - 2 * (q.x * q.x + q.y * q.y);
    return driverTruck;
  }

  // What the player drives or has left standing: {id, index, kind, color, car, roll, way, wait, slot}. `car` is a driver of wheel.js.
  function show(o, eye, again = false) {
    if (o.kind === "plane") return;   // aircraft.js draws it, with those of the airport
    const { car, kind } = o, mesh = kind === "tuktuk" ? tuktuk : kind === "boat" ? boat : closeMeshes[kind];
    if (!again) { o.slot = mesh.count++; mesh.setColorAt(o.slot, o.color); }
    matrix.compose(where.set(car.x, car.y + 0.035, car.z), spin.setFromEuler(tilt.set(car.pitch, car.yaw, car.roll)), one);
    mesh.setMatrixAt(o.slot, matrix);
    o.roll = rolled(o.roll, car.way - o.way, WHEEL[kind]); o.way = car.way;
    mesh.geometry.attributes.roll.array[o.slot] = o.roll;
    if (kind === "boat") {
      const night = light?.night?.value ?? 0;
      if (night > .02) for (const lamp of BOAT_LAMPS) { where.set(...lamp).applyMatrix4(matrix); shine.glow(where.x, where.y, where.z, .42, 1.9 * night); }
      return;
    }
    const far = eye ? Math.hypot(car.x - eye.x, car.y - eye.y, car.z - eye.z) : 0, low = car.air ? Math.max(0, 1 - car.height / 14) : 1;
    shine.add(kind, car.x, car.y + 0.035, car.z, car.hx, car.hz, 1, far, o !== mine && o.wait > .5 && !car.air && hours % .9 < .45, car.air ? 0 : -Math.tan(car.pitch));
    ground.add(kind, DIMENSIONS[kind], car.x, car.y - (car.air ? car.height : 0) + 0.035, car.z, car.hx, car.hz, low, car.height > 1 ? 0 : 1, car.air ? 0 : -Math.tan(car.pitch));
  }
  // The one in the player's hands moves after all the others. Its place in this picture is written once more.
  function follow(eye = null) {
    if (!mine) return;
    for (const list of [shine, ground]) list.rewind();
    show(mine, eye, true);
    for (const list of [shine, ground]) list.resume();
  }
  function ownPose({ car, kind, id }) {
    const at = car.pivot ?? car;
    where.set(0, 0.035 + ROOF_HEIGHT[kind], -(SEAT_BACK[kind] ?? 0)).applyQuaternion(spin.setFromEuler(tilt.set(car.pitch, car.yaw, car.roll)));
    return { x: at.x + where.x, y: at.y + where.y, z: at.z + where.z, hx: car.hx, hz: car.hz, index: id, kind, car, long: DIMENSIONS[kind][0], floor: { x: car.x, y: car.y + 0.035, z: car.z } };
  }
  // The others see where it is and where it is going, and brake.
  function seen() {
    const list = [];
    for (const { car } of own) list.push(...car.seen());
    return list;
  }
  // Those that stand about. A borrowed one goes back to its driver, into its lane; the tuk-tuk drifts home over the roofs.
  function alone(o, dt, order) { busy = o; o.car.step(dt, order); busy = null; }
  function tend(dt, eye, camera, drawLimit) {
    hours += dt;
    for (let k = own.length - 1; k >= 0; k--) {
      const o = own[k], { car } = o;
      if (o === mine || !dt) continue;
      if (o.kind === "boat") {
        alone(o, dt, {});
        // Left somewhere on the river it is back at its landing stage when nobody looks.
        const p = runner?.position, far = Math.hypot(car.x - o.home.x, car.z - o.home.z) > 4;
        o.wait = !far || p && Math.hypot(p.x - car.x, p.z - car.z) < 60 ? 0 : o.wait + dt;
        if (o.wait > 30 && (!eye || Math.hypot(car.x - eye.x, car.z - eye.z) > 150)) { moor(o.room, o.home); own.splice(own.indexOf(o), 1); }
        continue;
      }
      if (o.kind === "plane") {
        // Its engine runs down. Left in the air, or far from its stand when nobody looks, it is back there.
        if (!car.air && (Math.abs(car.speed) > .03 || car.vy)) alone(o, dt, { hand: true });
        car.rest(dt);
        const p = runner?.position, far = Math.hypot(car.x - o.home.x, car.z - o.home.z) > 4;
        o.wait = !far || p && Math.hypot(p.x - car.x, p.z - car.z) < 60 ? 0 : o.wait + dt;
        if (car.air || o.wait > 90 && (!eye || Math.hypot(car.x - eye.x, car.z - eye.z) > 300)) { own.splice(own.indexOf(o), 1); hangar(o.room, o.home); }
        continue;
      }
      if (o.leaving) {
        alone(o, dt, { up: 1, gas: .3 });
        if (car.height > 110 || eye && Math.hypot(car.x - eye.x, car.z - eye.z) > 420) own.splice(k, 1);
        continue;
      }
      if (car.air || Math.abs(car.speed) > .03 || car.slide > .03 || car.vy) { alone(o, dt, car.air ? { down: 1 } : { hand: true }); o.wait = 0; continue; }
      const p = runner?.position, close = p && Math.hypot(p.x - car.x, p.z - car.z) < (o.kind === "tuktuk" ? 45 : 7);
      if (!close) o.wait += dt;
      if (o.wait < (o.kind === "tuktuk" ? 60 : WAITS)) continue;
      if (o.kind === "tuktuk") { o.leaving = true; continue; }
      o.wait = WAITS - 1;
      const id = o.index;
      if (id < activeLimit && drivers.rejoin(id, car.x, car.z, car.hx, car.hz)) {
        returning.set(id, { x: car.x - drivers.X[id], z: car.z - drivers.Z[id], yaw: car.yaw, way: 0 });
        rolls[id] = o.roll; own.splice(k, 1);
      } else if (!eye || Math.hypot(car.x - eye.x, car.z - eye.z) > 90 && outOfSight(eye, car.x, car.z, camera)) {
        if (id < activeLimit) drivers.again(id, eye, drawLimit);
        own.splice(k, 1);
      }
    }
    // The first metres lead from where it stood to its lane.
    for (const [id, from] of returning) {
      from.way += drivers.speed[id] * dt;
      if (from.way > 11 || !drivers.ON[id]) returning.delete(id);
    }
  }

  const view = sight();
  function update(dt, camera = null) {
    const frame = Math.min(0.1, Math.max(0, dt));
    const eye = camera?.position || null;
    const drawLimit = eye?.y > 130 ? 11000 : runtimeLite ? 650 : 1650;
    const truck = rideTruck.visible ? rideHeading() : null;
    if (activeLimit > keep) thinOut(eye, camera, drawLimit);
    if (lights) lights.time += frame;
    if (frame) attend(frame);
    tend(frame, eye, camera, drawLimit);
    drivers.horn = horn && hours < horn.until ? { x: horn.car.x, z: horn.car.z, hx: horn.car.hx, hz: horn.car.hz, r: DIMENSIONS[horn.car.kind][1] / 2 } : null;
    drivers.step(frame, activeLimit, own.length ? walkers.concat(seen()) : walkers, truck, eye, drawLimit, mounted, camera);
    let activeCount = 0;
    for (const mesh of allMeshes) mesh.count = 0;
    lamps.count = 0;
    shine.begin(); ground.begin();
    rideLit = Boolean(truck);
    if (rideLit) lightRide();
    // Mine is the first of them all: follow() writes it again.
    if (mine) show(mine, eye);
    for (const o of own) if (o !== mine) show(o, eye);
    const near2 = (runtimeLite ? 130 : 195) ** 2, close2 = (runtimeLite ? 13 : 30) ** 2;
    const inView = camera?.getWorldDirection ? view : null;
    inView?.moved(camera);
    const limit2 = drawLimit ** 2;
    localVehicleCount = 0;
    localVehiclesValid = Boolean(eye);
    if (eye) {
      localEyeX = eye.x; localEyeZ = eye.z;
      localRadius = 32;
    }
    // How far a car is counts from the ground under the eye: on the mountain one stands beside it, a kilometre above the town.
    const up = eye ? Math.max(0, eye.y - groundAt(eye.x, eye.z)) : 0;
    for (let fleetIndex=0;fleetIndex<activeLimit;fleetIndex++) {
      const vehicle=fleet[fleetIndex]
      const id = vehicle.id;
      if (!drivers.ON[id]) continue;
      let x = drivers.X[id], z = drivers.Z[id], hx = drivers.HX[id], hz = drivers.HZ[id];
      if (returning.size && returning.has(id)) {
        const from = returning.get(id), t = Math.min(1, from.way / 11), k = 1 - t * t * (3 - 2 * t);
        x += from.x * k; z += from.z * k;
        hx = hx * (1 - k) + Math.sin(from.yaw) * k; hz = hz * (1 - k) + Math.cos(from.yaw) * k;
        const long = Math.hypot(hx, hz) || 1; hx /= long; hz /= long;
      }
      const distance2 = eye ? (x-eye.x)**2 + (z-eye.z)**2 + up**2 : 0;
      if (eye && distance2 <= localRadius ** 2 + up ** 2) localVehicleIds[localVehicleCount++] = id;
      // The accelerated cinematic truck is outside the wasm fleet. Reserve its
      // immediate lane and chase-camera space so the two simulations never overlap.
      if (rideTruck.visible && (x-rideTruck.position.x)**2+(z-rideTruck.position.z)**2<9**2) continue;
      activeCount++;
      // Cars behind the camera drive on, but nobody has to draw them.
      if (distance2 > limit2 || inView && inView.far(x, z, drawLimit, 12) < 0) continue;
      const far = distance2 > near2, kind = vehicle.kind;
      const mesh = far ? farMeshes[kind] : distance2 < close2 && closeMeshes[kind].count < CLOSE_UP ? closeMeshes[kind] : meshes[kind];
      const at = far ? null : standing(x, z, hx, hz, kind), y = (at ? at.y : groundAt(x, z)) + 0.035, rise = at?.rise ?? 0;
      setVehicleMatrix(x, y, z, hx, hz, rise);
      if (!far) mesh.geometry.attributes.roll.array[mesh.count] = rolls[id] = rolled(rolls[id], drivers.speed[id] * frame, WHEEL[kind]);
      mesh.setColorAt(mesh.count, vehicle.color);
      mesh.setMatrixAt(mesh.count++, matrix);
      if (far) {
        const front = FRONT[kind];
        lampMatrix.makeScale(2.8, 2.8, 2.8).setPosition(x + drivers.HX[id] * front, y + 0.75, z + drivers.HZ[id] * front);
        lamps.setMatrixAt(lamps.count++, lampMatrix);
        continue;
      }
      const part = 1 - veil.part(id);
      shine.add(kind, x, y, z, hx, hz, part, Math.sqrt(distance2), blinking && id === guest, rise);
      ground.add(kind, DIMENSIONS[kind], x, y, z, hx, hz, part, 1, rise);
    }
    // The trucks that wait at their stops have no lights on.
    for (let i = 0; i < stopMatrices.length; i++) {
      const p = parked(i);
      if (!away.has(i) && eye && (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2 < near2) ground.add("songthaew", DIMENSIONS.songthaew, p.x, p.y, p.z, p.hx, p.hz, 1 - veil.part(-1 - i), 0);
    }
    shine.end(); ground.end();
    for (const mesh of allMeshes) {
      uploadPrefix(mesh.instanceMatrix, mesh.count * 16);
      if (mesh.instanceColor) uploadPrefix(mesh.instanceColor, mesh.count * 3);
      if (mesh.geometry.attributes.roll) uploadPrefix(mesh.geometry.attributes.roll, mesh.count);
    }
    uploadPrefix(lamps.instanceMatrix, lamps.count * 16);
    dissolve(frame, eye);
    return activeCount;
  }

  // Every car whose body is at most `reach` metres from a spot, and the nearest of them.
  function around(x, z, reach, found) {
    const local = localVehiclesValid && Math.hypot(x-localEyeX,z-localEyeZ) + reach + 5 <= localRadius;
    const length = local ? localVehicleCount : activeLimit;
    for (let candidate = 0; candidate < length; candidate++) {
      const i = local ? localVehicleIds[candidate] : candidate;
      if (i >= activeLimit || !drivers.ON[i]) continue;
      const dx = x - drivers.X[i], dz = z - drivers.Z[i], hx = drivers.HX[i], hz = drivers.HZ[i];
      if (dx * dx + dz * dz > (reach + 5) ** 2) continue;
      const [length, width] = DIMENSIONS[fleet[i].kind];
      const d = Math.hypot(Math.max(0, Math.abs(dx * hx + dz * hz) - length / 2), Math.max(0, Math.abs(dx * hz - dz * hx) - width / 2));
      if (d <= reach) found(i, d);
    }
  }
  // How far a spot is from the body of a car that stands about.
  function beside({ car, kind }, x, z) {
    const dx = x - car.x, dz = z - car.z, [length, width] = DIMENSIONS[kind];
    return Math.hypot(Math.max(0, Math.abs(dx * car.hx + dz * car.hz) - length / 2), Math.max(0, Math.abs(dx * car.hz - dz * car.hx) - width / 2));
  }
  function nearestVehicle(x, z, reach = 1.9) {
    let best = -1, distance = reach, kind = null;
    around(x, z, reach, (i, d) => { if (d <= distance) { best = i; distance = d; kind = fleet[i].kind; } });
    for (const o of own) {
      if (o === mine || o.leaving || o.car.air && o.car.height > 1) continue;
      // Onto a boat one steps over a gangplank.
      const d = beside(o, x, z) - (o.kind === "boat" ? 1 : 0);
      if (d <= distance) { best = o.id; distance = d; kind = o.kind; }
    }
    return best < 0 ? null : { index: best, distance, kind };
  }

  // The bodies of the cars within reach of a spot, for whoever walks there: without the mirrors, the corners cut off.
  const CORNERS = [[1, .7], [.7, 1], [-.7, 1], [-1, .7], [-1, -.7], [-.7, -1], [.7, -1], [1, -.7]];
  function bodies(x, z, reach) {
    const list = [], add = (kind, cx, cz, hx, hz, y) => {
      const [length, width] = DIMENSIONS[kind], side = width / 2 - .12, end = length / 2 - .04;
      list.push({
        top: y + ROOF_HEIGHT[kind],
        polygon: CORNERS.map(([s, l]) => {
          const across = s * side, along = Math.sign(l) * (end - (1 - Math.abs(l)) * side);
          return { x: cx + hz * across + hx * along, z: cz - hx * across + hz * along };
        }),
      });
    };
    around(x, z, reach, (i) => add(fleet[i].kind, drivers.X[i], drivers.Z[i], drivers.HX[i], drivers.HZ[i], groundAt(drivers.X[i], drivers.Z[i])));
    for (const o of own) if (o !== mine && o !== busy && !(o.car.air && o.car.height > 2) && beside(o, x, z) <= reach) add(o.kind, o.car.x, o.car.z, o.car.hx, o.car.hz, o.car.y);
    return list;
  }

  // Where somebody can get off the car that is ridden: at its left first, where the kerb is, then right, behind and in front.
  function doorsteps(room = .3) {
    if (mine) return mine.car.doors(room);
    if (mounted < 0 || !drivers.ON[mounted]) return [];
    const [length, width] = DIMENSIONS[fleet[mounted].kind], x = drivers.X[mounted], z = drivers.Z[mounted], hx = drivers.HX[mounted], hz = drivers.HZ[mounted];
    const side = width / 2 + room, end = length / 2 + room;
    return [[side, 0], [side, -end * .6], [-side, 0], [-side, -end * .6], [0, -end], [0, end]].map(([left, ahead]) => ({ x: x + hz * left + hx * ahead, z: z - hx * left + hz * ahead }));
  }

  function riderPose(index = mounted) {
    if (mine && index === mounted) return ownPose(mine);
    if (index < 0 || index >= activeLimit || !drivers.ON[index]) return null;
    const x = drivers.X[index], z = drivers.Z[index];
    const offset = fleet[index].kind === "songthaew" ? 1.1 : 0;
    const rx = x - offset * drivers.HX[index], rz = z - offset * drivers.HZ[index];
    const at = standing(x, z, drivers.HX[index], drivers.HZ[index], fleet[index].kind);
    return { x: rx, y: at.y - offset * at.rise + .035 + ROOF_HEIGHT[fleet[index].kind], z: rz, hx: drivers.HX[index], hz: drivers.HZ[index], rise: at.rise, index };
  }

  function pose(index) {
    if (index >= OWN) {
      const o = own.find(o => o.id === index);
      return o ? { x: o.car.x, y: o.car.y + .035, z: o.car.z, hx: o.car.hx, hz: o.car.hz, rise: o.car.air ? 0 : -Math.tan(o.car.pitch), speed: o.car.speed, kind: o.kind, length: DIMENSIONS[o.kind][0], width: DIMENSIONS[o.kind][1], high: ROOF_HEIGHT[o.kind] } : null;
    }
    if (index < 0 || index >= activeLimit || !drivers.ON[index]) return null;
    const kind = fleet[index].kind, x = drivers.X[index], z = drivers.Z[index];
    const at = standing(x, z, drivers.HX[index], drivers.HZ[index], kind);
    return { x, y: at.y + .035, z, hx: drivers.HX[index], hz: drivers.HZ[index], rise: at.rise, speed: drivers.speed[index], kind, length: DIMENSIONS[kind][0], width: DIMENSIONS[kind][1], high: ROOF_HEIGHT[kind] };
  }

  function settle(seconds) {
    const frames = Number.isFinite(seconds) ? Math.ceil(seconds * 60) : 0;
    for (let frame = 0; frame < frames; frame++) {
      const dt = Math.min(1 / 60, seconds - frame / 60);
      drivers.step(dt, activeLimit, walkers, null, null, 0, mounted);
    }
    return activeLimit;
  }

  // The wheel of the car that is ridden goes to the player: it leaves the traffic. `room` is its world, see wheel.js.
  function takeWheel(room) {
    if (mine) return mine.car;
    if (mounted < 0 || !drivers.ON[mounted]) return null;
    const index = mounted, { kind, color } = fleet[index], x = drivers.X[index], z = drivers.Z[index];
    const car = driver(kind, { x, y: groundAt(x, z), z, yaw: Math.atan2(drivers.HX[index], drivers.HZ[index]), speed: drivers.speed[index] }, room);
    drivers.remove(index); returning.delete(index);
    own.push(mine = { id: OWN + index, index, kind, color, car, roll: rolls[index], way: 0, wait: 0, slot: 0 });
    mounted = -1;
    return car;
  }
  // The boat at its landing stage: `home` is {x, z, yaw}.
  function moor(room, home) {
    const car = driver("boat", { x: home.x, y: RIVER, z: home.z, yaw: home.yaw }, room);
    own.push({ id: OWN + count + 1, index: -1, kind: "boat", color: new THREE.Color(0xffffff), car, room, home, roll: 0, way: 0, wait: 0, slot: 0 });
    return car;
  }
  // The horn of the car in hand: for some seconds those in front of it make way.
  function honk(car = mine?.car) { if (car) horn = { car, until: hours + 3.5 }; }
  // Whoever rowed it went ashore in the middle of the river: it is back at its landing stage at once.
  function boatHome() {
    const o = own.find(o => o.kind === "boat");
    if (!o || o === mine) return;
    own.splice(own.indexOf(o), 1); moor(o.room, o.home);
  }
  // The small aircraft on its stand at the airport.
  function hangar(room, home) {
    const car = flyer(home, room);
    own.push({ id: OWN + count + 2, index: -1, kind: "plane", color: new THREE.Color(0xffffff), car, room, home, roll: 0, way: 0, wait: 0, slot: 0 });
    return car;
  }
  // The tuk-tuk comes down from the sky at its lanterns. There is only one: called again it comes from there.
  function summon(room, spot) {
    let o = own.find(o => o.kind === "tuktuk");
    if (o && o === mine) return null;
    if (!o) own.push(o = { id: OWN + count, index: -1, kind: "tuktuk", color: new THREE.Color(0x27408f), roll: 0, way: 0, slot: 0 });
    o.car = driver("tuktuk", spot, room); o.car.air = true; o.car.lamps = .7;
    o.car.height = spot.y - (room.floor(spot.x, spot.z, spot.y) ?? 0); o.wait = o.way = 0; o.leaving = false;
    lanterns.reset();
    return o.car;
  }

  function planRide(from, destination) {
    const id = typeof destination === "string" ? destination : destination.id;
    const stop = stops.find((candidate) => candidate.id === id);
    const place = typeof destination === "string" ? (world[destination] || stop) : destination;
    if (!place) return polylineMetrics([]);
    const target = stop ? stopPosition(stop) : (place.at || [place.x, place.z]);
    const fromSea = Math.hypot(from[0] + 2360, from[1] - 4400) < 700;
    const cityFrom = fromSea ? SEA_CITY_EDGE : from;
    const cityTo = id === "sea" ? SEA_CITY_EDGE : target;
    let points = graphRoute(graph, engine, cityFrom, cityTo);
    if (fromSea) points = prependConnector(SOUTHERN_ROAD, points);
    if (id === "sea") points = withConnector(points, SOUTHERN_ROAD);
    if (points.length && Math.hypot(points[0][0] - from[0], points[0][1] - from[1]) > 0.25) points.unshift([...from]);
    if (points.length && Math.hypot(points.at(-1)[0] - target[0], points.at(-1)[1] - target[1]) > 2) points.push([...target]);
    return polylineMetrics(offsetRouteLeft(points));
  }

  function setParkedHidden(indices = []) {
    away = new Set(indices);
    for (let i = 0; i < stopMatrices.length; i++) stopTruckMesh.setMatrixAt(i, away.has(i) ? hidden : stopMatrices[i]);
    stopTruckMesh.instanceMatrix.needsUpdate = true;
  }

  function beginRide(from, destination, speed = 65) {
    const route = planRide(from, destination);
    const id = typeof destination === "string" ? destination : destination.id;
    let originIndex = -1, originD2 = Infinity;
    for (let i = 0; i < stops.length; i++) {
      const [x, z] = stopPosition(stops[i]), d2 = (x - from[0]) ** 2 + (z - from[1]) ** 2;
      if (d2 < originD2) { originD2 = d2; originIndex = i; }
    }
    const destinationIndex = stops.findIndex((stop) => stop.id === id);
    ride = { route, speed: Math.max(1, Math.min(130, speed)), distance: 0, active: route.length > 0, destination, originIndex, destinationIndex, originRestored: false };
    // Up the mountain it is eleven kilometres of bends. The ride shows the way out of the town and the last bends, and leaves out what lies between, as a film does.
    const hill = route.points.map(([x], i) => x < STEEP ? route.cumulative[i] : null).filter((d) => d !== null);
    if (hill.length && hill.at(-1) - hill[0] > 2600) ride.skip = route.points.at(-1)[0] < STEEP ? { from: hill[0] + 60, to: hill.at(-1) - 900 } : { from: hill[0] + 900, to: hill.at(-1) - 60 };
    ride.pace = ride.speed;
    setParkedHidden([originIndex, destinationIndex]);
    rideTruck.userData.initialized = false;
    return ride;
  }

  function updateRide(dt) {
    if (!ride) return null;
    let leapt = false;
    if (ride.active) {
      // Slower where the road winds.
      ride.pace += (Math.min(ride.speed, rideTruck.position.x < STEEP && rideTruck.userData.initialized ? 24 : ride.speed) - ride.pace) * (1 - Math.exp(-Math.max(0, dt) * 1.1));
      ride.distance = Math.min(ride.route.length, ride.distance + Math.max(0, dt) * ride.pace);
      rideRoll.value = rolled(rideRoll.value, Math.max(0, dt) * ride.pace, WHEEL.songthaew);
      if (ride.skip && ride.distance >= ride.skip.from) { ride.distance = ride.skip.to; ride.skip = null; ride.pace = Math.min(ride.speed, 24); rideTruck.userData.initialized = false; leapt = true; }
      if (ride.distance >= ride.route.length) ride.active = false;
    }
    const routePose = sampleRoute(ride.route, ride.distance);
    const targetPosition = new THREE.Vector3(routePose.x, groundAt(routePose.x, routePose.z) + 0.035, routePose.z);
    const destinationStop = stops[ride.destinationIndex], remaining = ride.route.length - ride.distance;
    const targetYaw = destinationStop && remaining < 8 ? (destinationStop.yaw || 0) : Math.atan2(routePose.hx, routePose.hz);
    const on = standing(routePose.x, routePose.z, Math.sin(targetYaw), Math.cos(targetYaw), "songthaew");
    const targetQuaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.atan(on.rise), targetYaw, 0, "YXZ"));
    targetPosition.y = on.y + 0.035;
    rideTruck.visible = true;
    if (!rideTruck.userData.initialized) {
      rideTruck.position.copy(targetPosition); rideTruck.quaternion.copy(targetQuaternion); rideTruck.userData.initialized = true;
    } else {
      const blend = 1 - Math.exp(-Math.max(0, dt) * 9);
      rideTruck.position.lerp(targetPosition, blend); rideTruck.quaternion.slerp(targetQuaternion, blend);
    }
    if (ride.distance > 12 && !ride.originRestored && ride.originIndex !== ride.destinationIndex) {
      setParkedHidden([ride.destinationIndex]); ride.originRestored = true;
    }
    if (rideLit) { rideHeading(); for (const list of [shine, ground]) list.rewind(); lightRide(); for (const list of [shine, ground]) list.resume(); }
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(rideTruck.quaternion);
    const pose = { x: rideTruck.position.x-forward.x*1.1, y: rideTruck.position.y + ROOF_HEIGHT.songthaew, z: rideTruck.position.z-forward.z*1.1, hx: forward.x, hz: forward.z, leapt, gap: ride.skip ? (ride.skip.from - ride.distance) / ride.pace : null, progress: routePose.progress, active: ride.active || rideTruck.position.distanceTo(targetPosition) > 0.2 };
    return pose;
  }

  return {
    group, meshes, farMeshes, closeMeshes, tuktuk, lanterns, boat, foam, lamps, shine, ground, stopTrucks, rideTruck, engine, drivers, graph, fleet, capacity:count, stops,
    get count(){return activeLimit}, get lite(){return runtimeLite},
    get walkers(){return walkers}, set walkers(value){walkers=Array.isArray(value)?value:[]},
    // Whoever is played, with position and velocity, while on foot. `waiting`: the car that stops for that one, or -1.
    get runner(){return runner}, set runner(value){runner=value},
    get waiting(){return guest},
    get blinking(){return blinking},
    // The spot that the camera has to see, or null: what drives or parks in between dissolves.
    get clear(){return clear}, set clear(value){clear=value},
    get veiled(){return veil.list},
    setLite(value=true){
      runtimeLite=Boolean(value)
      keep=Math.min(count,runtimeLite?LITE_TRAFFIC:count)
      activeLimit=Math.max(activeLimit,keep)
      localVehiclesValid=false
      return keep
    },
    update, settle, pose, nearestVehicle, bodies, doorsteps,
    mount(index) {
      mine = index >= OWN ? own.find(o => o.id === index) ?? null : null;
      mounted = index >= 0 && index < activeLimit ? index : -1;
      return riderPose();
    },
    boatHome, honk,
    dismount() {
      const pose = riderPose(); mounted = -1;
      if (mine) mine.wait = 0;
      // Nobody rows on: an empty boat stays where it is.
      if (mine?.kind === "boat") mine.car.vx = mine.car.vz = 0;
      mine = null; return pose;
    },
    takeWheel, summon, moor, hangar, follow,
    // The car in the player's hands, or null, and all that a player has had: for the map and the tests.
    get mine() { return mine?.car ?? null; }, get own() { return own; },
    // The small aircraft, wherever it is, or null.
    get wings() { return own.find(o => o.kind === "plane")?.car ?? null; },
    hang(dt, clock) { const o = own.find(o => o.kind === "tuktuk"); lanterns.update(dt, o?.car, clock, dt > 0); foam.update(dt, own.find(o => o.kind === "boat")?.car, RIVER); },
    riderPose,
    crossings, lights,
    registerStop(stop) { stops.push(stop); return stop; },
    planRide, beginRide, updateRide,
    skipRide() { if (!ride) return null; ride.distance = ride.route.length; ride.active = false; rideTruck.userData.initialized = false; return updateRide(0); },
    finishRide() { ride = null; rideTruck.visible = false; setParkedHidden(); },
    get ride() { return ride; },
    dispose() {
      scene.remove(group);
      for (const mesh of allMeshes) mesh.geometry.dispose();
      shine.dispose(); ground.dispose(); parkedGeometry.dispose(); lanterns.dispose(); foam.dispose();
      truckGeometry.dispose(); truckMaterial.dispose(); nearMaterial.dispose(); farMaterial.dispose(); lampGeometry.dispose(); lampMaterial.dispose();
    },
  };
}
