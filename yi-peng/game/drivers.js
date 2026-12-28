// Metres, seconds, +z south. Body envelopes include the bumpers, steps and wheels.
import { roadWidth } from "./geography.js";

export const DIMENSIONS = {
  car: [4.64, 2.16], truck: [7.38, 2.5], bus: [9.2, 2.62], songthaew: [5.82, 2.16], scooter: [1.95, .74],
  tuktuk: [3.3, 1.5], boat: [14.5, 2.9], plane: [8.3, 1.3],   // only in the hands of the player, see wheel.js and wings.js
};
const CLOSE = 90, FORGOTTEN = 20, WEDGED = 12;   // metres, seconds, seconds: see decide() and move()
const RING = 32, MASK = RING - 1;
const CELL = 20, STRIDE = 512;
const cell = (x, z) => (Math.floor(x / CELL) & 511) + (Math.floor(z / CELL) & 511) * STRIDE;
const empty = [];

// Tables indexed by directed edge. Lane 0 is the cruising lane on the left.
function roads(graph) {
  const n = graph.edges.length, nn = graph.nodeList.length;
  const real = () => new Float64Array(n);
  const ax = real(), az = real(), ux = real(), uz = real(), len = real(), limit = real();
  const lanes = new Uint8Array(n), left = real(), shoulder = real(), pitch = real();
  const end = new Int32Array(n), incoming = new Uint8Array(nn), junction = new Uint8Array(nn);
  const start = [], downtown = [];
  for (const e of graph.edges) {
    const {a, b, road, id: k} = e;
    end[k] = b.id; ax[k] = a.x; az[k] = a.z; len[k] = e.len;
    ux[k] = (b.x - a.x) / e.len; uz[k] = (b.z - a.z) / e.len;
    // Free-flow cruising speed on a clear soi is about 30 km/h.
    limit[k] = Math.max(8.33, e.v);
    const m = lanes[k] = e.narrow ? 1 : Math.max(1, Math.floor((road.lanes || 1) / (road.one ? 1 : 2)));
    const width = roadWidth(road);
    pitch[k] = Math.min(3.3, width / (road.one ? m : m * 2));
    left[k] = road.one ? (m - 1) * pitch[k] / 2
      : Math.max(Math.min(1.25, width / 2 - 1.1), Math.min(width / 2 - 1.32, (m - 1) * pitch[k] + 2.4));
    shoulder[k] = width / 2;
    if (!a.ok || !b.ok) continue;
    incoming[b.id]++;
    if (e.len >= 20 && a.area) {
      start.push(k);
      if (a.down) downtown.push(k);
    }
  }
  for (const node of graph.usable) {
    const out = node.out.filter(e => e.b.ok);
    if (out.length >= 3 || incoming[node.id] > 2 ||
        (incoming[node.id] > 1 && (out.length < 2 || out.some(e => e.road.one)))) junction[node.id] = 1;
  }
  return {ax, az, ux, uz, len, limit, lanes, left, shoulder, pitch, junction, end, start, downtown};
}

// `lights`: the clock of the traffic lights, see signalClock in crossings.js.
export function createDrivers(graph, fleet, random, hidden = null, lights = null) {
  const {edges} = graph, n = fleet.length;
  const {ax, az, ux, uz, len, limit, lanes, left, shoulder, pitch, junction, end, start, downtown} = roads(graph);
  const real = () => new Float64Array(n), ids = () => new Int32Array(n).fill(-1);
  const X = real(), Z = real(), HX = real(), HZ = real(), speed = real(), target = real();
  const half = real(), width = real(), factor = real(), distance = real(), stopped = real();
  const edge = ids(), lane = new Uint8Array(n), ON = new Uint8Array(n), respawns = new Uint32Array(n);
  const path = new Int32Array(n * RING), head = new Uint8Array(n), count = new Uint8Array(n), ahead = real();
  const anchorX = real(), anchorZ = real(), lastMove = real(), retry = real(), unseen = real();
  const previous = ids(), previousLane = ids();
  const from = ids(), change = real(), cooldown = real();
  const pull = real(), pullGoal = real(), brakeAt = real().fill(Infinity), pedestrian = new Uint8Array(n);
  const at = (i, k) => path[i * RING + ((head[i] + k) & MASK)];

  // Intrusive lists avoid sorting the whole fleet. Only cars crossing the end of
  // an edge or a grid boundary need to be re-linked. -1 marks an empty list.
  const first = new Int32Array(edges.length).fill(-1), next = ids();
  const cells = new Int32Array(STRIDE * STRIDE).fill(-1), neighbour = ids(), tile = ids();
  function unlink(list, link, key, i) {
    let j = list[key];
    if (j === i) list[key] = link[i];
    else {
      while (j >= 0 && link[j] !== i) j = link[j];
      if (j >= 0) link[j] = link[i];
    }
  }
  function locate(i, key) {
    if (tile[i] >= 0) unlink(cells, neighbour, tile[i], i);
    tile[i] = key; neighbour[i] = cells[key]; cells[key] = i;
  }
  function enter(i, k) {
    if (edge[i] >= 0) unlink(first, next, edge[i], i);
    edge[i] = k; next[i] = first[k]; first[k] = i;
  }

  function choose(i, k) {
    const road = edges[k], node = road.b, out = node.out;
    let best = -1, reverse = -1, sum = 0;
    const outside = fleet[i].down ? !node.down : !node.area;
    for (let t = 0; t < out.length; t++) {
      const e = out[t], b = e.b, j = e.id;
      if (!b.ok) continue;
      if (b === road.a) { reverse = j; continue; }
      const dot = ux[k] * ux[j] + uz[k] * uz[j];
      let weight = (dot > .9 ? 6 : dot > .45 ? 2 : dot > -.6 ? 1 : .18) * (e.v > 8 ? 2.2 : 1);
      // A stopped queue at the next junction is a reason to take another street.
      for (let car = first[j]; car >= 0; car = next[car]) {
        if (car < active && speed[car] < 2) { weight *= .12; break; }
      }
      if (outside) {
        const inward = -(node.x * ux[j] + node.z * uz[j]) / (Math.sqrt(node.x ** 2 + node.z ** 2) || 1);
        weight *= (1.1 + inward) ** 4;
      }
      if (b.out.length === 1 && b.out[0].b === node) weight *= .15;
      sum += weight;
      if (best < 0 || random() * sum < weight) best = j;
    }
    return best >= 0 ? best : reverse;
  }

  function plan(i) {
    // Keep at least one successor even on very long uninterrupted stretches.
    while (count[i] < RING && (count[i] < 2 || ahead[i] - distance[i] < 80)) {
      const k = choose(i, at(i, count[i] - 1));
      if (k < 0) break;
      path[i * RING + ((head[i] + count[i]) & MASK)] = k;
      count[i]++; ahead[i] += len[k];
    }
  }

  // A second line of defence for unconnected map crossings, long overhangs on
  // bends and different lanes converging. Test each proposed pose against the
  // current (already committed) poses, using the four separating axes.
  let active = n, obstruction = -1;
  const clearUntil = real(), scanAt = real(), straightUntil = real();
  const creepUntil = real(), dodgeX = real(), dodgeZ = real(), holdUntil = real(), slipUntil = real();
  // Cache nearby IDs, not poses. Recheck the four separating axes against
  // each live pose until the next broad-phase search. On crowded streets
  // overflow falls back to the grid, so there is no cap on the cars tested.
  const candidates = new Int32Array(n * 4), nearby = new Uint8Array(n).fill(5);
  function overlaps(i, j, dx, dz, hx, hz) {
    if (dx * dx + dz * dz > (half[i] + half[j] + .8) ** 2) return false;
    const c = Math.abs(hx * HX[j] + hz * HZ[j]), s = Math.abs(hx * HZ[j] - hz * HX[j]);
    if (Math.abs(dx * hz - dz * hx) >= width[i] + width[j] * c + half[j] * s + .03 ||
        Math.abs(dx * hx + dz * hz) >= half[i] + half[j] * c + width[j] * s + .03 ||
        Math.abs(dx * HZ[j] - dz * HX[j]) >= width[j] + width[i] * c + half[i] * s + .03 ||
        Math.abs(dx * HX[j] + dz * HZ[j]) >= half[j] + half[i] * c + width[i] * s + .03) return false;
    if (now < slipUntil[i] && speed[j] < .5 && !pedestrian[j]) return false;
    obstruction = j;
    return true;
  }

  function occupied(i, x, z, hx, hz, spawn) {
    // Even two oncoming vehicles at maximum speed cannot close the extra
    // eight metres in the next 120 ms. A restart also leaves this margin.
    if (!spawn && now < scanAt[i] && nearby[i] <= 4) {
      for (let p = i * 4, end = p + nearby[i]; p < end; p++) {
        const j = candidates[p];
        if (j < active && overlaps(i, j, X[j] - x, Z[j] - z, hx, hz)) return true;
      }
      return false;
    }
    const scan = !spawn && now >= scanAt[i];
    let found = 0, blocked = false;
    const r = spawn ? 19 : half[i] + (scan ? 13.5 : 5.3);
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let v = z0; v <= z1; v++) for (let u = x0; u <= x1; u++) {
      const key = (u & 511) + (v & 511) * STRIDE;
      for (let j = cells[key]; j >= 0; j = neighbour[j]) {
        if (j === i || j >= active) continue;
        const dx = X[j] - x, dz = Z[j] - z, d2 = dx * dx + dz * dz;
        if (spawn) {
          if (d2 < (half[i] + half[j] + (ON[i] ? 9 : 4)) ** 2) return true;
          continue;
        }
        if (d2 > (half[i] + half[j] + 8.8) ** 2) continue;
        if (scan && found < 5) {
          if (found < 4) candidates[i * 4 + found] = j;
          found++;
        }
        if (!blocked && overlaps(i, j, dx, dz, hx, hz)) blocked = true;
      }
    }
    if (scan) {
      nearby[i] = found; scanAt[i] = now + .12;
      if (!found) clearUntil[i] = scanAt[i];
    }
    return blocked;
  }

  // Waiting cars form a FIFO per node. Once admitted, keep the reservation
  // until the tail has cleared it. A long vehicle can span several short links.
  const nn = graph.nodeList.length, slots = 6;
  const owners = new Int32Array(nn).fill(-1), queue = new Int32Array(nn).fill(-1);
  const phase = new Float64Array(nn), waiting = ids(), behind = ids(), odometer = real();
  const claim = new Int32Array(n * slots).fill(-1), link = new Int32Array(n * slots);
  const approach = new Int32Array(n * slots), exit = new Int32Array(n * slots);
  const release = new Float64Array(n * slots), held = new Uint8Array(n);
  const wish = ids(), full = new Uint8Array(n);   // of a waiting car: the street it wants, and that there is no room in it yet
  let now = 0;
  // The horn: {x, z, hx, hz, r}, the car that sounds it and half its width, or null. How far it is heard, in metres.
  let horn = null; const HORN = 34;

  function dequeue(i) {
    const node = waiting[i];
    if (node < 0) return;
    unlink(queue, behind, node, i);
    waiting[i] = -1;
  }
  function drop(i, all) {
    if (all) dequeue(i);
    if (!held[i]) return;
    for (let s = i * slots; s < (i + 1) * slots; s++) {
      if (claim[s] < 0 || (!all && release[s] > odometer[i])) continue;
      unlink(owners, link, claim[s], s);
      claim[s] = -1;
      held[i]--;
    }
  }
  function compatible(s, a, b) {
    const other = approach[s];
    if (other === a) return exit[s] === b;
    // Both going straight on opposite sides of one road.
    return ux[other] * ux[a] + uz[other] * uz[a] < -.95 &&
      ux[a] * ux[b] + uz[a] * uz[b] > .95 &&
      ux[other] * ux[exit[s]] + uz[other] * uz[exit[s]] > .95;
  }
  // `room`: there is a place behind the junction. Without one a car keeps its turn, or a steady stream from another street
  // would never let it in, and only those who want the same street wait for it.
  function reserve(i, a, b, d, room) {
    const node = end[a];
    let open = true;
    for (let s = owners[node]; s >= 0; s = link[s]) {
      if (Math.floor(s / slots) === i) return true;
      if (!compatible(s, a, b)) open = false;
    }
    if (waiting[i] !== node) dequeue(i);
    wish[i] = b; full[i] = room ? 0 : 1;
    if (stopped[i] < 12 && (owners[node] < 0 || now - phase[node] > 3)) {
      for (let j = queue[node]; j >= 0 && j !== i && open; j = behind[j]) if (!full[j] || wish[j] === b) open = false;
    }
    if (!room || !open || held[i] === slots) {
      if (waiting[i] < 0) {
        waiting[i] = node; behind[i] = -1;
        let j = queue[node];
        if (j < 0) queue[node] = i;
        else {
          while (behind[j] >= 0) j = behind[j];
          behind[j] = i;
        }
      }
      return false;
    }
    dequeue(i);
    let s = i * slots;
    while (claim[s] >= 0) s++;
    if (owners[node] < 0) phase[node] = now;
    link[s] = owners[node]; owners[node] = s; claim[s] = node;
    approach[s] = a; exit[s] = b; release[s] = odometer[i] + d + half[i] + 5;
    held[i]++;
    return true;
  }

  // One car can be asked to stop for somebody who runs after it. It does not stop on a junction, and it lets go of the one
  // ahead when there is room to stop before it.
  let guest = -1, caller = null;
  function canStop(i) {
    for (let s = i * slots; held[i] && s < (i + 1) * slots; s++) {
      if (claim[s] < 0) continue;
      const node = graph.nodeList[claim[s]], along = (node.x - X[i]) * HX[i] + (node.z - Z[i]) * HZ[i];
      if (along > -half[i] - 5 && along < half[i] + 6 + speed[i] ** 2 / 7) return false;
    }
    drop(i, true);
    return true;
  }

  // Takes a car off the streets for good.
  function remove(i) {
    drop(i, true);
    if (edge[i] >= 0) unlink(first, next, edge[i], i);
    if (tile[i] >= 0) unlink(cells, neighbour, tile[i], i);
    edge[i] = tile[i] = -1; ON[i] = 0; speed[i] = target[i] = 0;
  }

  function spawn(i, eye, drawLimit = 0) {
    const vehicle = fleet[i], pool = vehicle.down && downtown.length ? downtown : start;
    const out = vehicle.node.out;
    for (let attempt = 0; attempt < 100; attempt++) {
      const k = attempt === 0 || !pool.length ? out[Math.floor(random() * out.length)]?.id
        : pool[Math.floor(random() * pool.length)];
      if (k == null || !edges[k].b.ok || (len[k] < 20 && pool.length)) continue;
      const margin = Math.min(9, len[k] * .35);
      const d = margin + random() * (len[k] - 2 * margin);
      const l = Math.floor(random() * lanes[k]), offset = left[k] - pitch[k] * l;
      const x = ax[k] + ux[k] * d + uz[k] * offset, z = az[k] + uz[k] * d - ux[k] * offset;
      if (eye && (x - eye.x) ** 2 + (z - eye.z) ** 2 <= drawLimit ** 2) continue;
      if (occupied(i, x, z, ux[k], uz[k], true)) continue;
      put(i, k, d, l, x, z, limit[k] * factor[i] * .86);
      return;
    }
  }
  function put(i, k, d, l, x, z, v) {
    drop(i, true); enter(i, k); locate(i, cell(x, z));
    previous[i] = -1; distance[i] = d; lane[i] = l;
    anchorX[i] = x; anchorZ[i] = z; lastMove[i] = now;
    X[i] = x; Z[i] = z; HX[i] = ux[k]; HZ[i] = uz[k];
    speed[i] = target[i] = v;
    straightUntil[i] = len[k] - 6;
    nearby[i] = 5; clearUntil[i] = 0; scanAt[i] = now + ((i * 5) & 7) / 60;
    creepUntil[i] = dodgeX[i] = dodgeZ[i] = holdUntil[i] = slipUntil[i] = 0;
    stopped[i] = change[i] = pull[i] = pullGoal[i] = unseen[i] = 0;
    from[i] = -1; cooldown[i] = now + 1; brakeAt[i] = Infinity;
    path[i * RING] = k; head[i] = 0; count[i] = 1; ahead[i] = len[k];
    plan(i);
    if (ON[i]) respawns[i]++;
    ON[i] = 1;
  }

  // A car that somebody had borrowed goes back to its driver: into the nearest lane that leads where it points. False while
  // there is no road beside it, or no room. It starts from a standstill.
  function rejoin(i, x, z, hx, hz, reach = 9) {
    let best = -1, cost = reach, on = 0;
    for (let k = 0; k < edges.length; k++) {
      const dx = x - ax[k], dz = z - az[k], d = dx * ux[k] + dz * uz[k];
      if (d < Math.min(4, len[k] * .3) || d > len[k] - Math.min(4, len[k] * .3) || !edges[k].b.ok) continue;
      const c = Math.abs(dx * uz[k] - dz * ux[k] - left[k]) + 5 * (1 - hx * ux[k] - hz * uz[k]);
      if (c < cost) { best = k; cost = c; on = d; }
    }
    if (best < 0) return false;
    const k = best, side = dxSide(x, z, k), l = Math.max(0, Math.min(lanes[k] - 1, Math.round((left[k] - side) / pitch[k])));
    const offset = left[k] - pitch[k] * l, px = ax[k] + ux[k] * on + uz[k] * offset, pz = az[k] + uz[k] * on - ux[k] * offset;
    if (occupied(i, px, pz, ux[k], uz[k], true)) return false;
    put(i, k, on, l, px, pz, 0);
    return true;
  }
  // How far left of the middle of a street a spot is.
  const dxSide = (x, z, k) => (x - ax[k]) * uz[k] - (z - az[k]) * ux[k];

  for (let i = 0; i < n; i++) {
    const size = DIMENSIONS[fleet[i].kind];
    half[i] = size[0] / 2; width[i] = size[1] / 2; factor[i] = fleet[i].k;
    spawn(i, null);
  }

  // During the two-second transition a car occupies both queues. Require
  // enough road on either side to see a fast car approaching from behind.
  function canChange(i, l) {
    const k = edge[i], d = distance[i];
    if (d < 25 || len[k] - d < 10 + speed[i] * 2 || l < 0 || l >= lanes[k]) return false;
    for (let j = first[k]; j >= 0; j = next[j]) {
      if (j === i || j >= active || (lane[j] !== l && from[j] !== l)) continue;
      const delta = distance[j] - d, gap = Math.abs(delta) - half[i] - half[j];
      if (delta < 0 ? gap < 3 + speed[j] * .9 + Math.max(0, speed[j] - speed[i]) * 2
                    : gap < 3 + speed[i] + Math.max(0, speed[i] - speed[j]) * 2) return false;
    }
    return true;
  }

  // Nobody changes into the car that a player drives, nor into anybody on foot.
  function beside(i, l, walkers) {
    const k = edge[i], goal = left[k] - pitch[k] * l;
    for (const w of walkers) {
      const dx = w.x - X[i], dz = w.z - Z[i], r = w.r ?? .55;
      if (Math.abs(dx * HX[i] + dz * HZ[i]) < half[i] + r + 3 + speed[i] * .5 && Math.abs(dxSide(w.x, w.z, k) - goal) < width[i] + r + .5) return true;
    }
    return false;
  }

  function changeLane(i, l) {
    from[i] = lane[i]; lane[i] = l; change[i] = 0; cooldown[i] = now + 3;
  }

  // How fast one may go `gap` metres behind a car with speed `other`.
  function follow(gap, other) {
    const space = Math.max(0, gap - 2);
    return Math.min(Math.sqrt(other ** 2 + 7 * space), Math.max(0, (space + other * .8) / 1.9), space * 2);
  }

  // The reaction interval is staggered. All poses are integrated every frame.
  // Check the whole route ahead, including edges shorter than a vehicle.
  function decide(i, walkers, truck, eye, drawLimit, mounted, camera) {
    if ((X[i] - anchorX[i]) ** 2 + (Z[i] - anchorZ[i]) ** 2 > 1) {
      lastMove[i] = now; anchorX[i] = X[i]; anchorZ[i] = Z[i];
    } else if (now - lastMove[i] > 14 && now > retry[i] && !pedestrian[i] && i !== mounted && eye) {
      // A car that is stuck starts again somewhere else, but nobody may miss it: not close to the camera, and only after it
      // was out of sight for as long as it takes to run there.
      retry[i] = now + 1;
      const d2 = (X[i] - eye.x) ** 2 + (Z[i] - eye.z) ** 2;
      if (d2 > drawLimit ** 2) spawn(i, eye, drawLimit);
      else if (d2 < CLOSE ** 2 || !hidden?.(eye, X[i], Z[i], camera)) unseen[i] = 0;
      else if (!unseen[i]) unseen[i] = now;
      else if (now - unseen[i] > FORGOTTEN) spawn(i, eye, drawLimit);
    }
    // On its way to the caller a car drives on as usual until it is almost there.
    const toCaller = i === guest ? (caller.x - X[i]) * HX[i] + (caller.z - Z[i]) * HZ[i] : 0;
    const called = i === guest && toCaller < half[i] + 8 + speed[i] ** 2 / 6, waits = called && canStop(i);
    if (ahead[i] - distance[i] < 65) plan(i);
    let v = limit[edge[i]] * factor[i], d = -distance[i], l = lane[i];
    drop(i, false);
    let gap = Infinity, lead = -1;
    // Where lanes end, those who go on together take turns: whoever is ahead goes first, the others fall in behind.
    let zip = Infinity, zipper = -1, seam = 0;
    brakeAt[i] = Infinity;
    let crossing = -1, stop = Infinity, red = Infinity;
    for (let t = 0; t < count[i] && d < 45; t++) {
      const k = at(i, t);
      l = Math.min(l, lanes[k] - 1);
      const onward = t + 1 < count[i] && d + len[k] < 45 ? at(i, t + 1) : -1;
      const last = onward >= 0 && lanes[onward] < lanes[k] ? lanes[onward] - 1 : 9;
      for (let j = first[k]; j >= 0; j = next[j]) {
        if (j === i || j >= active) continue;
        const delta = d + distance[j], room = delta - half[i] - half[j];
        if (lane[j] === l || from[j] === l || lane[j] === from[i]) {
          if (delta > 0 && room < gap) { gap = room; lead = j; }
        } else if (l >= last && lane[j] >= last && room < zip && (delta > 0 || delta === 0 && j < i) && at(j, 1) === onward) {
          zip = room; zipper = j; seam = d + len[k];
        }
      }
      d += len[k];
      if (lights) {
        // A red light ends the look ahead. Whoever cannot stop before the line any more, or is on the crossing already, drives on.
        const back = lights.halt(end[k], k, ux[k], uz[k]), space = d - back - half[i];
        if (back >= 0 && space > -1 && speed[i] ** 2 < 9 * (space + 2) && canStop(i)) { red = Math.max(0, space); break; }
      }
      if (d > 45 || t + 1 === count[i]) break;
      const b = at(i, t + 1), dot = ux[k] * ux[b] + uz[k] * uz[b];
      if (crossing < 0 && !waits && junction[end[k]] && (d < 16 + speed[i] * 1.45 || waiting[i] === end[k])) {
        let mine = false;
        for (let s = owners[end[k]]; s >= 0; s = link[s]) {
          if (Math.floor(s / slots) === i) { mine = true; break; }
        }
        if (!mine) { crossing = t; stop = d; }
      }
      if (dot < .95) {
        const bend = dot < -.5 ? 2.7 : dot < .15 ? 4.5 : 4.5 + dot * 5;
        v = Math.min(v, Math.sqrt(bend * bend + 7 * Math.max(0, d - 5)));
      }
    }
    if (crossing >= 0) {
      const clear = gap > stop + half[i] + 6;
      if (!reserve(i, at(i, crossing), at(i, crossing + 1), stop, clear)) {
        const space = Math.max(0, stop - half[i] - 9);
        brakeAt[i] = odometer[i] + space;
        v = Math.min(v, Math.sqrt(8 * space), space * 2);
      }
    } else if (waiting[i] >= 0) dequeue(i);
    if (lanes[edge[i]] > 1 && now >= cooldown[i] && from[i] < 0 && speed[i] > 4 && !pull[i]) {
      if (lead >= 0 && gap < 32 && speed[lead] + 1.2 < v && canChange(i, lane[i] + 1) && !beside(i, lane[i] + 1, walkers)) {
        changeLane(i, lane[i] + 1);
      } else if (lane[i] && canChange(i, lane[i] - 1) && !beside(i, lane[i] - 1, walkers)) changeLane(i, lane[i] - 1);
    }
    if (lead >= 0) v = Math.min(v, follow(gap, speed[lead]));
    if (zipper >= 0) {
      // Side by side: drop back until there is a gap to fall into, and do not go past the end of the lane before that.
      if (zip < 2) v = Math.min(v, Math.max(0, speed[zipper] - (2 - zip) * Math.max(1, speed[i]) / Math.max(2, seam)), Math.sqrt(8 * Math.max(0, seam - half[i] - 3)));
      else v = Math.min(v, follow(zip, speed[zipper]));
    }
    if (stopped[i] > 9 && !pedestrian[i]) creepUntil[i] = now + 5;
    if (now < creepUntil[i] && Math.min(gap, zip) > 1.25 && v < .9) {
      // Edge forward to the sight line, never into a conflicting reservation.
      if (brakeAt[i] !== Infinity) brakeAt[i] = odometer[i] + Math.max(0, stop - half[i] - 7.5);
      v = .9;
    }
    pullGoal[i] = 0;
    if (truck) {
      const dx = X[i] - truck.x, dz = Z[i] - truck.z;
      const along = dx * truck.hx + dz * truck.hz;
      if (along >= -4 && along <= 62 && HX[i] * truck.hx + HZ[i] * truck.hz > .83 &&
          Math.abs(dx * truck.hz - dz * truck.hx) < shoulder[edge[i]] + 1) {
        const k = edge[i];
        pullGoal[i] = Math.max(0, shoulder[k] - width[i] - left[k] + pitch[k] * lane[i]);
        v = Math.min(v, 2.8);
      }
    }
    // Somebody behind it sounds the horn: into the next lane where there is one, else to the edge of the street and slowly on. Not in a queue at a red light.
    if (horn && red > 45) {
      const dx = X[i] - horn.x, dz = Z[i] - horn.z, along = dx * horn.hx + dz * horn.hz;
      if (along > 0 && along < HORN && HX[i] * horn.hx + HZ[i] * horn.hz > .8 && Math.abs(dx * horn.hz - dz * horn.hx) < width[i] + horn.r + .7) {
        const k = edge[i];
        if (lanes[k] > 1 && from[i] < 0 && !pull[i]) {
          const to = [lane[i] - 1, lane[i] + 1].find(l => canChange(i, l) && !beside(i, l, walkers));
          if (to !== undefined) { changeLane(i, to); cooldown[i] = now + 9; }
        }
        if (from[i] < 0 && !lane[i]) { pullGoal[i] = Math.max(0, shoulder[k] - width[i] - left[k]); v = Math.min(v, 2.8); }
      }
    }
    pedestrian[i] = 0;
    if (red < Infinity) {
      // It waits like for somebody on foot: nobody takes a car at a red light for one that is stuck.
      brakeAt[i] = Math.min(brakeAt[i], odometer[i] + red);
      v = Math.min(v, Math.sqrt(8 * red), red * 1.8);
      if (red < 40) pedestrian[i] = 1;
    }
    for (let j = 0; j < walkers.length; j++) {
      const w = walkers[j], dx = w.x - X[i], dz = w.z - Z[i];
      const along = dx * HX[i] + dz * HZ[i], r = w.r ?? .55;
      if (along < 0 || along > 40 || Math.abs(dx * HZ[i] - dz * HX[i]) > width[i] + r + .45) continue;
      // The spot where a car behind this one will be in a moment is no reason to brake.
      if (w.by && (w.by.x - X[i]) * HX[i] + (w.by.z - Z[i]) * HZ[i] < 0 && w.by.hx * HX[i] + w.by.hz * HZ[i] > .5) continue;
      const space = Math.max(0, along - half[i] - r - 1.5);
      pedestrian[i] = 1;
      brakeAt[i] = Math.min(brakeAt[i], odometer[i] + space);
      v = Math.min(v, Math.sqrt(8 * space), space * 1.8);
    }
    if (called) {
      const space = Math.max(0, toCaller - half[i] - 1);
      v = Math.min(v, waits ? Math.max(Math.sqrt(6 * space), speed[i] < .7 ? 0 : speed[i] - .45) : 3);
      pedestrian[i] = 1;
    }
    target[i] = v;
  }

  // Cubic handles lie on the two offset lines. Unlike their intersection they
  // remain finite on a hairpin, even when the adjacent map edges are very short.
  let px, pz, tx, tz;
  function corner(a, b, la, lb, d, radius) {
    const oa = left[a] - pitch[a] * la, ob = left[b] - pitch[b] * lb;
    const t = .5 + d / (2 * radius), q = 1 - t;
    const x0 = ax[b] - ux[a] * radius + uz[a] * oa, z0 = az[b] - uz[a] * radius - ux[a] * oa;
    const x3 = ax[b] + ux[b] * radius + uz[b] * ob, z3 = az[b] + uz[b] * radius - ux[b] * ob;
    // On an inside turn the offset lines meet sooner than the centre lines.
    // Shorten their handles independently to prevent a loop in the curve.
    const cross = ux[a] * uz[b] - uz[a] * ux[b];
    let ha = radius * 2 / 3, hb = ha;
    if (Math.abs(cross) > .3) {
      const dx = x3 - x0, dz = z3 - z0;
      ha = Math.min(ha, Math.max(.1, (dx * uz[b] - dz * ux[b]) / cross) * 2 / 3);
      hb = Math.min(hb, Math.max(.1, (ux[a] * dz - uz[a] * dx) / cross) * 2 / 3);
    }
    const blend = t * t * (3 - 2 * t), s = 3 * q * t;
    px = x0 + blend * (x3 - x0) + s * (q * ha * ux[a] - t * hb * ux[b]);
    pz = z0 + blend * (z3 - z0) + s * (q * ha * uz[a] - t * hb * uz[b]);
    const u = q * (1 - 3 * t) * ha, v = t * (1 - 3 * q) * hb;
    tx = 2 * q * t * (x3 - x0) + u * ux[a] + v * ux[b];
    tz = 2 * q * t * (z3 - z0) + u * uz[a] + v * uz[b];
    const mag = Math.sqrt(tx * tx + tz * tz) || 1;
    tx /= mag; tz /= mag;
  }

  // A tight bend can bring a bus overhang into the adjacent lane. When
  // both cars have come to a standstill, ease sideways a little, keeping
  // the same heading and checking clearance at every step. Rejoin gradually.
  function makeSpace(i, dt) {
    const j = obstruction, hx = HX[i], hz = HZ[i];
    if (speed[j] > .5 || from[i] >= 0 || pedestrian[i] || (stopped[i] < .7 && now > holdUntil[i])) return;
    const side = (X[j] - X[i]) * hz - (Z[j] - Z[i]) * hx;
    const step = (side > 0 ? -1 : 1) * dt * .85;
    for (let attempt = 0; attempt < 2; attempt++) {
      const sign = attempt ? -step : step;
      const dx = hz * sign, dz = -hx * sign;
      const k = edge[i], lateral = left[k] - pitch[k] * lane[i] + pull[i] +
        (dodgeX[i] + dx) * uz[k] - (dodgeZ[i] + dz) * ux[k];
      if (Math.abs(lateral) + width[i] > shoulder[k] ||
          (dodgeX[i] + dx) ** 2 + (dodgeZ[i] + dz) ** 2 > 2.7 ** 2) continue;
      if (occupied(i, X[i] + dx, Z[i] + dz, hx, hz, false)) continue;
      X[i] += dx; Z[i] += dz;
      dodgeX[i] += dx; dodgeZ[i] += dz;
      holdUntil[i] = now + 1.7;
      const key = cell(X[i], Z[i]);
      if (key !== tile[i]) locate(i, key);
      break;
    }
  }

  function move(i, dt) {
    const old = speed[i], wanted = target[i];
    const v = Math.min(Math.max(0, brakeAt[i] - odometer[i]) / dt, old + dt * 2.8, Math.max(old - dt * (wanted < old - 5 ? 7 : 4), wanted));
    const step = v * dt;
    // On an empty straight, the pose is already tangent to the lane. Avoid
    // revisiting the graph and both adjacent corners until we reach the bend.
    if (now < clearUntil[i] && distance[i] + step < straightUntil[i] &&
        from[i] < 0 && !pullGoal[i] && !pull[i]) {
      X[i] += HX[i] * step; Z[i] += HZ[i] * step;
      distance[i] += step; speed[i] = v; odometer[i] += step;
      const key = cell(X[i], Z[i]);
      if (key !== tile[i]) locate(i, key);
      return;
    }
    straightUntil[i] = 0;
    let k = edge[i], d = distance[i] + step, l = lane[i], t = 0;
    let a = previous[i], la = previousLane[i];
    while (d >= len[k] && t + 1 < count[i]) {
      d -= len[k]; a = k; la = l; k = at(i, ++t); l = Math.min(l, lanes[k] - 1);
    }
    const b = t + 1 < count[i] ? at(i, t + 1) : -1;
    const r0 = a < 0 ? 0 : Math.min(6, len[a] * .5, len[k] * .5);
    const r1 = b < 0 ? 0 : Math.min(6, len[k] * .5, len[b] * .5);
    if (d < r0) corner(a, k, la, l, d, r0);
    else if (len[k] - d < r1) corner(k, b, l, Math.min(l, lanes[b] - 1), d - len[k], r1);
    else {
      const o = left[k] - pitch[k] * l;
      tx = ux[k]; tz = uz[k];
      px = ax[k] + tx * d + tz * o; pz = az[k] + tz * d - tx * o;
    }
    if (from[i] >= 0 || pull[i] || pullGoal[i]) {
      const u = Math.min(1, change[i] + dt * .5);
      const shift = from[i] < 0 ? 0 : (l - from[i]) * pitch[k];
      const offset = shift * (1 - u * u * (3 - 2 * u)) + pull[i];
      const slip = Math.max(-.2, Math.min(.2, -shift * 3 * u * (1 - u) / Math.max(4, v)));
      px += tz * offset; pz -= tx * offset;
      const nose = tx, norm = 1 / Math.sqrt(1 + slip * slip);
      tx = (nose + tz * slip) * norm; tz = (tz - nose * slip) * norm;
    }
    if (dodgeX[i] || dodgeZ[i]) {
      if (now > holdUntil[i]) {
        const scale = Math.max(0, 1 - dt / Math.sqrt(dodgeX[i] ** 2 + dodgeZ[i] ** 2));
        dodgeX[i] *= scale; dodgeZ[i] *= scale;
      }
      px += dodgeX[i]; pz += dodgeZ[i];
    }
    // Tiny map segments can be shorter than the change of lane width. Bound
    // both translation and angular velocity while catching up to the curve.
    const dx = px - X[i], dz = pz - Z[i], max = step * 1.45;
    if (dx * dx + dz * dz > max * max) {
      const ratio = max / Math.sqrt(dx * dx + dz * dz);
      px = X[i] + dx * ratio; pz = Z[i] + dz * ratio;
    }
    const hx = HX[i], hz = HZ[i];
    if (tx * hx + tz * hz < .9955) {
      const s = (hx * tz - hz * tx < 0 ? -1 : 1) * Math.min(.095, dt * 5.5);
      const c = Math.sqrt(1 - s * s);
      tx = hx * c - hz * s; tz = hz * c + hx * s;
    }
    if (occupied(i, px, pz, tx, tz, false)) {
      speed[i] = 0;
      // Two that hold each other fast in a tight bend would stand there for ever, and the whole street behind them. One of
      // them squeezes through.
      if (stopped[i] > WEDGED && speed[obstruction] < .5 && !pedestrian[i]) slipUntil[i] = now + 4;
      makeSpace(i, dt);
      return;
    }
    if (d >= r0 && d < len[k] - 6 && from[i] < 0 && !(pull[i] || pullGoal[i] || dodgeX[i] || dodgeZ[i]) &&
        dx * dx + dz * dz <= max * max && tx === ux[k] && tz === uz[k]) straightUntil[i] = len[k] - 6;
    if (from[i] >= 0 && (change[i] += dt * .5) >= 1) from[i] = -1;
    if (pull[i] !== pullGoal[i]) pull[i] += Math.max(-dt * 3, Math.min(dt * 3, pullGoal[i] - pull[i]));
    if (t) {
      for (let j = 0; j < t; j++) ahead[i] -= len[at(i, j)];
      head[i] = (head[i] + t) & MASK; count[i] -= t;
      previous[i] = a; previousLane[i] = la; lane[i] = l; enter(i, k);
      plan(i);
    }
    distance[i] = d; speed[i] = v; odometer[i] += step;
    X[i] = px; Z[i] = pz; HX[i] = tx; HZ[i] = tz;
    const key = cell(px, pz);
    if (key !== tile[i]) locate(i, key);
  }

  let frame = 0;
  function step(dt, activeLimit = n, walkers = empty, truck = null, eye = null, drawLimit = 1650, mounted = -1, camera = null) {
    if (activeLimit < active) for (let i = activeLimit; i < active; i++) drop(i, true);
    if (activeLimit > active) {
      clearUntil.fill(0); nearby.fill(5);
      const start = active; active = activeLimit;
      for (let i = start; i < activeLimit; i++) {
        if (ON[i] && occupied(i, X[i], Z[i], HX[i], HZ[i], true)) spawn(i, null);
      }
    }
    active = activeLimit;
    if (dt <= 0) return;
    now += dt;
    const mask = dt > .05 ? 1 : dt > .025 ? 3 : 7;
    for (let i = frame++ & mask; i < active; i += mask + 1) if (ON[i]) decide(i, walkers, truck, eye, drawLimit, mounted, camera);
    for (let i = 0; i < active; i++) {
      if (!ON[i]) continue;
      if (speed[i] || target[i]) move(i, dt);
      if (speed[i] > .15) stopped[i] = 0;
      else stopped[i] += dt;
    }
  }
  // Does this one turn off within `far` metres? 1: to the right, -1: to the left, 0: no. Whoever wants to pass it has to know.
  function turns(i, far) {
    let d = -distance[i];
    for (let t = 0; t + 1 < count[i]; t++) {
      const k = at(i, t), b = at(i, t + 1);
      d += len[k];
      if (d > far) break;
      if (ux[k] * ux[b] + uz[k] * uz[b] < .8) return ux[k] * uz[b] - uz[k] * ux[b] > 0 ? 1 : -1;
    }
    return 0;
  }

  return {X, Z, HX, HZ, speed, ON, respawns, edge, lane, distance, step, remove, rejoin, turns,
    get horn() { return horn; }, set horn(value) { horn = value; },
    // Starts again somewhere else, out of sight.
    again(i, eye, drawLimit = 0) { spawn(i, eye, drawLimit); return Boolean(ON[i]); },
    // Car i stops and waits for `who`, a moving {x, z}. -1: nobody waits.
    stopFor(i, who = null) { guest = i; caller = who; }};
}
