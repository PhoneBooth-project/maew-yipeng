import { describe, expect, test } from "bun:test";
import { BoxGeometry, Float32BufferAttribute, Matrix4, PerspectiveCamera, Scene } from "three";
import { createCitySkin, greenery, mitres } from "./city.js";

describe("streets outside the old town", () => {
  test("the pieces of a street meet in every bend: both sides share their corners", () => {
    const p = [[0, 0], [10, 0], [18, 6], [18, 20]], sides = mitres(p, 3);
    expect(sides.length).toBe(4); expect(sides[0]).toEqual([-0, 3]); expect(Math.hypot(...sides[1])).toBeGreaterThan(3); expect(Math.hypot(...sides[1])).toBeLessThan(3.6);
    // A hairpin does not send its corner to the other end of the city.
    expect(Math.hypot(...mitres([[0, 0], [10, 0], [0, .5]], 3)[1])).toBeLessThan(6.8);
    const skin = createCitySkin({ roads: [{ k: "residential", one: false, lanes: 2, p }], trees: [] }, new Scene()), at = skin.roads.children[0].geometry.attributes.position;
    for (let k = 0; k < 2; k++) for (const [a, b] of [[2, 1], [3, 0]]) for (const c of [0, 2]) expect(at.array[3 * (4 * k + a) + c]).toBeCloseTo(at.array[3 * (4 * k + 4 + b) + c], 4);
  });
  test("they stop at its border, and are as wide as they were measured", () => {
    const skin = createCitySkin({ roads: [{ k: "residential", one: false, lanes: 2, w: 4, p: [[-60, 0], [60, 0]] }], trees: [] }, new Scene(), { town: [-20, -20, 20, 20] }), xs = [], zs = [];
    for (const m of skin.roads.children) for (let i = 0; i < m.geometry.attributes.position.count; i++) { xs.push(m.geometry.attributes.position.getX(i)); zs.push(m.geometry.attributes.position.getZ(i)); }
    expect(xs.every((x) => Math.abs(x) >= 19.99)).toBeTrue(); expect(Math.max(...zs)).toBeCloseTo(2, 5); expect(skin.lanes.children.length).toBe(0);
  });
  test("trees grow where it is green today", () => {
    const file = new Uint8Array(384 * 192); for (let j = 192; j < 200; j++) for (let i = 96; i < 100; i++) file[j * 192 + i] = 0xff;
    const green = greenery(file.buffer); expect(green(30, 30)).toBe(1); expect(green(-30, 30)).toBe(0); expect(green(9000, 0)).toBe(0);
    const buildings = { n: 0, start: new Uint32Array([0]), xz: new Float32Array(0) }, skin = createCitySkin({ roads: [], trees: [], water: [], box: [-300, -300, 300, 300] }, new Scene(), { buildings, green });
    expect(skin.trees.extra).toBeGreaterThan(40); for (const [x, z] of skin.trees.spots) { expect(x).toBeGreaterThan(-12); expect(x).toBeLessThan(172); expect(z).toBeGreaterThan(-12); }
  });
});

describe("road skin", () => {
  test("water-crossing road segments become elevated bridges", () => {
    const city = { roads: [{ k: "primary", one: false, lanes: 2, p: [[-10, 0], [10, 0]] }], trees: [] };
    const skin = createCitySkin(city, new Scene(), { groundAt: () => 2, isWater: () => true, lite: true });
    expect(skin.bridgeSegments).toBe(1);
    for (const mesh of skin.roads.children) expect(mesh.geometry.attributes.position.array[1]).toBeCloseTo(2.04, 5);
    expect(skin.lanes.children.reduce((n, mesh) => n + mesh.geometry.attributes.position.count, 0)).toBeGreaterThan(0);
    expect(skin.trees.count).toBe(0);
    expect(skin.trees.crown.instanceColor).toBeNull();
  });

  test("lamps stand 0.6 metres beyond the kerb", () => {
    const city = { roads: [{ k: "primary", one: false, lanes: 2, p: [[-100, 0], [100, 0]] }], trees: [] };
    const skin = createCitySkin(city, new Scene());
    expect(skin.lamps.count).toBeGreaterThan(0);
    const camera = new PerspectiveCamera(), matrix = new Matrix4(); skin.update(camera); skin.lamps.pole.getMatrixAt(0, matrix);
    expect(Math.abs(matrix.elements[14])).toBeCloseTo(5.6, 5);
  });

  test("swap far crowns for kit geometry within 150 metres and restore them on leaving", () => {
    const skin = createCitySkin({roads:[],trees:[[0,2],[180,0]]},new Scene(),{treeModel:new BoxGeometry()});
    const camera=new PerspectiveCamera(), matrix=new Matrix4();
    camera.lookAt(180,0,0);
    skin.update(camera);
    expect(skin.trees.near.count).toBe(1);
    skin.trees.crown.getMatrixAt(0,matrix);
    expect(skin.trees.crown.count).toBe(1);
    expect(matrix.elements[12]).toBeCloseTo(180);
    camera.position.set(440,0,0);camera.lookAt(0,0,0);
    skin.update(camera);
    expect(skin.trees.near.count).toBe(0);
    skin.trees.crown.getMatrixAt(0,matrix);
    expect(matrix.elements[5]).toBeGreaterThan(.5);
    camera.position.set(2000,0,0);
    skin.update(camera);
    expect(skin.trees.crown.count).toBe(0);
    camera.position.y=400;camera.lookAt(0,0,0);
    skin.update(camera);
    expect(skin.trees.crown.count).toBe(2);
  });

  test("tree crowns keep a light top and dark underside in both distance bands", () => {
    const treeModel = new BoxGeometry();
    const colors = new Float32Array(treeModel.attributes.position.count * 3).fill(0.3); treeModel.setAttribute("color", new Float32BufferAttribute(colors, 3));
    const skin = createCitySkin({roads:[],trees:[[0,2]]},new Scene(),{treeModel});
    const geometry = skin.trees.crown.geometry, color = geometry.attributes.color, normal = geometry.attributes.normal;
    let top = 0, topCount = 0, bottom = 0, bottomCount = 0;
    for(let i=0;i<color.count;i++){
      if(normal.getY(i)>.25){ top += color.getY(i); topCount++; }
      if(normal.getY(i)<-.25){ bottom += color.getY(i); bottomCount++; }
    }
    expect(top / topCount).toBeGreaterThan(bottom / bottomCount);
    const shader = {fragmentShader:"#include <color_fragment>\n#include <emissivemap_fragment>"};
    skin.trees.near.material.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain("gl_FrontFacing");
    expect(shader.fragmentShader).toContain("vec3(.46,.62,.45)");
  });

  test("extra crowns avoid mapped hazards and use three greens in two tree draw calls", () => {
    const buildings = { n: 1, start: new Uint32Array([0, 4]), xz: new Float32Array([45, 45, 55, 45, 55, 55, 45, 55]) };
    const cut = [65, -100, 100, 100], city = { box: [-100, -100, 100, 100], roads: [{ k: "primary", one: false, lanes: 2, p: [[-100, 0], [100, 0]] }], trees: [] };
    const skin = createCitySkin(city, new Scene(), { buildings, cuts: [cut], insideCut: (x, z) => x >= cut[0] && z >= cut[1] && x <= cut[2] && z <= cut[3], isWater: (x) => x < -80 });
    expect(skin.trees.extra).toBeGreaterThan(0);
    expect(skin.trees.crown.instanceColor).toBeTruthy();
    expect(skin.trees.crown.count).toBe(skin.trees.count);
    const colors = new Set();
    const matrix = new Matrix4();
    for (let i = 0; i < skin.trees.crown.count; i++) {
      const c = skin.trees.crown.instanceColor; colors.add(`${c.getX(i).toFixed(2)},${c.getY(i).toFixed(2)},${c.getZ(i).toFixed(2)}`);
      skin.trees.crown.getMatrixAt(i, matrix); const x = matrix.elements[12], z = matrix.elements[14];
      expect(x).toBeGreaterThanOrEqual(-80); expect(x).toBeLessThan(65); expect(z).toBeGreaterThanOrEqual(-100); expect(z).toBeLessThanOrEqual(100); expect(Math.abs(z)).toBeGreaterThan(5.6); expect(x >= 45 && x <= 55 && z >= 45 && z <= 55).toBeFalse();
    }
    expect(colors.size).toBe(3);
  });
});
