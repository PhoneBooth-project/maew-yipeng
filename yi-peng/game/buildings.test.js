import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { readBuildings } from "./buildings.js";

// The same packing as city/tools/citydata.py: steps in decimetres, 7 bits a byte, signed numbers folded.
function pack(houses) {
  const bytes = [], put = (v) => { while (v > 127) { bytes.push(v & 127 | 128); v >>= 7; } bytes.push(v); }, fold = (v) => v >= 0 ? v * 2 : -v * 2 - 1;
  let px = 0, pz = 0, corners = 0;
  for (const { p, h, f } of houses) {
    const q = p.map(([x, z]) => [Math.round(x * 10), Math.round(z * 10)]);
    put(fold(q[0][0] - px)); put(fold(q[0][1] - pz)); put(q.length); put(Math.round(h * 10) * 4 + f);
    for (let i = 1; i < q.length; i++) { put(fold(q[i][0] - q[i - 1][0])); put(fold(q[i][1] - q[i - 1][1])); }
    [px, pz] = q[0]; corners += q.length;
  }
  const file = new Uint8Array(12 + bytes.length), head = new DataView(file.buffer);
  file.set([67, 77, 66, 49]); head.setUint32(4, houses.length, true); head.setUint32(8, corners, true); file.set(bytes, 12);
  return file.buffer;
}
describe("the outlines of the houses", () => {
  test("come back as they were written, west and north of the middle too", () => {
    const houses = [{ p: [[-3000.5, -12.3], [-2990, -12.3], [-2990, 4]], h: 6.4, f: 0 }, { p: [[800, 900], [812.5, 900], [812.5, 910], [800, 910]], h: 31, f: 3 }], d = readBuildings(pack(houses));
    expect(d.n).toBe(2); expect([...d.start]).toEqual([0, 3, 7]); expect([...d.flag]).toEqual([0, 3]); expect(d.height[1]).toBeCloseTo(31); expect(d.height[0]).toBeCloseTo(6.4);
    houses.flatMap((h) => h.p).forEach(([x, z], i) => { expect(d.xz[2 * i]).toBeCloseTo(x, 3); expect(d.xz[2 * i + 1]).toBeCloseTo(z, 3); });
  });
  test("a file that is no list of houses, or is cut off, is refused", () => {
    const good = pack([{ p: [[0, 0], [5, 0], [5, 5]], h: 4, f: 0 }]); expect(() => readBuildings(new Uint8Array(20).buffer)).toThrow(); expect(() => readBuildings(good.slice(0, good.byteLength - 2))).toThrow();
  });
  test("the city: as many roofs as houses, nothing without walls", () => {
    const read = (name) => { const b = readFileSync(new URL("../city/" + name, import.meta.url)); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }, d = readBuildings(read("buildings.bin"));
    expect(d.n).toBeGreaterThan(110000); expect(read("roofs.bin").byteLength).toBe(d.n); for (let i = 0; i < d.n; i++) if (d.start[i + 1] - d.start[i] < 3) throw new Error("house " + i);
  });
});
