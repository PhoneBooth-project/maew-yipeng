import { describe, expect, test } from "bun:test";
import { buildWorld } from "../city/src/world.js";
import { createDrivers, DIMENSIONS } from "./drivers.js";

const DT = 1 / 60;

function randomFrom(seed = 1) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function loopWorld({ one = false, lanes = 2, segmented = false } = {}) {
  const north = segmented
    ? Array.from({ length: 81 }, (_, i) => [-200 + i * 5, -200])
    : [[-200, -200], [200, -200]];
  const road = {
    k: "secondary", n: "test loop", one, lanes,
    p: [...north, [200, 200], [-200, 200], [-200, -200]],
  };
  return buildWorld({ box: [-1000, -1000, 1000, 1000], roads: [road] }, randomFrom(91));
}

function fleetAt(graph, count, factors = [1]) {
  const node = graph.nodeList.find((candidate) => candidate.x === -200 && candidate.z === -200);
  return Array.from({ length: count }, (_, id) => ({
    id, node, kind: id % 7 === 0 ? "bus" : "car", down: false,
    k: factors[id % factors.length],
  }));
}

function crossingWorld() {
  return buildWorld({
    box: [-1000, -1000, 1000, 1000],
    roads: [
      { k: "secondary", n: "eastbound", one: true, lanes: 1,
        p: [[-200, 0], [-20, 0], [0, 0], [20, 0], [200, 0], [200, 100], [-200, 100], [-200, 0]] },
      { k: "secondary", n: "southbound", one: true, lanes: 1,
        p: [[0, -200], [0, -20], [0, 0], [0, 20], [0, 200], [100, 200], [100, -200], [0, -200]] },
    ],
  }, randomFrom(99));
}

function simulate(drivers, seconds, walkers = [], truck = null) {
  const frames = Math.ceil(seconds / DT);
  for (let frame = 0; frame < frames; frame++) drivers.step(DT, drivers.ON.length, walkers, truck);
}

function angleBetween(ax, az, bx, bz) {
  return Math.acos(Math.max(-1, Math.min(1, ax * bx + az * bz))) * 180 / Math.PI;
}

function rectangleOverlap(drivers, fleet, a, b) {
  const ahx = drivers.HX[a], ahz = drivers.HZ[a], bhx = drivers.HX[b], bhz = drivers.HZ[b];
  const dx = drivers.X[b] - drivers.X[a], dz = drivers.Z[b] - drivers.Z[a];
  const [al, aw] = DIMENSIONS[fleet[a].kind].map(value => value / 2);
  const [bl, bw] = DIMENSIONS[fleet[b].kind].map(value => value / 2);
  const c = Math.abs(ahx * bhx + ahz * bhz), s = Math.abs(ahx * bhz - ahz * bhx);
  return Math.abs(dx * ahx + dz * ahz) < al + bl * c + bw * s &&
    Math.abs(dx * ahz - dz * ahx) < aw + bl * s + bw * c &&
    Math.abs(dx * bhx + dz * bhz) < bl + al * c + aw * s &&
    Math.abs(dx * bhz - dz * bhx) < bw + al * s + aw * c;
}

describe("drivers", () => {
  test("starts the fleet rolling with separated rectangles", () => {
    const graph = loopWorld(), fleet = fleetAt(graph, 32);
    const drivers = createDrivers(graph, fleet, randomFrom(4));

    expect(drivers.ON.reduce((sum, value) => sum + value, 0)).toBe(fleet.length);
    expect(Math.min(...drivers.speed)).toBeGreaterThan(0);
    for (let a = 0; a < fleet.length; a++) for (let b = a + 1; b < fleet.length; b++) {
      expect(rectangleOverlap(drivers, fleet, a, b), `vehicles ${a} and ${b}`).toBe(false);
    }
  });

  test("places two-way traffic on the travel-left side", () => {
    const graph = loopWorld(), fleet = fleetAt(graph, 12);
    const drivers = createDrivers(graph, fleet, randomFrom(8));

    for (let i = 0; i < fleet.length; i++) {
      const edge = graph.edges[drivers.edge[i]];
      const ux = (edge.b.x - edge.a.x) / edge.len, uz = (edge.b.z - edge.a.z) / edge.len;
      const signedLeft = (drivers.X[i] - edge.a.x) * uz - (drivers.Z[i] - edge.a.z) * ux;
      expect(signedLeft).toBeGreaterThan(1.9);
    }
  });

  test("follows a leader across road segments shorter than a bus", () => {
    const graph = loopWorld({ segmented: true }), fleet = fleetAt(graph, 36, [0.82, 1.15]);
    const drivers = createDrivers(graph, fleet, randomFrom(12));
    let firstOverlap = null;

    for (let frame = 0; frame < 20 / DT && !firstOverlap; frame++) {
      drivers.step(DT, fleet.length);
      for (let a = 0; a < fleet.length; a++) for (let b = a + 1; b < fleet.length; b++) {
        if (rectangleOverlap(drivers, fleet, a, b)) firstOverlap = { frame, a, b };
      }
    }

    expect(firstOverlap).toBeNull();
  });

  test("moves through a right-angle bend without a visible jump or turn", () => {
    const graph = loopWorld(), fleet = fleetAt(graph, 1);
    const drivers = createDrivers(graph, fleet, randomFrom(16));
    let largestExcess = 0, largestTurn = 0, sawTurn = false;

    for (let frame = 0; frame < 45 / DT; frame++) {
      const x = drivers.X[0], z = drivers.Z[0], hx = drivers.HX[0], hz = drivers.HZ[0], speed = drivers.speed[0];
      drivers.step(DT, 1);
      const travelled = Math.hypot(drivers.X[0] - x, drivers.Z[0] - z);
      largestExcess = Math.max(largestExcess, travelled - Math.max(speed, drivers.speed[0]) * DT);
      const turn = angleBetween(hx, hz, drivers.HX[0], drivers.HZ[0]);
      largestTurn = Math.max(largestTurn, turn);
      if (turn > 0.1) sawTurn = true;
    }

    expect(sawTurn).toBe(true);
    expect(largestExcess).toBeLessThan(0.15);
    expect(largestTurn).toBeLessThan(6);
  });

  test("a truck turning left from four lanes into two never swings back across the street", () => {
    const graph = buildWorld({
      box: [-1000, -1000, 1000, 1000],
      roads: [
        { k: "secondary", lanes: 4, p: [[0, -80], [0, 0]] },
        { k: "secondary", lanes: 2, p: [[0, 0], [100, 0]] },
      ],
    }, randomFrom(19));
    const truck = { id: 0, node: graph.nodeList[0], kind: "truck", down: true, k: 1 };
    const drivers = createDrivers(graph, [truck], () => 0);
    let reverse = 0;
    for (let frame = 0; frame < 12 / DT; frame++) {
      const x = drivers.X[0], z = drivers.Z[0];
      drivers.step(DT, 1);
      reverse = Math.max(reverse, x - drivers.X[0], z - drivers.Z[0]);
    }
    expect(drivers.X[0]).toBeGreaterThan(20);
    expect(reverse).toBeLessThan(.001);
  });

  test("keeps crossing streams apart and never leaves a car stopped in the junction", () => {
    const graph = crossingWorld();
    const approaches = [[-20, 0], [0, -20]].map(([x, z]) =>
      graph.nodeList.find(node => node.x === x && node.z === z));
    const fleet = Array.from({ length: 12 }, (_, id) => ({
      id, node: approaches[id % 2], kind: "car", down: false, k: .9 + (id % 3) * .1,
    }));
    const drivers = createDrivers(graph, fleet, randomFrom(18));
    let firstOverlap = null, stoppedInside = false;

    for (let frame = 0; frame < 30 / DT && !firstOverlap; frame++) {
      drivers.step(DT, fleet.length);
      for (let i = 0; i < fleet.length; i++) {
        if (Math.hypot(drivers.X[i], drivers.Z[i]) < 5 && drivers.speed[i] < .1) stoppedInside = true;
        for (let j = i + 1; j < fleet.length; j++) {
          if (rectangleOverlap(drivers, fleet, i, j)) firstOverlap = { frame, i, j };
        }
      }
    }

    expect(firstOverlap).toBeNull();
    expect(stoppedInside).toBe(false);
  });

  test("brakes for a walker and resumes after the walker leaves", () => {
    const graph = loopWorld({ one: true }), fleet = fleetAt(graph, 1);
    const drivers = createDrivers(graph, fleet, randomFrom(20));
    const walker = [{ x: drivers.X[0] + drivers.HX[0] * 12, z: drivers.Z[0] + drivers.HZ[0] * 12, r: .55 }];
    const initialSpeed = drivers.speed[0];

    simulate(drivers, 3, walker);
    const waitingSpeed = drivers.speed[0];
    simulate(drivers, 3);

    expect(waitingSpeed).toBeLessThan(1);
    expect(drivers.speed[0]).toBeGreaterThan(Math.min(initialSpeed * .6, waitingSpeed + 3));
  });

  test("pulls toward the left shoulder and slows for a truck approaching from behind", () => {
    const graph = loopWorld({ one: true, lanes: 2 }), fleet = fleetAt(graph, 1);
    const drivers = createDrivers(graph, fleet, randomFrom(24));
    const edge = graph.edges[drivers.edge[0]], ux = (edge.b.x - edge.a.x) / edge.len, uz = (edge.b.z - edge.a.z) / edge.len;
    const signedLeft = () => (drivers.X[0] - edge.a.x) * uz - (drivers.Z[0] - edge.a.z) * ux;
    const before = signedLeft(), initialSpeed = drivers.speed[0];
    const truck = { x: drivers.X[0] - drivers.HX[0] * 24, z: drivers.Z[0] - drivers.HZ[0] * 24, hx: drivers.HX[0], hz: drivers.HZ[0] };

    simulate(drivers, 2, [], truck);

    expect(signedLeft()).toBeGreaterThan(before + .5);
    expect(drivers.speed[0]).toBeLessThan(initialSpeed * .75);
  });

  test("uses the right lane to pass a slower car then returns left", () => {
    const graph = loopWorld({ one: true, lanes: 2 }), fleet = fleetAt(graph, 30, [.7, 1.15, 1.1]);
    const drivers = createDrivers(graph, fleet, randomFrom(32));
    const startedLeft = new Uint8Array(fleet.length);
    const passedRight = new Uint8Array(fleet.length);
    for (let i = 0; i < fleet.length; i++) startedLeft[i] = drivers.lane[i] === 0 ? 1 : 0;

    let returned = false;
    for (let frame = 0; frame < 75 / DT && !returned; frame++) {
      drivers.step(DT, fleet.length);
      for (let i = 0; i < fleet.length; i++) {
        if (startedLeft[i] && drivers.lane[i] === 1) passedRight[i] = 1;
        if (passedRight[i] && drivers.lane[i] === 0) returned = true;
      }
    }

    expect(passedRight.some(Boolean)).toBe(true);
    expect(returned).toBe(true);
  });

  test("a stuck car stays where somebody could still see or reach it", () => {
    const graph = loopWorld(), fleet = fleetAt(graph, 2), stuck = seconds => (eye, unseen) => {
      const drivers = createDrivers(graph, fleet, randomFrom(4), () => unseen()), at = drivers.X[0];
      for (let t = 0; t < seconds; t += DT) {
        // A wall in front of car 0: it never gets on.
        drivers.speed[0] = 0; drivers.X[0] = at;
        drivers.step(DT, 2, [], null, eye(drivers), 400);
      }
      return drivers.respawns[0];
    };
    const near = d => ({ x: d.X[0] + 30, z: d.Z[0] }), far = d => ({ x: d.X[0] + 200, z: d.Z[0] });
    expect(stuck(70)(near, () => true)).toBe(0);
    expect(stuck(70)(far, () => false)).toBe(0);
    expect(stuck(25)(far, () => true)).toBe(0);
    expect(stuck(70)(far, () => true)).toBeGreaterThan(0);
  });

  test("streets on which something stands are shut, and next to it all keep one lane", () => {
    const roads = [
      { k: "secondary", n: "main", one: false, lanes: 4, p: [[-200, 0], [0, 0], [200, 0]] },
      { k: "secondary", n: "side", one: false, lanes: 2, p: [[0, 0], [0, 200], [200, 200], [200, 0]] },
      { k: "residential", n: "back", one: false, lanes: 2, p: [[-200, 0], [-200, 200], [0, 200]] },
    ];
    const graph = buildWorld({ box: [-1000, -1000, 1000, 1000], roads }, randomFrom(5), { shut: [[0, 0, 200, 0]], narrow: [[-200, 0, 0, 0]] });
    const piece = (a, b) => graph.edges.find(e => String([e.a.x, e.a.z, e.b.x, e.b.z]) === String([...a, ...b]));
    expect(piece([0, 0], [200, 0])).toBeUndefined();
    expect(piece([200, 0], [0, 0])).toMatchObject({ narrow: false });
    expect(piece([-200, 0], [0, 0])).toMatchObject({ narrow: true });
    const fleet = fleetAt({ nodeList: graph.usable.map(n => ({ ...n, x: -200, z: -200 })) }, 12).map((v, i) => ({ ...v, node: graph.usable[i % graph.usable.length] }));
    const drivers = createDrivers(graph, fleet, randomFrom(6)), narrow = piece([-200, 0], [0, 0]).id;
    for (let t = 0; t < 120; t += DT) {
      drivers.step(DT);
      for (let i = 0; i < 12; i++) if (drivers.edge[i] === narrow) expect(drivers.lane[i]).toBe(0);
    }
  });

  test("where three lanes become one, everybody gets through", () => {
    const main = [[-300, 0], [-200, 0], [-100, 0], [0, 0]], neck = [[0, 0], [8, 0]], after = [[8, 0], [100, 0]];
    const back = [[100, 0], [200, 0], [200, 150], [0, 150], [-300, 150], [-300, 0]], wide = { k: "primary", n: "main", one: true, lanes: 3 };
    const roads = [{ ...wide, p: main }, { ...wide, p: neck }, { ...wide, p: after }, { ...wide, p: back }];
    const graph = buildWorld({ box: [-2000, -2000, 2000, 2000], roads }, randomFrom(8), { narrow: [[0, 0, 8, 0]] });
    const node = graph.nodeList.find(n => n.x === -300 && n.z === 0);
    const fleet = Array.from({ length: 60 }, (_, id) => ({ id, node, kind: id % 7 ? "car" : "bus", down: false, k: [1, .9, 1.1][id % 3] }));
    const drivers = createDrivers(graph, fleet, randomFrom(9));
    const gate = graph.edges.find(e => e.narrow).id, passed = new Uint16Array(60), still = new Float64Array(60), was = drivers.edge.slice();
    let longest = 0;
    for (let t = 0; t < 300; t += DT) {
      drivers.step(DT);
      for (let i = 0; i < 60; i++) {
        if (drivers.edge[i] === gate && was[i] !== gate) passed[i]++;
        was[i] = drivers.edge[i];
        still[i] = drivers.speed[i] < .1 ? still[i] + DT : 0; longest = Math.max(longest, still[i]);
      }
    }
    expect(Math.min(...passed)).toBeGreaterThan(0);
    expect(longest).toBeLessThan(60);
  });

  test("a long bus gets its turn beside a steady stream that takes the same street", () => {
    const one = { k: "primary", one: true, lanes: 1 };
    const roads = [
      { ...one, n: "stream", p: [[-200, 0], [0, 0]] }, { ...one, n: "out", p: [[0, 0], [150, 0], [150, 200], [-200, 200], [-200, 0]] },
      { ...one, n: "side", p: [[0, -200], [0, -100], [0, 0]] }, { ...one, n: "loop", p: [[150, 0], [150, -200], [0, -200]] },
    ];
    const graph = buildWorld({ box: [-2000, -2000, 2000, 2000], roads }, randomFrom(8));
    const node = (x, z) => graph.nodeList.find(n => n.x === x && n.z === z);
    const fleet = Array.from({ length: 50 }, (_, i) => ({ id: i, kind: i % 6 ? "car" : "bus", k: 1, down: true, node: i % 6 ? node(-200, 200) : node(0, -200) }));
    const drivers = createDrivers(graph, fleet, randomFrom(3)), still = new Float64Array(50);
    let longest = 0;
    for (let t = 0; t < 400; t += DT) {
      drivers.step(DT);
      for (let i = 0; i < 50; i++) { still[i] = drivers.speed[i] < .1 ? still[i] + DT : 0; longest = Math.max(longest, still[i]); }
    }
    // With the old rule the bus stood there for three minutes.
    expect(longest).toBeLessThan(30);
  });
});
