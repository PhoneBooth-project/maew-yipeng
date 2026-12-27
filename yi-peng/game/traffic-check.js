import { PerspectiveCamera } from "three";
import { readBuildings } from "./buildings.js";
import { CollisionWorld } from "./collision.js";
import { reserved, contains } from "./geography.js";
import { trafficOcclusion } from "./traffic.js";
import { buildWorld, makeFleet } from "../city/src/world.js";
import { packWorld } from "../city/src/pack.js";
import { wasmEngine } from "../city/src/wasm.js";
import { createDrivers, DIMENSIONS } from "./drivers.js";
import streets from "./shut-streets.json" with { type: "json" };

const COUNT = Math.max(1, Number.parseInt(process.env.TRAFFIC_COUNT || "6000", 10));
const SECONDS = Math.max(1 / 60, Number(process.env.TRAFFIC_SECONDS || "600"));
const MODE = (process.env.TRAFFIC_MODE || "both").toLowerCase();
const DT = 1 / 60;
const FRAMES = Math.ceil(SECONDS / DT);
const SEED = 0x59495045;
const ENGINE_SEED = SEED ^ 0x434d;
const EYE_X = 790, EYE_Z = 60, DRAW_LIMIT = 1650;
// The default walking camera faces west from the gate.
const camera = new PerspectiveCamera(54, 1440 / 900, .055, 30000);
camera.position.set(EYE_X, 2, EYE_Z);
camera.lookAt(EYE_X - 3.35, 1.5, EYE_Z);
camera.updateMatrixWorld();
const NO_WALKERS = [];
const NEAR_LIMIT = 195;
const STALL_FRAMES = Math.round(30 / DT);
const MOVE_EPSILON2 = 0.5 ** 2;
const GRID_CELL = 10;

if (!["both", "old", "new"].includes(MODE)) throw new Error("TRAFFIC_MODE must be both, old, or new");

function mulberry32(seed) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function percentile(values, p) {
  const ordered = values.slice().sort((a, b) => a - b);
  return ordered[Math.min(ordered.length - 1, Math.floor(ordered.length * p))] || 0;
}

function rectanglesOverlap(a, b, X, Z, HX, HZ, halfLength, halfWidth) {
  const dx = X[b] - X[a], dz = Z[b] - Z[a];
  const ahx = HX[a], ahz = HZ[a], bhx = HX[b], bhz = HZ[b];
  const al = halfLength[a], aw = halfWidth[a], bl = halfLength[b], bw = halfWidth[b];
  const forwardDot = ahx * bhx + ahz * bhz;
  const crossDot = ahx * bhz - ahz * bhx;
  let projection = Math.abs(dx * ahx + dz * ahz);
  if (projection >= al + bl * Math.abs(forwardDot) + bw * Math.abs(crossDot)) return false;
  projection = Math.abs(dx * ahz - dz * ahx);
  if (projection >= aw + bl * Math.abs(crossDot) + bw * Math.abs(forwardDot)) return false;
  projection = Math.abs(dx * bhx + dz * bhz);
  if (projection >= bl + al * Math.abs(forwardDot) + aw * Math.abs(crossDot)) return false;
  projection = Math.abs(dx * bhz - dz * bhx);
  return projection < bw + al * Math.abs(crossDot) + aw * Math.abs(forwardDot);
}

function makeOverlapCounter(count, halfLength, halfWidth, circumradius) {
  // Wrap grid indices only. Distances below always use the full coordinates.
  // A compact scratch grid keeps the measurement itself out of the hot cache.
  const heads = new Int32Array(256 * 256), next = new Int32Array(count);
  const result = new Int32Array(3);
  return (X, Z, HX, HZ, ON) => {
    heads.fill(-1);
    let pairs = 0, visiblePairs = 0, nearPairs = 0;
    for (let i = 0; i < count; i++) {
      if (!ON[i]) continue;
      const column = Math.floor(X[i] / GRID_CELL), row = Math.floor(Z[i] / GRID_CELL);
      const ownCell = (column & 255) * 256 + (row & 255);
      for (let c = column - 1; c <= column + 1; c++) {
        for (let r = row - 1; r <= row + 1; r++) {
          for (let j = heads[(c & 255) * 256 + (r & 255)]; j >= 0; j = next[j]) {
            const radius = circumradius[i] + circumradius[j];
            const dx = X[i] - X[j], dz = Z[i] - Z[j];
            if (Math.abs(dx) > radius || Math.abs(dz) > radius || !rectanglesOverlap(i, j, X, Z, HX, HZ, halfLength, halfWidth)) continue;
            pairs++;
            const di2 = (X[i] - EYE_X) ** 2 + (Z[i] - EYE_Z) ** 2;
            const dj2 = (X[j] - EYE_X) ** 2 + (Z[j] - EYE_Z) ** 2;
            if (di2 <= DRAW_LIMIT ** 2 || dj2 <= DRAW_LIMIT ** 2) visiblePairs++;
            if (di2 <= NEAR_LIMIT ** 2 || dj2 <= NEAR_LIMIT ** 2) nearPairs++;
          }
        }
      }
      next[i] = heads[ownCell];
      heads[ownCell] = i;
    }
    result[0] = pairs; result[1] = visiblePairs; result[2] = nearPairs;
    return result;
  };
}

function dimensionsFor(fleet) {
  const halfLength = new Float64Array(fleet.length), halfWidth = new Float64Array(fleet.length);
  const circumradius = new Float64Array(fleet.length);
  for (let i = 0; i < fleet.length; i++) {
    const dimensions = DIMENSIONS[fleet[i].kind];
    if (!dimensions) throw new Error(`No dimensions for ${fleet[i].kind}`);
    halfLength[i] = dimensions[0] / 2;
    halfWidth[i] = dimensions[1] / 2;
    circumradius[i] = Math.hypot(halfLength[i], halfWidth[i]);
  }
  return { halfLength, halfWidth, circumradius };
}

function measure(name, simulation, fleet) {
  const { halfLength, halfWidth, circumradius } = dimensionsFor(fleet);
  const countOverlaps = makeOverlapCounter(COUNT, halfLength, halfWidth, circumradius);
  const previousX = new Float64Array(COUNT), previousZ = new Float64Array(COUNT);
  const previousHX = new Float64Array(COUNT), previousHZ = new Float64Array(COUNT);
  const previousSpeed = new Float64Array(COUNT), previousGeneration = new Uint32Array(COUNT);
  const anchorX = new Float64Array(COUNT), anchorZ = new Float64Array(COUNT);
  const lastMoved = new Int32Array(COUNT), initialized = new Uint8Array(COUNT);
  const timings = new Float64Array(FRAMES);
  let overlapSum = 0, visibleOverlapSum = 0, nearOverlapSum = 0;
  let maximumOverlaps = 0, maximumVisibleOverlaps = 0, maximumNearOverlaps = 0;
  let maximumJump = 0, maximumJumpAll = 0, maximumTurn = 0, maximumTurnAll = 0;
  let maximumStalled = 0, speedSum = 0, speedSamples = 0, relocationCount = 0;

  for (let frame = 0; frame < FRAMES; frame++) {
    const started = performance.now();
    simulation.step(DT);
    timings[frame] = performance.now() - started;
    const { X, Z, HX, HZ, speed, ON, respawns } = simulation;
    const overlaps = countOverlaps(X, Z, HX, HZ, ON);
    overlapSum += overlaps[0]; visibleOverlapSum += overlaps[1]; nearOverlapSum += overlaps[2];
    maximumOverlaps = Math.max(maximumOverlaps, overlaps[0]);
    maximumVisibleOverlaps = Math.max(maximumVisibleOverlaps, overlaps[1]);
    maximumNearOverlaps = Math.max(maximumNearOverlaps, overlaps[2]);
    let stalled = 0;

    for (let i = 0; i < COUNT; i++) {
      if (!ON[i]) continue;
      speedSum += speed[i]; speedSamples++;
      const generation = respawns[i] >>> 0;
      if (!initialized[i] || generation !== previousGeneration[i]) {
        if (initialized[i]) relocationCount++;
        initialized[i] = 1; anchorX[i] = previousX[i] = X[i]; anchorZ[i] = previousZ[i] = Z[i];
        previousHX[i] = HX[i]; previousHZ[i] = HZ[i]; previousSpeed[i] = speed[i];
        previousGeneration[i] = generation; lastMoved[i] = frame;
        continue;
      }
      const dx = X[i] - previousX[i], dz = Z[i] - previousZ[i];
      const distance = Math.sqrt(dx * dx + dz * dz);
      const excess = Math.max(0, distance - Math.max(previousSpeed[i], speed[i]) * DT);
      const dot = Math.max(-1, Math.min(1, previousHX[i] * HX[i] + previousHZ[i] * HZ[i]));
      const turn = Math.acos(dot) * 180 / Math.PI;
      const visible = (X[i] - EYE_X) ** 2 + (Z[i] - EYE_Z) ** 2 <= DRAW_LIMIT ** 2;
      maximumJumpAll = Math.max(maximumJumpAll, excess); maximumTurnAll = Math.max(maximumTurnAll, turn);
      if (visible) { maximumJump = Math.max(maximumJump, excess); maximumTurn = Math.max(maximumTurn, turn); }
      if ((X[i] - anchorX[i]) ** 2 + (Z[i] - anchorZ[i]) ** 2 > MOVE_EPSILON2) {
        anchorX[i] = X[i]; anchorZ[i] = Z[i]; lastMoved[i] = frame;
      } else if (frame - lastMoved[i] >= STALL_FRAMES) stalled++;
      previousX[i] = X[i]; previousZ[i] = Z[i]; previousHX[i] = HX[i]; previousHZ[i] = HZ[i];
      previousSpeed[i] = speed[i]; previousGeneration[i] = generation;
    }
    maximumStalled = Math.max(maximumStalled, stalled);
    if ((frame + 1) % 3600 === 0) process.stderr.write(`${name}: ${(frame + 1) / 3600} simulated minute(s)\n`);
  }

  return {
    name,
    meanOverlaps: overlapSum / FRAMES,
    overlapPercent: overlapSum / FRAMES / COUNT * 100,
    maximumOverlaps,
    meanVisibleOverlaps: visibleOverlapSum / FRAMES,
    maximumVisibleOverlaps,
    meanNearOverlaps: nearOverlapSum / FRAMES,
    maximumNearOverlaps,
    maximumJump, maximumJumpAll, maximumTurn, maximumTurnAll,
    maximumStalled,
    stalledPercent: maximumStalled / COUNT * 100,
    meanSpeed: speedSamples ? speedSum / speedSamples : 0,
    medianMs: percentile(timings, 0.5),
    p99Ms: percentile(timings, 0.99),
    relocationCount,
  };
}

async function oldSimulation(graph, fleet) {
  const packed = packWorld(graph, fleet, (vehicle) => vehicle.id);
  const bytes = await Bun.file(new URL("../city/engine.wasm", import.meta.url)).arrayBuffer();
  const engine = await wasmEngine(bytes, packed, ENGINE_SEED);
  engine.step(COUNT, 0, 1, 1, COUNT);
  engine.sync();
  while (engine.ON.reduce((sum, on) => sum + on, 0) < COUNT) {
    engine.step(COUNT, 0, 1, 1, COUNT);
    engine.sync();
  }
  const X = new Float64Array(COUNT), Z = new Float64Array(COUNT);
  const speed = new Float64Array(COUNT), respawns = new Uint32Array(COUNT), previousOn = new Uint8Array(engine.ON);
  const cachedTrip = new Uint32Array(COUNT).fill(0xffffffff), cachedPi = new Uint32Array(COUNT).fill(0xffffffff);
  const currentEdge = new Uint32Array(COUNT), laneOffset = new Float64Array(COUNT);
  const updatePose = () => {
    for (let i = 0; i < COUNT; i++) {
      if (!engine.ON[i]) continue;
      if (!previousOn[i]) respawns[i]++;
      previousOn[i] = 1;
      if (cachedTrip[i] !== engine.TRIP[i] || cachedPi[i] !== engine.PI[i]) {
        cachedTrip[i] = engine.TRIP[i]; cachedPi[i] = engine.PI[i];
        currentEdge[i] = engine.path(i)[engine.PI[i]];
        const road = graph.edges[currentEdge[i]]?.road;
        if (road?.one) {
          const lanes = Math.max(1, Number(road.lanes) || 1);
          laneOffset[i] = Math.min(2.1, 0.65 + (lanes - 1) * 1.25);
        } else laneOffset[i] = 0;
      }
      X[i] = engine.X[i] + engine.HZ[i] * laneOffset[i];
      Z[i] = engine.Z[i] - engine.HX[i] * laneOffset[i];
      speed[i] = (graph.edges[currentEdge[i]]?.v || 0) * fleet[i].k;
    }
    for (let i = 0; i < COUNT; i++) if (!engine.ON[i]) previousOn[i] = 0;
  };
  updatePose();
  return {
    X, Z, speed, respawns,
    get HX() { return engine.HX; },
    get HZ() { return engine.HZ; },
    get ON() { return engine.ON; },
    step(dt) { engine.step(COUNT, dt, Math.min(1, dt * 6), 1, 50); engine.sync(); updatePose(); },
  };
}

async function newSimulation(graph, fleet, random) {
  const { cuts, own } = reserved(Object.values(await Bun.file(new URL("../world.json", import.meta.url)).json()));
  const outlines = readBuildings(await Bun.file(new URL("../city/buildings.bin", import.meta.url)).arrayBuffer());
  const insideCut = (x, z) => [...cuts, ...own].some(rect => contains(rect, x, z));
  const collision = new CollisionWorld({ insideCut });
  const drivers = createDrivers(graph, fleet, random, trafficOcclusion(collision.addBuildingOutlines(outlines)));
  return {
    ...drivers,
    step(dt) { drivers.step(dt, COUNT, NO_WALKERS, null, camera.position, DRAW_LIMIT, -1, camera); },
  };
}

function number(value, digits = 3) { return Number(value).toFixed(digits); }

function print(results) {
  const rows = results.map((result) => ({
    way: result.name,
    "overlaps mean": `${number(result.meanOverlaps)} (${number(result.overlapPercent)}%)`,
    "overlaps max": result.maximumOverlaps,
    "visible mean/max": `${number(result.meanVisibleOverlaps)}/${result.maximumVisibleOverlaps}`,
    "near mean/max": `${number(result.meanNearOverlaps)}/${result.maximumNearOverlaps}`,
    "jump m visible/all": `${number(result.maximumJump)}/${number(result.maximumJumpAll)}`,
    "turn ° visible/all": `${number(result.maximumTurn, 2)}/${number(result.maximumTurnAll, 2)}`,
    "stalled max": `${result.maximumStalled} (${number(result.stalledPercent)}%)`,
    "speed m/s": number(result.meanSpeed),
    "median/p99 ms": `${number(result.medianMs)}/${number(result.p99Ms)}`,
    relocations: result.relocationCount,
  }));
  console.table(rows);
  if (results.length === 2) {
    const old = results.find((result) => result.name === "old"), current = results.find((result) => result.name === "new");
    console.log(`new mean speed is ${number(current.meanSpeed / old.meanSpeed * 100, 1)}% of old`);
  }
  console.log(`visible = within ${DRAW_LIMIT} m of Tha Phae; near = within ${NEAR_LIMIT} m; relocations are excluded from jump, turn, and stall continuity`);
}

const city = await Bun.file(new URL("../city/city.json", import.meta.url)).json();
const random = mulberry32(SEED), graph = buildWorld(city, random, streets);
const fleet = makeFleet(graph, COUNT, random).fleet;
const results = [];
console.log(`traffic check: ${COUNT} cars, ${SECONDS}s at 60 fps, ${MODE}`);
if (MODE === "old" || MODE === "both") results.push(measure("old", await oldSimulation(graph, fleet), fleet));
if (MODE === "new" || MODE === "both") results.push(measure("new", await newSimulation(graph, fleet, random), fleet));
print(results);
