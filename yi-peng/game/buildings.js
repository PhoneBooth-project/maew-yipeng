// Reads city/buildings.bin: { n, start, xz, height, flag }. The corners of house i are xz[2 * start[i]] .. xz[2 * start[i + 1] - 1], in metres,
// x to the east and z to the south; flag 1 is a place of worship, 2 an assumed height. What a house looks like: house-plan.js, houses.js.
export function readBuildings(file) {
  const bytes = new Uint8Array(file), head = new DataView(file);
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== "CMB1") throw new Error("Invalid Chiang Mai building file");
  const n = head.getUint32(4, true), corners = head.getUint32(8, true);
  let at = 12;
  const whole = () => { let value = 0, shift = 0, byte; do { byte = bytes[at++]; value |= (byte & 127) << shift; shift += 7; } while (byte > 127); return value; };
  const signed = () => { const value = whole(); return value & 1 ? -(value + 1) / 2 : value / 2; };
  const start = new Uint32Array(n + 1), xz = new Float32Array(corners * 2), height = new Float32Array(n), flag = new Uint8Array(n);
  let firstX = 0, firstZ = 0, corner = 0;
  for (let i = 0; i < n; i++) {
    let x = (firstX += signed()), z = (firstZ += signed());
    const count = whole(), packed = whole(); height[i] = (packed >> 2) / 10; flag[i] = packed & 3;
    for (let k = 0; k < count; k++) { if (k) { x += signed(); z += signed(); } xz[corner * 2] = x / 10; xz[corner * 2 + 1] = z / 10; corner++; }
    start[i + 1] = corner;
  }
  if (corner !== corners || at !== bytes.length) throw new Error("Broken Chiang Mai building file");
  return { n, start, xz, height, flag };
}
