import { describe, expect, test } from "bun:test";
import { Matrix4, PerspectiveCamera, Scene, Vector3 } from "three";
import { CollisionWorld } from "./collision.js";
import { RIVER } from "./wheel.js";
import { RIDE_LANE_OFFSET, SOUTHERN_ROAD, createTraffic, trafficOcclusion, leftLanePoint, nearestRoadNode, offsetRouteLeft, polylineMetrics, sampleRoute, smoothConnector } from "./traffic.js";

describe("traffic route maths", () => {
  test("connectors meet city and scene roads exactly", () => {
    expect(SOUTHERN_ROAD[0]).toEqual([-2280.1, 4237.5]);
    expect(SOUTHERN_ROAD.at(-1)[0]).toBeCloseTo(-2285.1, 8);
    expect(SOUTHERN_ROAD.at(-1)[1]).toBeCloseTo(4240, 8);
  });

  test("connector advances without doubled points", () => {
    const points = smoothConnector([0, 0], [100, 20], 21);
    for (let i = 1; i < points.length; i++) expect(Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])).toBeGreaterThan(0.1);
  });

  test("route sampling clamps, interpolates, and faces along the road", () => {
    const route = polylineMetrics([[0, 0], [3, 4], [13, 4]]);
    expect(route.length).toBe(15);
    expect(sampleRoute(route, -1)).toMatchObject({ x: 0, z: 0, hx: 0.6, hz: 0.8, progress: 0 });
    expect(sampleRoute(route, 10)).toMatchObject({ x: 8, z: 4, hx: 1, hz: 0 });
    expect(sampleRoute(route, 99)).toMatchObject({ x: 13, z: 4, progress: 1 });
  });

  test("ride routes keep left through straights and tight turns while preserving stops", () => {
    const south = offsetRouteLeft([[0, 0], [0, 10], [0, 20], [0, 30]]);
    expect(south[0]).toEqual([0, 0]); expect(south.at(-1)).toEqual([0, 30]);
    expect(south[1][0]).toBeCloseTo(RIDE_LANE_OFFSET / 2, 8);
    expect(south[2][0]).toBeCloseTo(RIDE_LANE_OFFSET / 2, 8);
    const east = offsetRouteLeft([[0, 0], [10, 0], [20, 0], [30, 0]]);
    expect(east[1][1]).toBeCloseTo(-RIDE_LANE_OFFSET / 2, 8);
    expect(leftLanePoint(10, 20, 0)).toEqual([10 + RIDE_LANE_OFFSET, 20]);
    expect(leftLanePoint(10, 20, Math.PI / 2)[1]).toBeCloseTo(20 - RIDE_LANE_OFFSET, 8);
    const tight = offsetRouteLeft([[0, 0], [10, 0], [10.1, -0.1], [10.2, -10], [20, -10]]);
    for (let i = 1; i < tight.length - 1; i++) expect(Math.hypot(tight[i][0] - [10, 10.1, 10.2][i - 1], tight[i][1] - [0, -0.1, -10][i - 1])).toBeLessThanOrEqual(RIDE_LANE_OFFSET * 1.45 + 1e-8);
  });

  test("nearest node uses squared metre distance", () => {
    const nodes = [{ id: 1, x: 10, z: 10 }, { id: 2, x: -2, z: 3 }, { id: 3, x: 0, z: 20 }];
    expect(nearestRoadNode(nodes, 0, 0).id).toBe(2);
  });

  test("only what is out of view or behind a full wall counts as unseen", () => {
    const camera = new PerspectiveCamera(54, 1, .1, 1000);
    camera.position.set(0, 2, 0);
    camera.lookAt(0, 2, -50); camera.updateMatrixWorld();
    const wall = {
      polygon: [{x:-10,z:-35}, {x:10,z:-35}, {x:10,z:-36}, {x:-10,z:-36}],
      box: {minX:-10, minZ:-36, maxX:10, maxZ:-35}, height:5,
    };
    const hidden = trafficOcclusion({
      cells: new Map([["0,-1", [wall]]]), cellSize:64, heightAt: () => 0,
    });
    expect(hidden(camera.position, 0, -10, camera)).toBe(false);
    expect(hidden(camera.position, 0, 60, camera)).toBe(true);
    expect(hidden(camera.position, 0, -25, camera)).toBe(false);
    expect(hidden(camera.position, 0, -80, camera)).toBe(true);
    expect(hidden(camera.position, 22, -80, camera)).toBe(false);
    wall.height = 2;
    expect(hidden(camera.position, 0, -80, camera)).toBe(false);
    // three.js turns the depth of a camera round where the browser allows it. What lies in view stays the same.
    camera._reversedDepth = true; camera.updateProjectionMatrix();
    expect(hidden(camera.position, 0, 60, camera)).toBe(true);
    expect(hidden(camera.position, 0, -25, camera)).toBe(false);
    expect(hidden(camera.position, 0, -900, camera)).toBe(false);
    expect(hidden(camera.position, 0, -1100, camera)).toBe(true);
  });

  test("real wasm plans all 30 directed stop-to-stop routes without gaps", async () => {
    const city = await Bun.file("../city/city.json").json();
    const world = await Bun.file("../world.json").json();
    const stops = Object.fromEntries(Object.entries(world).map(([id, place]) => [id, { x: place.at[0], y: place.ground || 0, z: place.at[1], yaw: 0 }]));
    const traffic = await createTraffic(new Scene(), {
      city, world, stops, count: 120,
      fetchImpl: async () => new Response(Bun.file("../city/engine.wasm")),
    });
    expect(traffic.engine.kind).toBe("wasm");
    let routes = 0;
    for (const [fromId, from] of Object.entries(world)) for (const toId of Object.keys(world)) {
      if (fromId === toId) continue;
      const fromPoint = leftLanePoint(from.at[0], from.at[1], 0), route = traffic.planRide(fromPoint, toId);
      expect(route.points.length, `${fromId} -> ${toId}`).toBeGreaterThan(2);
      expect(route.length, `${fromId} -> ${toId}`).toBeGreaterThan(10);
      expect(Math.hypot(route.points[0][0] - fromPoint[0], route.points[0][1] - fromPoint[1]), `${fromId} start`).toBeLessThan(0.3);
      const target = leftLanePoint(world[toId].at[0], world[toId].at[1], 0);
      expect(Math.hypot(route.points.at(-1)[0] - target[0], route.points.at(-1)[1] - target[1]), `${toId} end`).toBeLessThan(0.3);
      for (let i = 1; i < route.points.length; i++) {
        const gap = Math.hypot(route.points[i][0] - route.points[i - 1][0], route.points[i][1] - route.points[i - 1][1]);
        expect(Number.isFinite(gap), `${fromId} -> ${toId} segment ${i}`).toBe(true);
        expect(gap, `${fromId} -> ${toId} segment ${i}`).toBeLessThan(350);
      }
      routes++;
    }
    expect(routes).toBe(30);
    let active = 0;
    for (let i = 0; i < 40; i++) active = traffic.update(1 / 60);
    expect(active).toBe(120);
    expect(traffic.walkers).toEqual([]);
    traffic.walkers = [{ x: 0, z: 0, r: 0.5 }];
    expect(traffic.walkers).toHaveLength(1);
    const firstActive = Array.from({length:traffic.count},(_,i)=>i).find((i)=>traffic.drivers.ON[i]);
    const first = traffic.pose(firstActive);
    expect(first).toMatchObject({ kind: traffic.fleet[firstActive].kind });
    expect(first.length).toBeGreaterThan(4);
    expect(first.speed).toBeGreaterThanOrEqual(0);
    expect(Math.hypot(first.hx, first.hz)).toBeCloseTo(1, 4);
    expect(traffic.pose(-1)).toBeNull(); expect(traffic.pose(traffic.count)).toBeNull();
    const matrix4 = new Matrix4();
    expect(traffic.settle(0.1)).toBe(120);
    const after = traffic.pose(firstActive);
    const camera = {position:{x:after.x,y:2,z:after.z}};
    traffic.setLite(true);
    traffic.update(0,camera);
    const all=[traffic.meshes,traffic.closeMeshes,traffic.farMeshes].flatMap(Object.values);
    for(const mesh of all){
      if(!mesh.count)continue;
      expect(mesh.instanceMatrix.updateRanges).toEqual([{start:0,count:mesh.count*16}]);
      expect(mesh.instanceColor.updateRanges).toEqual([{start:0,count:mesh.count*3}]);
    }
    expect(traffic.lamps.instanceMatrix.updateRanges).toEqual([{start:0,count:traffic.lamps.count*16}]);
    expect(traffic.nearestVehicle(camera.position.x,camera.position.z)).toBeTruthy();
    expect(traffic.nearestVehicle(camera.position.x+10000,camera.position.z)).toBeNull();
    // Every car in the picture is drawn, the ones behind the camera only drive on.
    traffic.setLite(false);
    const eye = new PerspectiveCamera(54, 1.6, .1, 20000), spot = new Vector3(), everywhere = new Set();
    let sum = 0;
    const kinds = all, far = Object.values(traffic.farMeshes);
    eye.position.set(after.x, 140, after.z);
    for (const [x, z] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      eye.lookAt(eye.position.x + x, 140, eye.position.z + z); eye.updateMatrixWorld();
      expect(traffic.update(0, eye)).toBe(traffic.count);
      const drawn = new Set();
      for (const mesh of kinds) for (let i = 0; i < mesh.count; i++) {
        mesh.getMatrixAt(i, matrix4); spot.setFromMatrixPosition(matrix4); drawn.add(`${Math.round(spot.x)},${Math.round(spot.z)}`);
      }
      // One light for a car far off. Near ones have two in front and two behind, and a shadow.
      const count = list => list.reduce((sum, mesh) => sum + mesh.count, 0), near = count(kinds) - count(far);
      expect(traffic.lamps.count).toBe(count(far));
      expect(traffic.shine.count).toBe(near * 4); expect(traffic.ground.count).toBe(near);
      sum += drawn.size;
      for (let i = 0; i < traffic.count; i++) {
        if (!traffic.drivers.ON[i]) continue;
        const { x: carX, y, z: carZ } = traffic.pose(i), name = `${Math.round(carX)},${Math.round(carZ)}`;
        if (Math.hypot(carX - eye.position.x, carZ - eye.position.z) > 10000) continue;
        spot.set(carX, y, carZ).project(eye);
        if (spot.z < 1 && Math.abs(spot.x) < 1 && Math.abs(spot.y) < 1) expect(drawn.has(name), name).toBe(true);
      }
      for (const name of drawn) everywhere.add(name);
    }
    expect(everywhere.size).toBeGreaterThan(traffic.count * .9);
    expect(sum).toBeLessThan(traffic.count * 2);
    const songthaew = traffic.meshes.songthaew.geometry, colours = songthaew.attributes.color, positions = songthaew.attributes.position;
    let driverX = 0, driverVertices = 0;
    for (let i = 0; i < colours.count; i++) if (colours.getX(i) > 0.7 && colours.getY(i) > 0.45 && colours.getY(i) < 0.55) { driverX += positions.getX(i); driverVertices++; }
    expect(driverVertices).toBeGreaterThan(0); expect(driverX / driverVertices).toBeLessThan(0);
    const parked = traffic.stopTrucks.children[0], matrix = new Matrix4();
    const thaphaeStop = traffic.stops.findIndex((stop) => stop.id === "thaphae");
    const seaStop = traffic.stops.findIndex((stop) => stop.id === "sea");
    traffic.beginRide(leftLanePoint(world.thaphae.at[0], world.thaphae.at[1], 0), "sea");
    parked.getMatrixAt(thaphaeStop, matrix); expect(matrix.determinant()).toBe(0);
    parked.getMatrixAt(seaStop, matrix); expect(matrix.determinant()).toBe(0);
    const firstPose = traffic.updateRide(1 / 60), secondPose = traffic.updateRide(1 / 60);
    expect(firstPose.active).toBe(true);
    expect(Math.hypot(secondPose.x - firstPose.x, secondPose.z - firstPose.z)).toBeGreaterThan(0);
    traffic.skipRide();
    expect(traffic.rideTruck.visible).toBe(true);
    traffic.finishRide();
    parked.getMatrixAt(seaStop, matrix); expect(matrix.determinant()).not.toBe(0);
    expect(traffic.rideTruck.visible).toBe(false);
    traffic.dispose();
  }, 20_000);
});

// A round street of 1.6 km with a few cars, and nothing else.
async function round(count, more = {}) {
  const p = Array.from({ length: 65 }, (_, i) => [Math.round(2500 * Math.sin(i * Math.PI / 32)) / 10, Math.round(2500 * Math.cos(i * Math.PI / 32)) / 10]);
  p[64] = p[0];
  return createTraffic(new Scene(), {
    city: { box: [-2000, -2000, 2000, 2000], roads: [{ k: "secondary", n: "round", one: true, lanes: 1, p }] }, count,
    fetchImpl: async () => new Response(Bun.file("../city/engine.wasm")), ...more,
  });
}
// The body of car i, seen from a spot: how far it is.
const bodyFrom = (traffic, i, p) => {
  const c = traffic.pose(i), dx = p.x - c.x, dz = p.z - c.z;
  return Math.hypot(Math.max(0, Math.abs(dx * c.hx + dz * c.hz) - c.length / 2), Math.max(0, Math.abs(dx * c.hz - dz * c.hx) - 1.1));
};

describe("somebody who runs to a car", () => {
  test("gets there: it stops, blinks, waits, and drives on when nobody comes any more", async () => {
    const traffic = await round(3), camera = { position: new Vector3() };
    for (let i = 0; i < 300; i++) traffic.update(1 / 60, camera);
    const c = traffic.pose(0), start = c.speed;
    expect(start).toBeGreaterThan(8);
    // Twenty metres behind the car, at the side of the street, at the pace of a running cat.
    const cat = { position: new Vector3(c.x - 20 * c.hx + 3 * c.hz, 0, c.z - 20 * c.hz - 3 * c.hx), velocity: new Vector3() };
    traffic.runner = cat;
    const chase = seconds => {
      for (let i = 0; i < seconds * 60; i++) {
        const to = traffic.pose(0), dx = to.x - cat.position.x, dz = to.z - cat.position.z, far = Math.hypot(dx, dz);
        if (bodyFrom(traffic, 0, cat.position) < 1.5) return i / 60;
        cat.velocity.set(dx / far * 5, 0, dz / far * 5); cat.position.addScaledVector(cat.velocity, 1 / 60);
        camera.position.copy(cat.position); traffic.update(1 / 60, camera);
      }
      return Infinity;
    };
    expect(chase(20)).toBeLessThan(14);
    expect(traffic.waiting).toBe(0);
    expect(traffic.nearestVehicle(cat.position.x, cat.position.z).index).toBe(0);
    // It stands there for a while, then it has somewhere to go.
    cat.velocity.set(0, 0, 0);
    let blinked = 0, first = traffic.pose(0);
    for (let i = 0; i < 240; i++) { traffic.update(1 / 60, camera); blinked += Number(traffic.blinking); }
    expect(blinked).toBeGreaterThan(90); expect(blinked).toBeLessThan(200);
    expect(Math.hypot(traffic.pose(0).x - first.x, traffic.pose(0).z - first.z)).toBeLessThan(2);
    for (let i = 0; i < 900; i++) traffic.update(1 / 60, camera);
    expect(traffic.waiting).toBe(-1); expect(traffic.pose(0).speed).toBeGreaterThan(5);
    traffic.dispose();
  }, 20_000);
  test("who walks past, stands, or runs the other way stops nobody", async () => {
    const traffic = await round(3), camera = { position: new Vector3() };
    for (let i = 0; i < 300; i++) traffic.update(1 / 60, camera);
    for (const [vx, vz, at] of [[0, 0, -20], [1, 0, -5], [-5, 0, -20], [1.6, 0, -30]]) {
      const c = traffic.pose(0), cat = { position: new Vector3(c.x + at * c.hx, 0, c.z + at * c.hz), velocity: new Vector3(vx * c.hx - vz * c.hz, 0, vx * c.hz + vz * c.hx) };
      traffic.runner = cat; camera.position.copy(cat.position);
      for (let i = 0; i < 30; i++) traffic.update(1 / 60, camera);
      expect(traffic.waiting).toBe(-1);
      traffic.runner = null;
      for (let i = 0; i < 30; i++) traffic.update(1 / 60, camera);
    }
    traffic.dispose();
  });
});

test("the wheels of a car that drives turn, those of one that stands do not", async () => {
  const traffic = await round(3), camera = { position: new Vector3() }, kind = traffic.fleet[0].kind;
  const runner = { position: new Vector3(), velocity: { x: 0, z: 0 } };
  // The picture is taken from the car itself, so it is always the nearest one.
  const roll = () => traffic.closeMeshes[kind].geometry.attributes.roll.array[0];
  let drove = 0, turned = 0, stood = 0, moved = 0, before = 0;
  for (let i = 0; i < 1500; i++) {
    const c = traffic.pose(0);
    camera.position.set(c.x, 1, c.z);
    // After a while somebody runs up from behind: the driver stops and waits.
    if (i === 700) traffic.runner = runner;
    runner.position.set(c.x - c.hx * 5, 0, c.z - c.hz * 5); runner.velocity.x = c.hx * 4; runner.velocity.z = c.hz * 4;
    traffic.update(1 / 60, camera);
    const { speed } = traffic.pose(0), now = roll(), step = (now - before + 4 * Math.PI) % (2 * Math.PI), same = Math.min(step, 2 * Math.PI - step) < 1e-5;
    if (i && speed > 1) { drove++; if (!same && step < Math.PI / 5) turned++; }
    if (i && speed === 0) { stood++; if (!same) moved++; }
    before = now;
  }
  expect(drove).toBeGreaterThan(300); expect(turned).toBe(drove);
  expect(stood).toBeGreaterThan(60); expect(moved).toBe(0);
  // The trucks that wait at their stops have wheels too.
  expect(traffic.stopTrucks.children[0].geometry.attributes.roll.array.every(a => a === 0)).toBeTrue();
  traffic.dispose();
});

test("cars are solid for people on foot, and whoever gets off stands beside one", async () => {
  const traffic = await round(3), camera = { position: new Vector3() }, world = new CollisionWorld(), still = new Vector3();
  for (let i = 0; i < 300; i++) traffic.update(1 / 60, camera);
  world.movers = traffic.bodies;
  const c = traffic.pose(0), at = (left, ahead, y = 0) => new Vector3(c.x + left * c.hz + ahead * c.hx, y, c.z - left * c.hx + ahead * c.hz);
  // Straight against the door: no way through. Along the door: on it goes.
  let p = at(3, 0);
  for (let i = 0; i < 120; i++) p = world.resolve(p, new Vector3(-c.hz, 0, c.hx).multiplyScalar(.05)).position;
  expect(p.distanceTo(at(1.18, 0))).toBeLessThan(.06);
  const before = p.clone();
  for (let i = 0; i < 20; i++) p = world.resolve(p, new Vector3(-c.hz + c.hx, 0, c.hx + c.hz).multiplyScalar(.03)).position;
  expect(p.distanceTo(before)).toBeGreaterThan(.5);
  // On the roof nobody is pushed.
  const up = at(0, 0, traffic.riderPose(0).y);
  expect(world.resolve(up, still).position.distanceTo(up)).toBeLessThan(.01);
  expect(traffic.doorsteps()).toEqual([]);
  traffic.mount(0);
  const steps = traffic.doorsteps(.34).map(({ x, z }) => new Vector3(x, 0, z));
  // The kerb is at the left in Thailand.
  expect(steps[0].distanceTo(at(1.42, 0))).toBeLessThan(.2);
  for (const step of steps) expect(world.resolve(step, still).position.distanceTo(step)).toBeLessThan(1e-6);
  traffic.dispose();
});

test("a car or a waiting truck between the camera and the kitten dissolves, one behind the kitten does not", async () => {
  const stop = { id: "here", x: 100, y: 0, z: 0, yaw: 0, roadCenter: false }, traffic = await round(1, { stops: [stop] });
  const camera = { position: new Vector3() }, part = () => Math.max(...traffic.veiled.map(v => v.part), 0);
  const look = (eye, spot, n = 40) => { camera.position.set(...eye); traffic.clear = new Vector3(...spot); for (let i = 0; i < n; i++) traffic.update(0, camera); for (let i = 0; i < n; i++) traffic.update(1 / 60, camera); };
  look([100, 1.5, -5], [100, .4, 4]); expect(part()).toBe(1);
  look([100, 1.5, -5], [100, .4, -3.2]); expect(part()).toBe(0);
  // The camera on its benches, and the kitten at the tailboard.
  look([100, 1.4, .5], [100, .4, -2.7]); expect(part()).toBe(1);
  traffic.clear = null; for (let i = 0; i < 40; i++) traffic.update(1 / 60, camera); expect(part()).toBe(0);
  // One that drives past is gone for as long as it is in the way.
  const c = traffic.pose(0), across = [c.hz, -c.hx], ahead = 12;
  const x = c.x + ahead * c.hx, z = c.z + ahead * c.hz;
  camera.position.set(x + across[0] * 4, 1.4, z + across[1] * 4); traffic.clear = new Vector3(x - across[0] * 4, .4, z - across[1] * 4);
  let most = 0; for (let i = 0; i < 240; i++) { traffic.update(1 / 60, camera); most = Math.max(most, part()); }
  expect(most).toBeGreaterThan(.95); expect(part()).toBe(0);
  traffic.dispose();
});

test("fewer cars for a slow device: none goes while it is in the picture", async () => {
  const camera = new PerspectiveCamera(54, 1.6, .1, 2000), traffic = await round(700), spot = new Vector3();
  camera.position.set(0, 3, 0); camera.lookAt(0, 0, 100); camera.updateMatrixWorld();
  const inView = () => traffic.fleet.map(v => v.id).filter(i => traffic.drivers.ON[i] && i < traffic.count && (() => {
    spot.set(traffic.drivers.X[i], 1, traffic.drivers.Z[i]).project(camera);
    return spot.z < 1 && Math.abs(spot.x) < .95 && Math.abs(spot.y) < .95;
  })());
  for (let i = 0; i < 60; i++) traffic.update(1 / 60, camera);
  let before = inView(), gone = 0;
  expect(before.length).toBeGreaterThan(5);
  traffic.setLite(true);
  for (let i = 0; i < 120; i++) {
    traffic.update(1 / 60, camera);
    const now = new Set(inView());
    gone += before.filter(id => !traffic.drivers.ON[id]).length;
    before = [...now];
  }
  expect(gone).toBe(0);
  expect(traffic.fleet.filter(v => traffic.drivers.ON[v.id]).length).toBeLessThan(700);
  traffic.dispose();
}, 20_000);

describe("a car in the player's hands", () => {
  const flat = { floor: () => 0, aside: p => p, top: () => 0 };
  const count = (traffic) => [...Array(traffic.count).keys()].filter(i => traffic.drivers.ON[i]).length;

  test("leaves the traffic where it is, is drawn once, and the others brake for it", async () => {
    const traffic = await round(3), camera = { position: new Vector3() };
    for (let i = 0; i < 300; i++) traffic.update(1 / 60, camera);
    const c = traffic.pose(0);
    camera.position.set(c.x - 8 * c.hx, 4, c.z - 8 * c.hz);
    expect(traffic.takeWheel(flat)).toBeNull();
    traffic.mount(0);
    const car = traffic.takeWheel(flat);
    expect(Math.hypot(car.x - c.x, car.z - c.z)).toBeLessThan(1e-6); expect(car.speed).toBeCloseTo(c.speed, 5);
    expect(traffic.takeWheel(flat)).toBe(car); expect(traffic.mine).toBe(car); expect(traffic.drivers.ON[0]).toBe(0); expect(count(traffic)).toBe(2);
    traffic.update(1 / 60, camera);
    const mesh = traffic.closeMeshes[traffic.fleet[0].kind], at = new Vector3(), matrix = new Matrix4();
    mesh.getMatrixAt(0, matrix); at.setFromMatrixPosition(matrix);
    expect(Math.hypot(at.x - car.x, at.z - car.z)).toBeLessThan(1e-3);
    // It moves after the others have been drawn, and its picture and its lamps go with it.
    const lamps = traffic.shine.count, shadows = traffic.ground.count;
    for (let i = 0; i < 6; i++) car.step(1 / 60, { gas: 1 });
    traffic.follow(camera.position); mesh.getMatrixAt(0, matrix); at.setFromMatrixPosition(matrix);
    expect(Math.hypot(at.x - car.x, at.z - car.z)).toBeLessThan(1e-3); expect(traffic.shine.count).toBe(lamps); expect(traffic.ground.count).toBe(shadows);
    // Whoever rides sits on its roof, in the middle of it.
    const seat = traffic.riderPose();
    expect(Math.hypot(seat.x - car.x, seat.z - car.z)).toBeLessThan(.2); expect(seat.y).toBeGreaterThan(car.y + 1.4); expect(seat.kind).toBe(traffic.fleet[0].kind);
    // Left on the street, crosswise: nobody drives into it while it stands there.
    for (let i = 0; i < 240; i++) { car.step(1 / 60, { gas: car.speed > .5 ? -1 : 0 }); traffic.update(1 / 60, camera); }
    traffic.dismount(); expect(traffic.mine).toBeNull();
    let nearest = Infinity;
    for (let i = 0; i < 60 * 18; i++) {
      traffic.update(1 / 60, camera);
      for (const j of [1, 2]) nearest = Math.min(nearest, bodyFrom(traffic, j, car));
    }
    expect(nearest).toBeGreaterThan(1);
    expect(traffic.nearestVehicle(car.x + 1.5, car.z).index).toBeGreaterThan(1e5);
    traffic.dispose();
  }, 20_000);

  test("goes back to its driver, who drives on without a jump", async () => {
    const traffic = await round(1), camera = { position: new Vector3() };
    for (let i = 0; i < 300; i++) traffic.update(1 / 60, camera);
    traffic.mount(0);
    const car = traffic.takeWheel(flat);
    for (let i = 0; i < 90; i++) car.step(1 / 60, { gas: car.speed > .5 ? -1 : 0, turn: .4 });
    camera.position.set(car.x - 9 * car.hx, 4, car.z - 9 * car.hz);
    traffic.dismount();
    const mesh = traffic.closeMeshes[traffic.fleet[0].kind], matrix = new Matrix4(), at = new Vector3(), last = new Vector3(car.x, 0, car.z);
    let jump = 0, back = 0;
    for (let i = 0; i < 60 * 45 && back < 200; i++) {
      traffic.update(1 / 60, camera);
      if (traffic.drivers.ON[0]) back++;
      if (!mesh.count) continue;
      mesh.getMatrixAt(0, matrix); at.setFromMatrixPosition(matrix); at.y = 0;
      jump = Math.max(jump, at.distanceTo(last)); last.copy(at);
    }
    expect(back).toBe(200); expect(traffic.own).toHaveLength(0);
    // At most what the car drives in one sixtieth of a second.
    expect(jump).toBeLessThan(.35); expect(traffic.pose(0).speed).toBeGreaterThan(2);
    traffic.dispose();
  }, 20_000);

  test("the tuk-tuk comes down from the sky, can be got on, and drifts home when nobody is near", async () => {
    const traffic = await round(1), camera = { position: new Vector3(0, 3, 0) };
    const world = new CollisionWorld(); world.movers = traffic.bodies;
    const solid = { ...flat, aside: (p, r) => world.pushOut(p, r) };
    const car = traffic.summon(solid, { x: 5, y: 13, z: 5, yaw: 0 });
    expect(traffic.nearestVehicle(5, 5)).toBeNull();
    for (let i = 0; i < 60 * 9; i++) { traffic.update(1 / 60, camera); traffic.hang(1 / 60, i / 60); }
    // It lands where it was called to. The world it moves in knows all cars, and it is not in its own way.
  expect(Math.hypot(car.x - 5, car.z - 5)).toBeLessThan(.01);
  expect(car.air).toBeFalse(); expect(car.y).toBe(0); expect(traffic.tuktuk.count).toBe(1); expect(traffic.lanterns.group.visible).toBeTrue();
    const hit = traffic.nearestVehicle(6.4, 5); expect(hit.kind).toBe("tuktuk");
    expect(traffic.bodies(6, 5, 1).length).toBe(1);
    const seat = traffic.mount(hit.index); expect(seat.y).toBeGreaterThan(1.7); expect(traffic.mine).toBe(car); expect(traffic.bodies(6, 5, 1).length).toBe(0);
    // Called while somebody sits in it: it is here already.
    expect(traffic.summon(flat, { x: 0, y: 9, z: 0, yaw: 0 })).toBeNull();
    traffic.dismount();
    for (let i = 0; i < 60 * 95 && traffic.own.length; i++) traffic.update(1 / 60, camera);
    expect(traffic.own).toHaveLength(0);
    traffic.update(1 / 60, camera); traffic.hang(1 / 60, 0); expect(traffic.lanterns.group.visible).toBeFalse(); expect(traffic.tuktuk.count).toBe(0);
    traffic.dispose();
  }, 20_000);
});

test("the boat lies at its landing stage, can be boarded, and is back there when nobody looks", async () => {
  const traffic = await round(1), camera = { position: new Vector3(24, 3, 30) }, world = new CollisionWorld();
  world.movers = traffic.bodies;
  const river = { water: () => RIVER, aside: (p, r) => world.pushOut(p, r) }, home = { x: 30, z: 40, yaw: 0 };
  traffic.moor(river, home);
  for (let i = 0; i < 60; i++) { traffic.update(1 / 60, camera); traffic.hang(1 / 60, i / 60); }
  expect(traffic.boat.count).toBe(1); expect(traffic.foam.mesh.visible).toBeFalse(); expect(Math.hypot(traffic.own[0].car.x - 30, traffic.own[0].car.z - 40)).toBeLessThan(.01);
  const hit = traffic.nearestVehicle(30, 40 - 7.25 - 1); expect(hit.kind).toBe("boat");
  const seat = traffic.mount(hit.index); expect(seat.y).toBeGreaterThan(1.4); expect(seat.kind).toBe("boat");
  const boat = traffic.mine;
  for (let i = 0; i < 60 * 40; i++) { boat.step(1 / 60, { gas: 1 }); camera.position.set(boat.x, 4, boat.z - 12); traffic.update(1 / 60, camera); traffic.hang(1 / 60, i / 60); }
  expect(boat.z).toBeGreaterThan(200); expect(traffic.foam.mesh.visible).toBeTrue();
  traffic.dismount();
  // While somebody stands beside it, it waits.
  traffic.runner = { position: new Vector3(boat.x + 3, 0, boat.z), velocity: new Vector3() };
  for (let i = 0; i < 60 * 40; i++) traffic.update(1 / 60, camera);
  const [left] = traffic.own; expect(left.car.z).toBeGreaterThan(200);
  traffic.runner = null; camera.position.set(0, 3, -300);
  for (let i = 0; i < 60 * 40; i++) traffic.update(1 / 60, camera);
  expect(traffic.own).toHaveLength(1); expect(Math.hypot(traffic.own[0].car.x - 30, traffic.own[0].car.z - 40)).toBeLessThan(.5);
  // Left in the middle of the river it is back at once. Not while somebody is in it.
  traffic.mount(traffic.nearestVehicle(30, 40 - 7.25 - 1).index); Object.assign(traffic.mine, { x: 30, z: 900 });
  traffic.boatHome(); expect(traffic.mine.z).toBe(900);
  traffic.dismount(); traffic.boatHome(); expect(traffic.own).toHaveLength(1); expect(traffic.own[0].car.z).toBe(40);
  traffic.dispose();
}, 20_000);
