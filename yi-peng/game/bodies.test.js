import { describe, expect, test } from "bun:test";
import { Scene, Vector3 } from "three";
import { LAMPS, WHEEL, lamplight, rolled, rolling, underneath, vehicleGeometry } from "./bodies.js";
import {DIMENSIONS} from './drivers.js'
import {ROOF_HEIGHT,SEAT_BACK} from './traffic.js'

// Length and width of the space that a driver keeps free, and how high the kitten sits.
const SIZE = { car: [4.64, 2.16, 1.595], truck: [7.38, 2.5, 2.725], bus: [9.2, 2.62, 2.88], songthaew: [5.82, 2.16, 2.27] };

describe("bodies of the cars", () => {
  for (const [kind, [length, width, roof]] of Object.entries(SIZE)) for (const close of [true, false]) {
    test(`${close ? "near" : "far"} ${kind}: whole, no larger than its lane, wheels on the road`, () => {
      const shape = vehicleGeometry(kind, close), { position, normal, color, gloss } = shape.attributes;
      expect(position.array.every(Number.isFinite)).toBeTrue();
      expect(normal.array.every(Number.isFinite)).toBeTrue();
      expect(color.count).toBe(position.count); expect(gloss.count).toBe(position.count);
      shape.computeBoundingBox();
      const { min, max } = shape.boundingBox;
      // The mirrors of a bus hang out in front.
      expect(max.z).toBeLessThanOrEqual(length / 2 + .1); expect(min.z).toBeGreaterThanOrEqual(-length / 2 - .02);
      expect(Math.max(max.x, -min.x)).toBeLessThanOrEqual(width / 2 + .02);
      expect(min.y).toBeGreaterThan(-.02); expect(min.y).toBeLessThan(.03);
      // What is drawn there is near where the kitten sits. The box on a bus and the rack of a red truck are higher.
      expect(max.y).toBeGreaterThan(roof - .02); expect(max.y).toBeLessThan(roof + .2);
      const triangles = (shape.index?.count ?? position.count) / 3;
      expect(triangles).toBeLessThan(close ? 12_000 : 2000);
      shape.dispose();
    });
  }
  test("a good part of every body takes the paint of its car", () => {
    for (const kind of Object.keys(SIZE)) {
      const { color } = vehicleGeometry(kind, false).attributes;
      let white = 0;
      for (let i = 0; i < color.count; i++) white += Number(color.getX(i) === 1 && color.getY(i) === 1 && color.getZ(i) === 1);
      expect(white / color.count).toBeGreaterThan(.1);
    }
  });
  test("only the wheels turn, each one around its own axle, and their rims are not all alike", () => {
    for (const kind of Object.keys(SIZE)) for (const close of [true, false]) {
      const { position, color, hub } = vehicleGeometry(kind, close).attributes, r = WHEEL[kind], axles = new Map();
      expect(hub.count).toBe(position.count);
      for (let i = 0; i < hub.count; i++) {
        if (!hub.getZ(i)) continue;
        const up = position.getY(i) - hub.getX(i), ahead = position.getZ(i) - hub.getY(i), far = Math.hypot(up, ahead);
        expect(hub.getX(i)).toBeCloseTo(r, 5); expect(far).toBeLessThan(r + .001);
        const key = hub.getY(i).toFixed(2) + (position.getX(i) > 0 ? " left" : " right"), wheel = axles.get(key) ?? { most: 0, light: 0, dark: 0 };
        wheel.most = Math.max(wheel.most, far);
        if (far > r * .3 && far < r * .62) wheel[color.getX(i) > .3 ? "light" : "dark"]++;
        axles.set(key, wheel);
      }
      expect(axles.size).toBe(kind === "truck" ? 6 : 4);
      if (!close) {
        // Seen from far away a rim is light and dark in turn all around, ten corners of it.
        const rim = new Map();
        for (let i = 0; i < hub.count; i++) {
          const up = position.getY(i) - r, ahead = position.getZ(i) - hub.getY(i), far = Math.hypot(up, ahead);
          if (!hub.getZ(i) || far < r * .5 || far > r * .6) continue;
          const corner = `${hub.getY(i).toFixed(2)} ${position.getX(i) > 0} ${(Math.round(Math.atan2(up, ahead) * 5 / Math.PI) + 10) % 10}`, light = color.getX(i) > .3;
          expect(rim.get(corner) ?? light).toBe(light); rim.set(corner, light);
        }
        expect(rim.size).toBe(axles.size * 10);
        for (const [corner, light] of rim) { const [z, left, n] = corner.split(" "); expect(rim.get(`${z} ${left} ${(+n + 1) % 10}`)).toBe(!light); }
      }
      for (const { most, light, dark } of axles.values()) { expect(most).toBeGreaterThan(r * .99); expect(light).toBeGreaterThan(4); expect(dark).toBeGreaterThan(4); }
    }
  });
  test("a wheel rolls the way its car drives, and never seems to run backwards", () => {
    // The shader's own sum: y' = c y - s z, z' = s y + c z. The top of a wheel goes to the front, +z.
    const a = rolled(0, .05, .4), top = [Math.cos(a), Math.sin(a)];
    expect(a).toBeCloseTo(.125, 6); expect(top[1]).toBeGreaterThan(0);
    expect(rolled(1, 0, .4)).toBe(1);
    // 65 m/s at 60 pictures a second: less than half of the way to the next of five holes.
    const fast = rolled(0, 65 / 60, .4); expect(fast).toBeGreaterThan(.3); expect(fast).toBeLessThan(Math.PI / 5);
    let turn = 0; for (let i = 0; i < 5000; i++) { turn = rolled(turn, .2, .335); expect(turn).toBeLessThan(2 * Math.PI); }
  });
  test("the shader turns points and normals, with one number for a single car and one for each of many", () => {
    const material = { onBeforeCompile(shader) { shader.vertexShader += "//before"; }, customProgramCacheKey: () => "key-" }, one = { value: 0 };
    rolling(material, one);
    const shader = { uniforms: {}, vertexShader: "#include <beginnormal_vertex>\n#include <begin_vertex>\n" };
    material.onBeforeCompile(shader);
    expect(shader.uniforms.singleRoll).toBe(one); expect(material.customProgramCacheKey()).toBe("key-rolling");
    for (const part of ["objectNormal.yz=turned", "transformed.yz=hub.xy+turned", "attribute float roll", "uniform float singleRoll", "//before", "#include <begin_vertex>"]) expect(shader.vertexShader).toContain(part);
  });
  test("lamps sit on the body: in front, behind, and none outside it", () => {
    for (const [kind, [length, width]] of Object.entries(SIZE)) {
      const [front, back] = LAMPS[kind];
      expect(front[2]).toBeGreaterThan(length / 2 - .6); expect(back[2]).toBeLessThan(-length / 2 + .6);
      for (const [half, height, ahead] of LAMPS[kind]) {
        expect(half).toBeLessThan(width / 2); expect(height).toBeGreaterThan(.3); expect(height).toBeLessThan(1.4);
        expect(Math.abs(ahead)).toBeLessThanOrEqual(length / 2 + .1);
      }
    }
  });
});

test("two lamps in front, two behind, four more when it blinks, one shadow", () => {
  const shine = lamplight(4), ground = underneath(4, {});
  shine.begin(); ground.begin();
  shine.add("car", 0, 0, 0, 0, 1); expect(shine.count).toBe(4);
  shine.add("bus", 9, 0, 0, 1, 0, 1, 5, true); expect(shine.count).toBe(12);
  ground.add("car", SIZE.car, 0, 0, 0, 0, 1); expect(ground.count).toBe(1);
  shine.end(); ground.end();
  shine.begin(); expect(shine.count).toBe(0);
  shine.dispose(); ground.dispose();
});

test('the boat floats: its roof looks up, its planks look out, and nothing sticks through them',()=>{
  const {position,normal,color}=vehicleGeometry('boat').attributes;let roof=0,plank=0,n=0
  for(let i=0;i<position.count;i++){
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    // The highest skin over the cargo, and the lowest under the water.
    if(y>2.89&&y<2.92&&Math.abs(x)<.01&&normal.getY(i)>.5)roof++
    if(y<-.3&&Math.abs(z)<4){n++;if(normal.getY(i)<0)plank++}
    if(Math.abs(z)<7.2&&y<.9&&y>0&&z>-5.9)expect(Math.abs(x)).toBeLessThan(1.5)
  }
  expect(roof).toBeGreaterThan(2);expect(plank).toBeGreaterThan(n*.45);expect(color.count).toBe(position.count)
})

test('the small motorbike: within its size, a rider with a helmet, and a seat behind him for the kitten',()=>{
  for(const close of [true,false]){
    const g=vehicleGeometry('scooter',close);g.computeBoundingBox();const {min,max}=g.boundingBox,[l,w]=DIMENSIONS.scooter
    expect(max.z-min.z).toBeLessThan(l+.06);expect(max.z-min.z).toBeGreaterThan(l*.9);expect(max.x-min.x).toBeLessThan(w+.04);expect(max.y).toBeGreaterThan(1.6);expect(max.y).toBeLessThan(1.85);expect(min.y).toBeGreaterThan(-.01)
    // Where the kitten sits there is a seat below and nobody above.
    let seat=0,over=0;for(let i=0;i<g.attributes.position.count;i++){const x=g.attributes.position.getX(i),y=g.attributes.position.getY(i),z=g.attributes.position.getZ(i);if(Math.abs(z+SEAT_BACK.scooter)<.2&&Math.abs(x)<.2){seat=Math.max(seat,y<=ROOF_HEIGHT.scooter+.01?y:0);if(y>ROOF_HEIGHT.scooter+.08)over++}}
    expect(seat).toBeCloseTo(ROOF_HEIGHT.scooter,1);expect(over).toBe(0)
  }
})
