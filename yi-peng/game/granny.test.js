import { afterEach, describe, expect, test } from "bun:test";
import { Group, Scene, Vector3 } from "three";
import { grannies, grannyPlacements } from "./granny.js";
import { blend } from "./person.js";

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

function actualPlaces() {
  return [
    {
      id: "thaphae",
      pos: new Vector3(790, 0, 60),
      marks: [{ name: "SPAWN", pos: new Vector3(800.8000001907349, 0.025, 61.14999997615814), yaw: -1.64 }],
    },
    {
      id: "doisuthep",
      pos: new Vector3(-6780, 752.8, -1840),
      marks: [{ name: "FX_finale", pos: new Vector3(-6731.98445892334, 754.3, -1821.818515777588) }],
    },
  ];
}

describe("Yai Sai placements", () => {
  test("opening placement is 2.4m from the kitten and leaves the gate axis open", () => {
    const { opening } = grannyPlacements(actualPlaces());
    expect(opening.granny.distanceTo(opening.spawn)).toBeCloseTo(Math.hypot(1.45, 1.9), 6);
    const gateDirection = opening.gate.clone().sub(opening.spawn).normalize();
    const grannyDirection = opening.granny.clone().sub(opening.spawn).normalize();
    expect(Math.abs(gateDirection.x * grannyDirection.z - gateDirection.z * grannyDirection.x)).toBeGreaterThan(0.65);
    expect(opening.camera.position.y).toBeGreaterThan(opening.spawn.y + 1.4);
  });

  test("portrait keeps Yai Sai on screen and the phone camera starts at her right rear", () => {
    const {opening,finale}=grannyPlacements(actualPlaces(),390/844);
    const side=opening.granny.clone().sub(opening.spawn);
    expect(side.length()).toBeCloseTo(Math.hypot(1.45,1.9));
    expect(Math.abs(side.z)).toBeLessThan(1.1);
    const offset=finale.quarter.position.clone().sub(finale.granny);
    expect(offset.dot(new Vector3(Math.sin(finale.yaw),0,Math.cos(finale.yaw)))).toBeLessThan(0);
    expect(offset.dot(new Vector3(-Math.cos(finale.yaw),0,Math.sin(finale.yaw)))).toBeGreaterThan(1.5);
  });

  test("finale uses the actual second terrace bench and keeps both cameras behind the pair", () => {
    const { finale } = grannyPlacements(actualPlaces());
    expect(finale.bench.x).toBeCloseTo(-6745.93860987484, 5);
    expect(finale.bench.y).toBeCloseTo(752.8, 5);
    expect(finale.bench.z).toBeCloseTo(-1832.41306986119, 5);
    expect(finale.kitten.distanceTo(finale.granny)).toBeGreaterThan(1);
    const forward = new Vector3(Math.sin(finale.yaw), 0, Math.cos(finale.yaw));
    expect(finale.first.position.clone().sub(finale.granny).dot(forward)).toBeLessThan(0);
    expect(finale.last.position.clone().sub(finale.granny).dot(forward)).toBeLessThan(0);
    expect(finale.first.target.clone().sub(finale.first.position).dot(forward)).toBeGreaterThan(0);
  });
});

describe("the two of them", () => {
  test("they wait on both sides of the gate, seen from the kitten", () => {
    for (const aspect of [1.6, 390 / 844]) {
      const { opening } = grannyPlacements(actualPlaces(), aspect);
      const gate = opening.gate.clone().sub(opening.spawn).setY(0).normalize();
      const side = p => { const d = p.clone().sub(opening.spawn); return gate.x * d.z - gate.z * d.x; };
      expect(side(opening.granny) * side(opening.friend)).toBeLessThan(0);
      expect(opening.granny.distanceTo(opening.friend)).toBeGreaterThan(1.1);
    }
  });

  test("both fit on the bench of 1.9 m, Yai Sri between her friend and the kitten", () => {
    const { finale } = grannyPlacements(actualPlaces());
    expect(finale.granny.distanceTo(finale.friend)).toBeGreaterThan(.75);
    for (const p of [finale.granny, finale.friend]) expect(p.distanceTo(finale.bench)).toBeLessThan(.95 - .3);
    expect(finale.friend.distanceTo(finale.kitten)).toBeLessThan(finale.granny.distanceTo(finale.kitten));
    expect(finale.friend.distanceTo(finale.kitten)).toBeGreaterThan(1);
  });

  test("a missing figure is asked for once, never loaded, and stays out of the picture", async () => {
    const calls = [];
    globalThis.fetch = async (url, options) => { calls.push([url, options.method]); return { ok: false, status: 404 }; };
    const people = grannies(new Scene(), actualPlaces(), new Group());
    expect(await Promise.all(people.pair.map(p => p.loaded))).toEqual([null, null]);
    expect(calls).toEqual([["./people/yaisai/yaisai.glb", "HEAD"], ["./people/yaisri/yaisri.glb", "HEAD"]]);
    const [sai] = people.pair;
    sai.show(true); sai.play("walk", "stand", 1.2); sai.tick(.016);
    expect(sai.available).toBe(false);
    expect(sai.group.visible).toBe(false);
  });
});

test("changing clips halfway never lets the resting pose through", () => {
  const clips = { stand: { weight: 1 }, walk: { weight: 0 }, run: { weight: 0 } };
  let least = 2;
  const order = ["walk", "run", "stand", "walk", "stand", "run"];
  for (let i = 0; i < 60; i++) {
    blend(clips, order[Math.floor(i / 5) % order.length], .016);
    least = Math.min(least, Object.values(clips).reduce((sum, c) => sum + c.share, 0));
  }
  expect(least).toBeCloseTo(1);
  for (let i = 0; i < 20; i++) blend(clips, "stand", .016);
  expect(clips.stand.share).toBe(1);
  expect(clips.walk.share + clips.run.share).toBe(0);
});
