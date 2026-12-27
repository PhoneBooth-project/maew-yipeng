// After an export, with the game's packages installed (cd game && bun install): bun test ./walk.test.js
// The kitten walks the real file with the game's own collision code. Points are given as on the plan: metres east and north of the monument.
import { expect, test } from "bun:test";
import { createRequire } from "node:module";
import { CollisionWorld } from "../../game/collision.js";

const game = createRequire(new URL("../../game/package.json", import.meta.url));
const { GLTFLoader } = await import(game.resolve("three/addons/loaders/GLTFLoader.js"));
const { Vector3 } = await import(game.resolve("three"));

const data = await Bun.file(new URL("kings.glb", import.meta.url)).arrayBuffer();
const zone = await Bun.file(new URL("zone.json", import.meta.url)).json();
const { scene } = await new GLTFLoader().parseAsync(data, "");
const world = new CollisionWorld({ insideCut: () => true }).addScene(scene);
const marks = {};
scene.traverse((o) => { if (/^(SPAWN|LAMP_|FX_|RIDE_|LANTERN_)/.test(o.name)) marks[o.name] = o; });
const plan = (east, north, up = 0) => new Vector3(east, up, -north);

function walk(route) {
  const [first, ...rest] = route;
  let at = plan(...first);
  at.y = world.floorHeight(at.x, at.z, 1).y;
  for (const stop of rest) {
    const end = plan(...stop), way = end.clone().sub(at).setY(0), steps = Math.ceil(way.length() / 0.2);
    way.divideScalar(steps);
    for (let i = 0; i < steps; i++) at = world.resolve(at, way).position;
    if (Math.hypot(at.x - end.x, at.z - end.z) > 0.1) return { at, blocked: stop };
  }
  return { at };
}

test("the numbers of this smaller place", () => {
  expect(zone.broken).toEqual([]);
  expect(zone.triangles).toBeLessThanOrEqual(160000);
  expect(zone.draws).toBeLessThanOrEqual(45);
  expect(data.byteLength).toBeLessThan(6e6);
  expect(Object.keys(marks).filter((n) => n.startsWith("LANTERN_"))).toEqual([]);
  expect(Object.keys(marks).filter((n) => n.startsWith("LAMP_")).length).toBeLessThanOrEqual(8);
  expect(marks.FX_incense.userData.kind).toBe("incense");
});

test("one arrives looking at the kings, and the red truck waits at the kerb, looking north", () => {
  const look = marks.SPAWN.getWorldDirection(new Vector3());
  expect(look.x).toBeLessThan(-0.999);
  expect(marks.RIDE_1.getWorldDirection(new Vector3()).z).toBeLessThan(-0.999);
  expect(marks.RIDE_1.position.x + 0.95).toBeLessThan(zone.cut[2]);
});

test("every spot of the rectangle has a floor", () => {
  const [x0, y0, x1, y1] = zone.cut;
  for (let x = x0 + 0.5; x < x1; x += 2.5) for (let y = y0 + 0.5; y < y1; y += 2.5) {
    const floor = world.floorHeight(x, -y, 1.0);
    expect(floor, `${x}, ${y}`).not.toBeNull();
    expect(Math.abs(floor.y)).toBeLessThan(1.0);
  }
});

test("round the square, round the platform, through the open gate to the porch and to the old chedi", () => {
  const route = [[45.8, -0.5], [27.5, -0.6], [12, -0.6], [9.5, -0.6], [8.6, -9.4], [0, -9.4], [-4.9, -8.2], [0, -9.4], [8.6, -9.4], [9.5, 8.2], [0, 8.2], [-4.9, 7.4], [0, 8.2], [8.6, 9.6], [8, 27.2],
    [-4.2, 27.1], [-8, 27.1], [-14.8, 24], [-14.9, -0.6], [-14.9, -24], [-22, -26.6], [-34.5, -26.2], [-34.5, -37.6], [-48, -37.6], [-48, -26.4], [-81, -27], [-81.6, 29], [-15, 29.8],
    [-8, 27.1], [-4.2, 27.1], [8, 27.2], [18, 8.2], [44, 4.6]];
  const { at, blocked } = walk(route);
  expect(blocked, `stands at ${at.x.toFixed(2)}, ${(-at.z).toFixed(2)}`).toBeUndefined();
});

test("floors lie where the stones are: the low step in front of the kings, the lawns, the porch steps, a bench", () => {
  const height = (x, y) => world.floorHeight(x, -y, 3).y;
  for (const [x, y, z] of [[8.9, -0.6, 0.13], [9.4, -0.6, 0], [6.1, -9.6, 0.13], [6.5, -9.6, 0], [-5.2, 7.9, 0.13], [1, 20, 0.06], [24, -34, 0.06], [30, 30, 0.06], [15, 0, 0], [7.7, -17.1, 0.45], [-19.4, 0, 0.95], [-14.9, 0, 0]])
    expect(height(x, y), `${x}, ${y}`).toBeCloseTo(z, 1);
  const { at, blocked } = walk([[-14.9, -0.6], [-19.3, -0.6]]);
  expect(blocked).toBeUndefined();
  expect(at.y).toBeCloseTo(0.95, 1);
});

test("nobody climbs the kings, nobody walks through the hall or a closed gate", () => {
  for (const [from, to] of [[[9, -0.6], [0, -0.6]], [[2.8, -9], [2.8, -0.6]], [[2.8, 8], [2.8, -0.6]], [[-5.1, 7], [-3, -0.6]], [[-14.9, 9], [-24, 9]], [[-10, -36], [-10, -42]], [[-33.6, 37], [-33.6, 43.5]], [[3, 2], [-9, 2]].map((p) => [p[0] === 3 ? 7.5 : p[0], p[1]])]) {
    const { at, blocked } = walk([from, to]);
    expect(blocked, `${from} -> ${to} ended at ${at.toArray()}`).toBeDefined();
    expect(at.y).toBeLessThan(0.4);
  }
  // the platform, seen from above, is one closed block: no point of it can be stood on from outside
  for (let a = 0; a < 32; a++) {
    const c = Math.cos((a / 32) * 2 * Math.PI), s = Math.sin((a / 32) * 2 * Math.PI), start = [0.35 + 9.5 * c, -0.6 + 7.4 * s];
    if (start[0] < -5) continue;
    const { at } = walk([start, [0.35, -0.6]]);
    expect(Math.abs(at.x - 0.35) > 4.9 || Math.abs(at.z - 0.6) > 5.75, `from ${start}`).toBe(true);
  }
});
