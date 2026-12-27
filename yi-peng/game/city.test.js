import { describe, expect, test } from "bun:test";
import { BoxGeometry, Float32BufferAttribute, Matrix4, PerspectiveCamera, Scene } from "three";
import { createBuildings } from "./buildings.js";
import { createCitySkin } from "./city.js";

const squareBuildings = () => ({
  n: 1,
  start: new Uint32Array([0, 4]),
  xz: new Float32Array([-5, -5, 5, -5, 5, 5, -5, 5]),
  height: new Float32Array([8]),
  flag: new Uint8Array([0]),
});

const templeBuilding = () => ({ ...squareBuildings(), flag: new Uint8Array([1]) });

describe("city building skin", () => {
  test("walls follow terrain and details use real geometry", () => {
    const layer = createBuildings(squareBuildings(), new Scene(), { groundAt: (x) => x * 0.1 });
    layer.more(100);
    expect(layer.visible).toBe(1);
    const tile = layer.group.children[0];
    expect(tile.getObjectByName("DETAIL_SHOPS")).toBeUndefined();
    const camera = new PerspectiveCamera(); camera.position.set(0, 2, 0); layer.update(camera, 500); layer.more(100);
    expect(tile.getObjectByName("DETAIL_SHOPS")).toBeTruthy();
    const ys = Array.from(tile.children[0].geometry.attributes.position.array).filter((_, i) => i % 3 === 1);
    expect(Math.min(...ys)).toBeCloseTo(-0.5, 5);
    expect(Math.max(...ys)).toBeGreaterThan(10);
    camera.position.set(5000, 2, 5000); layer.update(camera, 1000);
    expect(tile.getObjectByName("DETAIL_SHOPS")).toBeUndefined();
    camera.position.set(0, 2, 0); layer.update(camera, 1500); layer.more(100);
    expect(tile.getObjectByName("DETAIL_SHOPS")).toBeTruthy();
  });

  test("from kilometres away only the biggest houses of a square are drawn", () => {
    const n = 10, xz = [], height = [];
    for (let i = 0; i < n; i++) { const x = i * 30 - 150, half = 3 + i % 5; xz.push(x - half, -half, x + half, -half, x + half, half, x - half, half); height.push(3 + i); }
    const layer = createBuildings({ n, start: Uint32Array.from({ length: n + 1 }, (_, i) => 4 * i), xz: new Float32Array(xz), height: new Float32Array(height), flag: new Uint8Array(n) }, new Scene());
    layer.more(100);
    const camera = new PerspectiveCamera(), bodies = layer.group.children.map((tile) => tile.children[0].geometry);
    const drawn = () => bodies.map((g) => Math.min(g.index.count, g.drawRange.count));
    camera.position.set(0, 2, 0); layer.update(camera, 500);
    expect(drawn()).toEqual(bodies.map((g) => g.index.count));
    camera.position.set(7000, 700, 0); layer.update(camera, 900);
    for (const g of bodies) {
      expect(g.drawRange.count).toBeLessThan(g.index.count * 0.7);
      const top = (from, to) => { let y = 0; for (let i = from; i < to; i++) y = Math.max(y, g.attributes.position.getY(g.index.getX(i))); return y; };
      expect(top(0, g.drawRange.count)).toBeGreaterThan(top(g.drawRange.count, g.index.count));
    }
  });

  test("cut rectangles remove city footprints", () => {
    const layer = createBuildings(squareBuildings(), new Scene(), { cuts: [[-6, -6, 6, 6]] });
    expect(layer.pending).toBe(0);
    expect(layer.visible).toBe(0);
  });

  test("temples use colored tiers and glowing eaves while the far-window shader preserves fog", () => {
    const layer = createBuildings(templeBuilding(), new Scene()); layer.more(100);
    const tile = layer.group.children[0], body = tile.children[0];
    expect(tile.getObjectByName("TEMPLE_GLOW_EAVES")).toBeTruthy();
    const colors = body.geometry.attributes.color.array;
    const unique = new Set(); for (let i = 0; i < colors.length; i += 3) unique.add(`${colors[i].toFixed(2)},${colors[i + 1].toFixed(2)},${colors[i + 2].toFixed(2)}`);
    expect(unique.size).toBeGreaterThan(4);
    const shader = { vertexShader: "#include <common>\n#include <begin_vertex>\n#include <fog_vertex>", fragmentShader: "#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>\n#include <fog_fragment>" };
    body.material.onBeforeCompile(shader);
    expect(shader.fragmentShader).toContain("totalEmissiveRadiance");
    expect(shader.fragmentShader).toContain("#include <fog_fragment>");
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
