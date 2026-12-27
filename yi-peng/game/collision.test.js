import { describe, expect, test } from "bun:test";
import { AnimationClip, AnimationMixer, NumberKeyframeTrack, BoxGeometry, Group, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { clipFade, createKitten, thirdPersonPose, walkRate, loopStride } from "./kitten.js";
import {
  CollisionWorld,
  circlePolygonPenetration,
  closestPointOnSegment,
  pointInPolygon,
  resolveCirclePolygons,
  segmentPolygonHit,
} from "./collision.js";

const square = [
  { x: 0, z: 0 }, { x: 10, z: 0 },
  { x: 10, z: 10 }, { x: 0, z: 10 },
];

describe("collision math", () => {
  test("point and closest segment calculations", () => {
    expect(pointInPolygon(5, 5, square)).toBe(true);
    expect(pointInPolygon(12, 5, square)).toBe(false);
    expect(closestPointOnSegment(5, 3, 0, 0, 10, 0)).toEqual({ x: 5, z: 0, t: 0.5 });
  });

  test("circle is pushed out and slides along a building", () => {
    const penetration = circlePolygonPenetration(-0.1, 5, 0.25, square);
    expect(penetration.depth).toBeCloseTo(0.15, 5);
    expect(penetration.x).toBeLessThan(0);
    const result = resolveCirclePolygons({ x: 0.1, z: 4 }, 0.25, [square]);
    expect(result.x).toBeLessThan(-0.24);
    expect(result.z).toBeCloseTo(4, 5);
  });

  test("camera segment finds building boundary", () => {
    expect(segmentPolygonHit({ x: -5, z: 5 }, { x: 15, z: 5 }, square)).toBeCloseTo(0.25, 5);
    expect(segmentPolygonHit({ x: -5, z: -5 }, { x: -1, z: -1 }, square)).toBeNull();
  });
});

test("a car pushes people aside, but never through a wall", () => {
  const data = { n: 1, start: new Uint32Array([0, 4]), xz: new Float32Array([0, 0, 10, 0, 10, 10, 0, 10]), height: new Float32Array([5]) };
  const world = new CollisionWorld().addBuildingOutlines(data), still = new Vector3();
  // It stands along the front of the house, one step away from it.
  const car = { top: 1.6, polygon: [{ x: -2.3, z: 3 }, { x: -.3, z: 3 }, { x: -.3, z: 7 }, { x: -2.3, z: 7 }] };
  world.movers = (x, z, r) => x > -2.3 - r && x < -.3 + r && z > 3 - r && z < 7 + r ? [car] : [];
  expect(world.touched(new Vector3(-2.4, 0, 5), .22)).toBe(true);
  expect(world.touched(new Vector3(-3, 0, 5), .22)).toBe(false);
  expect(world.resolve(new Vector3(-2, 0, 5), still, .22).position.x).toBeCloseTo(-2.52, 3);
  expect(world.resolve(new Vector3(-2, 1.7, 5), still, .22).position.x).toBe(-2);
  expect(world.resolve(new Vector3(-.35, 0, 5), still, .22).position.x).toBeLessThan(-.2);
});

test("whoever drives is put back by the houses of the city, but not by a house he flies over", () => {
  const data = { n: 2, start: new Uint32Array([0, 4, 8]), xz: new Float32Array([0, 0, 10, 0, 10, 10, 0, 10, 30, 0, 40, 0, 40, 10, 30, 10]), height: new Float32Array([5, 9]) };
  const world = new CollisionWorld().addBuildingOutlines(data);
  // One metre round, half inside the wall at x = 0.
  const at = world.pushOut({ x: -.5, y: 0, z: 5 }, 1);
  expect(at.x).toBeCloseTo(-1, 2); expect(at.z).toBeCloseTo(5, 3);
  expect(world.pushOut({ x: 41, y: 0, z: 5 }, 1.3).x).toBeCloseTo(41.3, 2);
  expect(world.pushOut({ x: -.5, y: 5.2, z: 5 }, 1).x).toBe(-.5);
  expect(world.pushOut({ x: -3, y: 0, z: 5 }, 1).x).toBe(-3);
});

describe("CollisionWorld city behavior", () => {
  const data = {
    n: 1,
    start: new Uint32Array([0, 4]),
    xz: new Float32Array([0, 0, 10, 0, 10, 10, 0, 10]),
    height: new Float32Array([5]),
  };

  test("indexes outlines and blocks movement through them", () => {
    const world = new CollisionWorld({ heightAt: () => 0 }).addBuildingOutlines(data);
    const result = world.resolve(new Vector3(-0.4, 0, 5), new Vector3(0.3, 0, 0), 0.25);
    expect(result.position.x).toBeLessThan(-0.24);
    expect(result.hit).toBe(true);
  });

  test("pushes kitten back from water and unsupported cuts", () => {
    const wet = new CollisionWorld({ heightAt: () => 0, isWater: (x) => x > 0 });
    expect(wet.resolve(new Vector3(-0.1, 0, 0), new Vector3(0.2, 0, 0)).water).toBe(true);
    const cut = new CollisionWorld({ heightAt: () => 0, insideCut: () => true });
    expect(cut.floorHeight(0, 0)).toBeNull();
    expect(cut.resolve(new Vector3(0, 0, 0), new Vector3(0.1, 0, 0)).position.x).toBe(0);
  });

  test("clips camera before a city footprint", () => {
    const world = new CollisionWorld({ heightAt: () => 0 }).addBuildingOutlines(data);
    const clipped = world.clipCamera(new Vector3(-5, 1, 5), new Vector3(15, 1, 5), 0.2);
    expect(clipped.x).toBeCloseTo(-0.2, 5);
  });

  test("swept BVH collision prevents tunnelling through a thin scene wall", () => {
    const scene = new Group();
    const wall = new Mesh(new BoxGeometry(0.1, 3, 10), new MeshBasicMaterial());
    wall.name = "COL_WALL_main";
    wall.position.y = 1.5;
    scene.add(wall);
    const world = new CollisionWorld({ heightAt: () => 0 }).addScene(scene);
    const result = world.resolve(new Vector3(-1, 0, 0), new Vector3(2, 0, 0), 0.22);
    expect(result.position.x).toBeLessThan(-0.25);
    expect(result.position.x).toBeGreaterThan(-0.3);
  });

  test("separate GLB walls sharing one index each stop movement from both sides", () => {
    const scene = new Group();
    const geometry = new BoxGeometry(.12, 3, 12, 2, 3, 9);
    geometry.clearGroups();
    const other = geometry.clone().rotateY(Math.PI / 2);
    other.setIndex(geometry.index);
    const shared = geometry.index;
    const original = shared.array.slice();
    const a = new Mesh(geometry), b = new Mesh(other);
    a.name = "COL_WALL_A";
    b.name = "COL_WALL_B";
    a.position.y = b.position.y = 1.5;
    b.position.x = 12;
    scene.add(a,b);
    const world = new CollisionWorld().addScene(scene);
    expect(a.geometry.index.array).not.toBe(b.geometry.index.array);
    expect(a.geometry.index.array).not.toBe(shared.array);
    expect(shared.array).toEqual(original);
    for (const sign of [-1,1]) for (const along of [-4.3,-2.7,.3,1.6,4.9]) {
      const x = world.resolve(new Vector3(sign,0,along), new Vector3(-sign*2,0,0));
      const z = world.resolve(new Vector3(12+along,0,sign), new Vector3(0,0,-sign*2));
      expect(x.position.x * sign).toBeCloseTo(.28, 3);
      expect(z.position.z * sign).toBeCloseTo(.28, 3);
    }
  });

  test("scene wall collision preserves the tangential motion", () => {
    const scene = new Group();
    const wall = new Mesh(new BoxGeometry(0.1, 3, 10), new MeshBasicMaterial());
    wall.name = "COL_WALL_slide";
    wall.position.y = 1.5;
    scene.add(wall);
    const world = new CollisionWorld({ heightAt: () => 0 }).addScene(scene);
    const result = world.resolve(new Vector3(-1, 0, -1), new Vector3(2, 0, 2), 0.22);
    expect(result.position.x).toBeLessThan(-0.25);
    expect(result.position.z).toBeGreaterThan(0.8);
  });

  test("rotated ramps support smooth movement over mapped water", () => {
    const scene = new Group();
    scene.rotation.y = 0.18;
    const ramp = new Mesh(new BoxGeometry(6, 0.1, 6), new MeshBasicMaterial());
    ramp.name = "COL_RAMP_bridge";
    ramp.position.y = 1;
    ramp.rotation.z = Math.atan(0.2);
    scene.add(ramp);
    const world = new CollisionWorld({ heightAt: () => 0, insideCut: () => true, isWater: () => true }).addScene(scene);
    const low = world.floorHeight(0, 0, 4);
    const high = world.floorHeight(1, 0, 4);
    expect(low.scene).toBe(true);
    expect(high.y).toBeGreaterThan(low.y + 0.12);
    const uphill = world.resolve(new Vector3(0, low.y, 0), new Vector3(0.5, 0, 0), 0.22, 0.85, 0.35);
    expect(uphill.water).toBe(false);
    expect(uphill.position.y).toBeCloseTo(world.floorHeight(0.5, 0, 4).y, 5);
    const downhill = world.resolve(high ? new Vector3(1, high.y, 0) : new Vector3(), new Vector3(-0.5, -0.02, 0), 0.22, 0.85, 0.35);
    expect(downhill.position.y).toBeCloseTo(world.floorHeight(0.5, 0, 4).y, 5);
  });

  test("camera hits rotated GLB walls and raycasts only nearby BVHs", () => {
    const scene = new Group();
    scene.rotation.y = Math.PI / 4;
    const geometry = new BoxGeometry(0.1, 3, 8);
    for (let i = 0; i < 121; i++) {
      const wall = new Mesh(geometry, new MeshBasicMaterial());
      wall.name = `COL_WALL_${i}`;
      wall.position.set(i ? 500 + i * 10 : 0, 1.5, 0);
      scene.add(wall);
    }
    const world = new CollisionWorld({ heightAt: () => 0 }).addScene(scene);
    world.stats.bvhTests = 0;
    const clipped = world.clipCamera(new Vector3(-3, 1, 0), new Vector3(3, 1, 0), 0.18);
    expect(clipped.x).toBeLessThan(-0.1);
    expect(clipped.x).toBeGreaterThan(-1);
    expect(world.stats.bvhTests).toBeLessThan(4);
  });
});

test("the camera of a walk looks through stalls and over low houses, but stays out of houses and closed things", () => {
  const scene = new Group(), add = (name, size, at, more = {}) => {
    const wall = new Mesh(new BoxGeometry(...size), new MeshBasicMaterial());
    wall.name = name; wall.position.set(...at); Object.assign(wall.userData, more); scene.add(wall);
  };
  add("COL_WALL_stall", [2, 2.4, 2], [0, 1.2, 10]); add("COL_WALL_low", [9, 1.2, 1], [20, .6, 10]);
  add("COL_WALL_truck", [2, 2.4, 4.4], [40, 1.2, 10], { solid: true }); add("COL_WALL_gate", [9, 5, 1], [60, 2.5, 10]);
  const world = new CollisionWorld({ heightAt: () => 0 }).addScene(scene)
    .addBuildingOutlines({ n: 2, start: [0, 4, 8], xz: [78, 9, 82, 9, 82, 11, 78, 11, 98, 9, 102, 9, 102, 11, 98, 11], height: [6, 1.4] });
  const far = (x, y = 1, big = true) => world.clipCamera(new Vector3(x, .9, 14), new Vector3(x, y, 4), .2, big).z;
  expect(far(0)).toBe(4); expect(far(20)).toBe(4);
  for (const x of [40, 60, 80]) { expect(far(x)).toBeGreaterThan(10); expect(far(x)).toBeLessThan(12.6); }
  // A garden shed: over its roof, not through it.
  expect(far(100)).toBeGreaterThan(10); expect(far(100, 5)).toBe(4);
  // Everybody else, a granny who looks for a way for example, still meets every one of them.
  for (const x of [0, 40, 60, 80]) expect(far(x, 1, false)).toBeGreaterThan(10);
});

describe("kitten controller", () => {
  test("a stride interpolates across frame zero without changing the loop length or jump", () => {
    const track = new NumberKeyframeTrack(".position[x]", [1/24, .5], [.19, .136]);
    const run = new AnimationClip("run", .5, [track]);
    const jump = new AnimationClip("jump", .5, [track.clone()]);
    expect(loopStride(jump).tracks[0].times.length).toBe(2);
    expect(loopStride(run).duration).toBe(.5);
    expect(loopStride(run).tracks[0].times.length).toBe(3);
    expect(track.createInterpolant().evaluate(1/48)[0]).toBeCloseTo(.163);
  });

  test("the short walk stride uses its measured rate and caps at 3.6", () => {
    expect(walkRate(.193)).toBe(1);
    expect(walkRate(.386)).toBe(2);
    expect(walkRate(1.6)).toBe(3.6);
    expect(walkRate(5)).toBe(3.6);
  });

  test("choose named run, jump and sit clips when supplied, preserving the two-clip fallback", () => {
    const k = createKitten({modelUrl:null});
    k.mixer = new AnimationMixer(k.group);
    function add(name){ k.actions[name] = k.mixer.clipAction(new AnimationClip(name, 1, [])); }
    add("idle"); add("walk");
    k.animate(.03,5);
    expect(k.currentAction).toBe(k.actions.walk);
    expect(k.currentAction.timeScale).toBe(3.6);
    k.setRidePose(new Vector3());
    expect(k.currentAction).toBe(k.actions.idle);
    add("run"); add("jump"); add("sit");
    k.animate(.03,0);
    expect(k.currentAction).toBe(k.actions.sit);
    k.leaveRide();
    k.animate(.03,5);
    expect(k.currentAction).toBe(k.actions.run);
    // A moment without ground, on a kerb or a stair, is no jump. Going up is, and so is a longer fall.
    k.animate(.03,2.32,false);
    expect(k.currentAction).not.toBe(k.actions.jump);
    k.velocity.y = 4.6;
    k.animate(.03,2.32,false);
    expect(k.currentAction).toBe(k.actions.jump);
    k.velocity.y = 0;
    k.animate(.03,1.6,true);
    expect(k.currentAction).toBe(k.actions.run);
    for (let i=0;i<5;i++) k.animate(.03,1.6,false);
    expect(k.currentAction).toBe(k.actions.jump);
  });

  test("third-person pose stays behind the facing direction", () => {
    const pose = thirdPersonPose(new Vector3(10, 0, 20), 0, 3, 1.2);
    expect(pose.target.toArray()).toEqual([10, 0.52, 20]);
    expect(pose.desired.z).toBeCloseTo(17, 5);
    expect(pose.desired.y).toBeCloseTo(1.72, 5);
  });

  test("K1 rates, jump landing, six seconds of rest, wake-up and partial clips", () => {
    const k = createKitten({modelUrl:null});
    k.mixer = new AnimationMixer(k.group);
    for (const name of ["idle","walk","run","jump","sit"]) {
      k.actions[name] = k.mixer.clipAction(new AnimationClip(name, name === "jump" ? .9 : 1, []));
    }
    k.animate(.02,.799);
    expect(k.currentAction).toBe(k.actions.walk);
    expect(k.currentAction.timeScale).toBe(3.6);
    for (const speed of [.8, 1.6]) {
      k.animate(.02,speed);
      expect(k.currentAction).toBe(k.actions.run);
      expect(k.currentAction.timeScale).toBeCloseTo(speed/1.99);
    }
    k.animate(.02,5);
    expect(k.currentAction.timeScale).toBeCloseTo(5/1.99);
    k.velocity.y = 4.6;
    k.animate(.02,0,false);
    expect(k.currentAction.timeScale).toBeCloseTo(.9/(2*Math.sqrt(2.2/9.81)));
    k.velocity.y = 0;
    for (let i=0;i<119;i++) k.animate(.05,0);
    expect(k.currentAction).toBe(k.actions.idle);
    k.animate(.06,0);
    expect(k.currentAction).toBe(k.actions.sit);
    k.animate(.02,.386);
    expect(k.currentAction).toBe(k.actions.walk);
    expect(k.idleTime).toBe(0);
    expect(clipFade("idle","walk")).toBe(.17);
    expect(clipFade("walk","run")).toBe(.25);
    expect(clipFade("idle","sit")).toBe(.5);
    expect(clipFade("sit","idle")).toBe(.5);
    delete k.actions.jump;
    k.animate(.01,2.32,false);
    expect(k.currentAction).toBe(k.actions.walk);
    k.animate(10,0,true,false);
    expect(k.currentAction).toBe(k.actions.idle);
  });

  test("walk, run, grounding, and jump use metre-scale motion", () => {
    const world = new CollisionWorld({ heightAt: () => 0 });
    const kitten = createKitten({ modelUrl: null });
    kitten.grounded = true;
    for (let i = 0; i < 120; i++) kitten.update(1 / 60, { z: 1 }, world);
    expect(kitten.position.z).toBeGreaterThan(2.7);
    expect(kitten.position.z).toBeLessThan(3.3);
    expect(kitten.grounded).toBe(true);
    const start = kitten.position.z;
    kitten.update(1 / 60, { z: 1, run: true, jump: true }, world);
    let apex = kitten.position.y;
    for (let i = 0; i < 120 && !kitten.grounded; i++) {
      kitten.update(1 / 60, { z: 1, run: true, jump: false }, world);
      apex = Math.max(apex, kitten.position.y);
    }
    expect(apex).toBeGreaterThan(1.02);
    expect(apex).toBeLessThan(1.18);
    expect(kitten.position.z - start).toBeGreaterThan(2.0);
    expect(kitten.position.z - start).toBeLessThan(2.55);
  });

  test("positive horizontal input moves toward camera screen-right", () => {
    const world = new CollisionWorld({ heightAt: () => 0 });
    const kitten = createKitten({ modelUrl: null });
    kitten.grounded = true;
    for (let i = 0; i < 30; i++) kitten.update(1 / 60, { x: 1, cameraYaw: 0 }, world);
    expect(kitten.position.x).toBeLessThan(-0.5);
    expect(Math.abs(kitten.position.z)).toBeLessThan(0.01);
  });

  test("ride pose follows a roof and returns to locomotion", () => {
    const kitten = createKitten({ modelUrl: null });
    kitten.setRidePose(new Vector3(3, 2, 4), Math.PI / 2, 1.1);
    expect(kitten.position.toArray()).toEqual([3, 3.1, 4]);
    expect(kitten.sitting).toBe(true);
    expect(kitten.group.userData.rig.body.rotation.x).toBeLessThan(0);
    kitten.leaveRide();
    expect(kitten.sitting).toBe(false);
    expect(kitten.group.userData.rig.body.rotation.x).toBe(0);
  });
});
