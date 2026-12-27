import { describe, expect, test } from "bun:test";
import { PerspectiveCamera, Scene } from "three";
import { createBuildings, roofColorForId } from "./buildings.js";

function twoShops() {
  return {
    n: 2,
    start: new Uint32Array([0, 4, 8]),
    xz: new Float32Array([
      10, 10, 20, 10, 20, 20, 10, 20,
      23, 10, 33, 10, 33, 20, 23, 20,
    ]),
    height: new Float32Array([8, 10]),
    flag: new Uint8Array([0, 0]),
  };
}

function compileBody(material) {
  const shader = {
    vertexShader: "#include <common>\n#include <begin_vertex>",
    fragmentShader: "#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>\n#include <fog_fragment>",
  };
  material.onBeforeCompile(shader);
  return shader;
}

describe("near Chiang Mai facades", () => {
  test("merged walls carry stable local coordinates, building variation, and roof coordinates", () => {
    const layer = createBuildings(twoShops(), new Scene());
    layer.more(100);
    const body = layer.group.children[0].children[0], geometry = body.geometry;
    expect(body.material.flatShading).toBeTrue();
    expect(geometry.attributes.facade.count).toBe(geometry.attributes.position.count);
    const facade = geometry.attributes.facade.array;
    const wallSeeds = new Set(), roofSeeds = new Set();
    let localOrigins = 0;
    for (let i = 0; i < facade.length; i += 4) {
      const kind = Math.floor(facade[i + 3] + 0.001);
      if (kind === 1 || kind === 2) {
        wallSeeds.add(facade[i + 2].toFixed(3));
        if (facade[i] === 0) localOrigins++;
      }
      if (kind === 3) roofSeeds.add(facade[i + 2].toFixed(2));
    }
    expect(wallSeeds.size).toBeGreaterThan(4);
    expect(roofSeeds.size).toBe(2);
    expect(localOrigins).toBeGreaterThanOrEqual(8);
  });

  test("shader contains the complete distance-gated facade language without view-direction mapping", () => {
    const layer = createBuildings(twoShops(), new Scene());
    layer.more(100);
    const shader = compileBody(layer.group.children[0].children[0].material);
    expect(shader.vertexShader).toContain("attribute vec4 facade");
    expect(shader.vertexShader).toContain("vBuildingWorldPosition");
    expect(shader.fragmentShader).toContain("smoothstep(70.0, 90.0, buildingDistance)");
    expect(shader.fragmentShader).toContain("buildingCurtain");
    expect(shader.fragmentShader).toContain("buildingSill");
    expect(shader.fragmentShader).toContain("buildingShutter");
    expect(shader.fragmentShader).toContain("buildingBalcony");
    expect(shader.fragmentShader).toContain("buildingEaveStain");
    expect(shader.fragmentShader).toContain("buildingTileCourse");
    expect(shader.fragmentShader).toContain("buildingRidge");
    expect(shader.fragmentShader).toContain("buildingRideDistance");
    expect(shader.fragmentShader).toContain("buildingBrightness=max(buildingBrightness,.72*buildingRideLit)");
    expect(shader.fragmentShader).toContain("* 5.0) / 4.0");
    expect(shader.fragmentShader).not.toContain("cameraDirection");
    expect(shader.fragmentShader).toContain("#include <fog_fragment>");
  });

  test("folding doors and striped awnings remain one near detail draw", () => {
    const layer = createBuildings(twoShops(), new Scene());
    layer.more(100);
    const camera = new PerspectiveCamera();
    camera.position.set(15, 2, 15);
    layer.update(camera, 0);
    layer.more(100);
    const tile = layer.group.children[0], shops = tile.getObjectByName("DETAIL_SHOPS"), windows = tile.getObjectByName("DETAIL_WINDOWS");
    expect(shops).toBeTruthy();
    expect(shops.visible).toBe(true);
    expect(shops.geometry.attributes.position.count).toBeGreaterThan(200);
    expect(windows).toBeUndefined();
    camera.position.y = 40;
    layer.update(camera, 1);
    expect(shops.visible).toBe(false);
  });

  test("turquoise is exactly one roof in fifteen and consecutive roofs vary", () => {
    const colors = Array.from({ length: 150 }, (_, id) => roofColorForId(id).join(","));
    expect(colors.filter((color) => color === "0.12,0.27,0.26")).toHaveLength(10);
    for (let i = 1; i < colors.length; i++) expect(colors[i]).not.toBe(colors[i - 1]);
  });
});
