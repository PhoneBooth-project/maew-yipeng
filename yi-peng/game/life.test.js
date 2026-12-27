import { describe, expect, test } from "bun:test";
import { PerspectiveCamera, Scene, Vector3 } from "three";
import { life } from "./life.js";

function pigeonLife() {
  const scene = new Scene();
  const update = life(scene, [{ marks: [{ kind: "pigeons", pos: new Vector3(0, 0, 0), yaw: 0 }] }]);
  const flock = update.group.getObjectByName("PigeonFlock_0");
  return { scene, update, flock };
}

describe("pigeon flocks", () => {
  test("the city says when a flock is startled, and only then", () => {
    const { update, flock } = pigeonLife(), camera = new PerspectiveCamera(); camera.position.set(0, 2, 5);
    expect(flock.children.map((mesh) => mesh.count)).toEqual([14, 14, 14, 14, 14]);
    let startled = 0;
    for (let i = 0; i < 90; i++) { update(i / 60, new Vector3(6 - i * 0.03, 0, 0), camera); startled += update.startled; }
    expect(startled).toBe(0);
    for (let i = 90; i < 240; i++) { update(i / 60, new Vector3(6 - i * 0.03, 0, 0), camera); startled += update.startled; }
    expect(startled).toBe(1);
  });
});
