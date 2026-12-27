// The hall behind the doors of the passenger terminal, and what of the whole terminal nobody walks through. The building itself stands in
// airport-terminal.js. The hall is invented, after the plain halls such buildings have: check-in on the left, whoever arrives on the right, and
// paper lanterns for the festival. The real one looks different. Metres of the map, x east, y up, z south.
const WEST = -1907.4, EAST = -1840.1, WOOD = 0x9f7d56, TRIM = 0xe9dfcc;

// x0 its back wall, x1 the front with the doors (their middles along z, `wide` each), z0 to z1, `high` the ceiling.
export const HALL = { x0: -1873.5, x1: EAST - 6.4, z0: 2003.2, z1: 2123, high: 4.25, wide: 4.4, doors: [2014.75, 2030.85, 2095.4, 2111.5] };

// Its signs in the picture of all signs, see lettering() in airport-houses.js: [left, top, width, height, board, letters, then the lines: [text, top,
// height, width, left, ink], all but the text as parts of the board].
const YELLOW = "#f1b52c", INK = "#17181a", AMBER = "#ffc24a";
const letters = (text) => text.replace(/[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g, "").length;   // marks above and below a letter take no room of their own
const FLIGHTS = [["18:05", "กรุงเทพฯ", "4", "ปิดประตูแล้ว"], ["18:20", "ภูเก็ต", "6", "กำลังขึ้นเครื่อง"], ["18:40", "กรุงเทพฯ", "5", "กำลังขึ้นเครื่อง"], ["19:10", "อุบลราชธานี", "3", "ตรงเวลา"], ["19:25", "หาดใหญ่", "7", "ตรงเวลา"], ["19:50", "กรุงเทพฯ", "8", "ช้า 15 นาที"]];   // made up, and no airline is named
const TOP = 860;
export const HALL_CELLS = {
  departures: [0, TOP, 900, 96, YELLOW, INK, ["ผู้โดยสารขาออก", 0.04, 0.6, 0.56], ["DEPARTURES", 0.66, 0.28, 0.3]],
  arrivals: [910, TOP, 900, 96, YELLOW, INK, ["ผู้โดยสารขาเข้า", 0.04, 0.6, 0.54], ["ARRIVALS", 0.66, 0.28, 0.24]],
  checkin: [0, TOP + 106, 900, 96, YELLOW, INK, ["เช็กอิน 1-12", 0.04, 0.6, 0.42], ["CHECK-IN", 0.66, 0.28, 0.24]],
  boarding: [910, TOP + 106, 900, 96, YELLOW, INK, ["ทางออกขึ้นเครื่อง 3-8", 0.04, 0.6, 0.66], ["GATES", 0.66, 0.28, 0.16]],
  help: [0, TOP + 212, 520, 96, "#1f5f8b", "#ffffff", ["ประชาสัมพันธ์", 0.04, 0.6, 0.72], ["INFORMATION", 0.66, 0.28, 0.5]],
  taxi: [530, TOP + 212, 520, 96, YELLOW, INK, ["รถแดง · ตุ๊กตุ๊ก", 0.04, 0.6, 0.76], ["RED TRUCKS", 0.66, 0.28, 0.42]],
  airside: [1060, TOP + 212, 520, 132, "#b8252b", "#ffffff", ["เขตการบิน", 0.02, 0.5, 0.56], ["แหมวผ่านได้จ้ะ", 0.5, 0.48, 0.66]],
  welcome: [0, TOP + 350, 1500, 170, null, "#a3262b", ["ยินดีต้อนรับสู่เชียงใหม่", 0.02, 0.7, 0.94], ["WELCOME TO CHIANG MAI", 0.75, 0.23, 0.5]],
  flights: [0, TOP + 530, 1100, 470, "#12161c", "#e8edf2", ["เที่ยวบินขาออก", 0.01, 0.16, 0.26, 0.03, AMBER], ["DEPARTURES", 0.045, 0.085, 0.19, 0.32, "#8d99a6"], ["ประตู", 0.17, 0.1, 0.07, 0.56, "#8d99a6"],
    ...FLIGHTS.flatMap(([time, to, gate, how], i) => { const y = 0.28 + i * 0.116; return [[time, y + 0.012, 0.09, 0.1, 0.03, AMBER], [to, y, 0.118, 0.03 * letters(to), 0.18], [gate, y + 0.012, 0.09, 0.024, 0.585], [how, y, 0.118, 0.0235 * letters(how), 0.67, i === 5 ? "#ff8a70" : i < 3 ? "#7fd38a" : "#c9d2da"]]; })],
  ...Object.fromEntries(Array.from({ length: 12 }, (_, i) => ["desk" + (i + 1), [1110 + (i % 6) * 130, TOP + 530 + Math.floor(i / 6) * 90, 120, 80, "#1f4f7d", "#ffffff", [String(i + 1), 0.08, 0.84, i > 8 ? 0.46 : 0.26]]])),
};
const SEATS = [[19.5, 2042, 2049], [19.5, 2053, 2060], [19.5, 2066, 2073], [5, 2084, 2091], [5, 2100, 2107]].map(([x, a, b]) => [HALL.x0 + x, a, b]);
const COLUMNS = []; for (let z = HALL.z0 + 4; z < HALL.z1; z += 16.14) for (const x of [9.4, 18.4]) COLUMNS.push([HALL.x0 + x, z]);

// k: the heap of airport-houses.js.
export function hall(k) {
  const { x0, x1, z0, z1, high, wide, doors } = HALL, WHITE = 0xf1ede2, FLOOR = 0xaaa398, lamp = (draw) => k.as(k.LAMP, draw), pane = (luck, draw) => k.as(luck, draw), mid = (z0 + z1) / 2;
  const sheet = (a, b, c, d, y, hex) => k.face(hex, [a, y, c], [b, y, c], [b, y, d], [a, y, d]);
  // Floor and ceiling in fields of 8 m, a dark joint between them, three rows of light.
  for (let z = z0; z < z1 - 0.1; z += 8.07) {
    const e = Math.min(z1, z + 8.07);
    for (let i = 0; i < 4; i++) sheet(x0 + (i * (x1 - x0)) / 4, x0 + ((i + 1) * (x1 - x0)) / 4, z, e, 0.015, k.vary(FLOOR, z + i * 5, 0.05));
    sheet(x0, x1, z, z + 0.22, 0.03, 0x6f695f); sheet(x0, x1, z, e, high, 0xe8e4da);
    lamp(() => { for (const x of [5, 13.5, 22]) sheet(x0 + x - 2.6, x0 + x + 2.6, z + 3.8, z + 4.3, high - 0.03, 0xfff1d6); });
  }
  for (const z of [z0, z1]) k.wall([x0, z], [x1, z], 0, high, WHITE);
  k.wall([x0, z0], [x0, z1], 0, high, 0xd9d2c4);
  for (let z = z0 + 0.4; z < 2048; z += 0.62) k.box(x0, x0 + 0.09, 0, high, z, z + 0.34, k.vary(WOOD, z, 0.12));   // wooden slats behind the desks
  // The front: glass between the doors, their leaves pushed aside, a sign over each.
  let from = z0;
  for (const [i, d] of [...doors, z1 + wide / 2].entries()) {
    const to = d - wide / 2, n = Math.max(1, Math.round((to - from) / 2.4));
    k.wall([x1, from], [x1, to], 0, 0.25, TRIM); k.windows([x1, from], [x1, to], 0.25, 3.2, n, { cols: 1, rows: 1, post: 0.14, glass: 0x5b727c, frame: 0xd8d5cc }); k.wall([x1, from], [x1, to], 3.2, high + 0.05, 0xe3dac6);
    if (i < doors.length) {
      k.wall([x1, to], [x1, to + wide], 3.2, high + 0.05, 0xe3dac6);
      for (const s of [-1, 1]) { const a = d + s * (wide / 2 - 0.9), b = d + s * (wide / 2 + 0.7); pane(40, () => k.wall([x1 - 0.12, Math.min(a, b)], [x1 - 0.12, Math.max(a, b)], 0.05, 3.1, 0x7d949c)); k.box(x1 - 0.16, x1 - 0.08, 0.05, 3.1, a - 0.04, a + 0.04, 0xb9bdbd); }
      k.sign(i < 2 ? "departures" : "arrivals", [x1 + 0.06, d + 2.1], [x1 + 0.06, d - 2.1], 3.45, 3.9); k.sign(i < 2 ? "checkin" : "taxi", [x1 - 0.06, d - (i < 2 ? 2.1 : 1.2)], [x1 - 0.06, d + (i < 2 ? 2.1 : 1.2)], 3.45, 3.9);
    }
    from = to + wide;
  }
  for (const [x, z] of COLUMNS) { k.tube(x, z, 0.36, 0, 0.36, high, 14, 0xe9e6dd); k.tube(x, z, 0.4, 0, 0.4, 0.35, 14, 0x8a8f92); }
  // Check-in: twelve desks with a scale beside each, the belt behind them, their numbers above. In front of them ribbons to queue between.
  k.box(x0 + 1.5, x0 + 2.4, 0, 0.42, z0 + 1.5, 2045.8, 0x3a3f43, 0x24282b); k.box(x0 + 3.7, x0 + 3.95, 2.75, 3.75, z0 + 1.5, 2045.8, 0xefeae0);
  for (let i = 0; i < 12; i++) {
    const z = z0 + 3.4 + i * 3.4;
    k.box(x0 + 3.5, x0 + 4.4, 0, 1.08, z - 0.75, z + 0.75, 0xf3f0e8, 0xcfd3d4); k.box(x0 + 4.4, x0 + 4.44, 0.15, 0.85, z - 0.6, z + 0.6, k.vary(0x2d6a94, i, 0.06)); k.box(x0 + 3.4, x0 + 4.6, 0, 0.3, z + 0.9, z + 1.6, 0x8d9396, 0x33383b); k.box(x0 + 3.7, x0 + 3.76, 1.12, 1.5, z - 0.3, z + 0.2, 0x202428);
    k.sign("desk" + (i + 1), [x0 + 3.97, z + 0.45], [x0 + 3.97, z - 0.45], 2.95, 3.55);
  }
  for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { const x = x0 + 6.6 + j * 1.7, z = z0 + 5 + i * 4.2; k.tube(x, z, 0.16, 0, 0.16, 0.03, 8, 0x3a3f43, 0x3a3f43); k.tube(x, z, 0.03, 0, 0.03, 0.95, 5, 0xb9bdbd); if (i < 8) k.wall([x, z], [x, z + 4.2], 0.82, 0.88, 0x9a3036); }
  // The board with the flights hangs in the middle and is read from both sides.
  { const x = x0 + 13.9; k.box(x - 0.14, x + 0.14, 1.95, 4.12, mid - 2.55, mid + 2.55, 0x23282d); k.sign("flights", [x + 0.16, mid + 2.42], [x + 0.16, mid - 2.42], 2.02, 4.06); k.sign("flights", [x - 0.16, mid - 2.42], [x - 0.16, mid + 2.42], 2.02, 4.06); }
  // The way to the gates, only the glass of it, and a desk that answers questions.
  k.box(x0, x0 + 0.3, 2.9, 3.9, 2050, 2060, 0xefeae0); k.sign("boarding", [x0 + 0.32, 2059.4], [x0 + 0.32, 2050.6], 2.95, 3.85); pane(40, () => k.wall([x0 + 0.05, 2051], [x0 + 0.05, 2059], 0.05, 2.75, 0x6d848c));
  k.box(x0 + 11.6, x0 + 13.4, 0, 1.05, 2074.2, 2078.6, 0x2d6a94, 0xe9e6dd); k.box(x0 + 12.4, x0 + 12.6, 1.05, 3.3, 2074.4, 2078.4, 0xefeae0);
  k.sign("help", [x0 + 12.62, 2078], [x0 + 12.62, 2074.8], 2.5, 3.1); k.sign("help", [x0 + 12.38, 2074.8], [x0 + 12.38, 2078], 2.5, 3.1);
  for (const [x, a, b] of SEATS) { k.box(x - 0.05, x + 0.05, 0.1, 0.36, a, b, 0x6a7073); for (let z = a; z < b - 0.3; z += 0.62) for (const s of [-1, 1]) { k.box(x + s * 0.32 - 0.24, x + s * 0.32 + 0.24, 0.36, 0.42, z, z + 0.54, 0x3f5d6e, 0x4a6c7f); k.box(x + s * 0.08 - 0.03, x + s * 0.08 + 0.03, 0.42, 0.86, z, z + 0.54, 0x4a6c7f); } }
  // Whoever arrives walks towards this wall: the name of the town under the lanterns.
  k.box(x0, x0 + 0.35, 0.5, 3.95, 2092, 2112.4, 0xf4ead6, 0xe5d8bd); k.sign("welcome", [x0 + 0.38, 2110.8], [x0 + 0.38, 2093.6], 1.7, 3.55);
  const paper = (x, z, y, r, hex) => { lamp(() => { k.tube(x, z, r * 0.72, y, r, y + r * 1.1, 9, hex); k.tube(x, z, r, y + r * 1.1, r * 0.62, y + r * 2, 9, hex, hex); }); k.beam([x, y + r * 2, z], [x, high, z], 0.012, 0.012, 0x4a3a35); };
  for (let i = 0; i < 26; i++) paper(x0 + 1.6 + 1.5 * Math.sin(i * 2.4) ** 2 + (i % 3) * 0.7, 2086 + (i / 25) * 34, 2.5 + 0.75 * Math.abs(Math.sin(i * 1.7)), 0.16 + 0.05 * (i % 3), [0xff9d3c, 0xff7a4a, 0xffc45e, 0xff6f7d][i % 4]);
  for (let z = z0 + 3, i = 0; z < z1; z += 5.4, i++) paper(x1 - 2.2, z, 3.1, 0.2, i % 2 ? 0xffa03c : 0xffcc66);
  // Plants in white pots, and some luggage that waits.
  for (const [x, z] of [[x0 + 1.2, 2049], [x0 + 1.2, 2061.2], [x1 - 1, 2020.4], [x1 - 1, 2041], [x1 - 1, 2085], [x1 - 1, 2104], [x1 - 1, 2119.5], [x0 + 1, 2090.6], [x0 + 1, 2114]]) {
    k.tube(x, z, 0.3, 0, 0.36, 0.55, 10, 0xeeeae0, 0x4a3a2c);
    for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.34 + 0.16 * (i % 3), y = 1.05 + 0.13 * (i % 4), at = (turn, far, h) => [x + Math.cos(a + turn) * r * far, h, z + Math.sin(a + turn) * r * far]; k.face(k.vary(0x3f6b3c, i + z, 0.2), [x, 0.5, z], at(0.35, 0.6, y * 0.8), at(0, 1, y + 0.45), at(-0.35, 0.6, y * 0.8)); }
  }
  for (const [x, z, a, h, hex] of [[8.2, 2010.6, 0.3, 0.62, 0xa3342f], [8.3, 2011.4, 0.1, 0.5, 0x2f4f6b], [12, 2022.2, 1.2, 0.66, 0x3c6a55], [18, 2044.5, 0.2, 0.55, 0xc08a35], [6.4, 2088, 0.7, 0.62, 0x4a4f7a], [16.5, 2098, 0.4, 0.5, 0x7a3b52]]) k.turn(x0 + x, z, a, () => {
    k.box(-0.21, 0.21, 0.06, h, -0.14, 0.14, hex, k.vary(hex, 3, 0.1)); for (const s of [-0.12, 0.12]) k.beam([s, h, -0.1], [s, h + 0.34, -0.1], 0.02, 0.02, 0x2a2d30); k.beam([-0.12, h + 0.34, -0.1], [0.12, h + 0.34, -0.1], 0.03, 0.03, 0x2a2d30);
  });
}

// What nobody walks or drives through, as [outline, height]. The hall stays open: its walls are thin boxes between the doors.
export function terminalWalls() {
  const { x0, x1, z0, z1, wide, doors } = HALL, box = (a, b, c, d, h) => [[[a, c], [b, c], [b, d], [a, d]], h], list = [];
  // The building in three pieces around the hall.
  list.push([[[-1906.2, 1961.6], [-1874.6, 1961.6], [-1864.1, 1967.4], [-1849, 1975.9], [EAST - 0.3, 1980.6], [x1, 1981], [x1, z0 + 0.1], [WEST, z0 + 0.1]], 11.5]);
  list.push(box(WEST, x0 + 0.1, z0, z1, 11.5), [[[WEST, z1 - 0.1], [x1, z1 - 0.1], [x1, 2308], [-1908, 2308], [-1908, 2207], [WEST, 2207]], 11.5]);
  let from = z0; for (const d of [...doors, z1 + wide / 2]) { list.push(box(x1 - 0.2, x1 + 0.15, from, d - wide / 2, 5)); from = d + wide / 2; }
  list.push(box(x0, x0 + 4.5, z0, 2046, 3), box(x0 + 11.6, x0 + 13.4, 2074.2, 2078.6, 1.1));
  for (const [x, z] of COLUMNS) list.push(box(x - 0.34, x + 0.34, z - 0.34, z + 0.34, 4.2));
  for (const [x, a, b] of SEATS) list.push(box(x - 0.5, x + 0.5, a, b, 0.6));
  for (let z = 2003.25; z < 2190; z += 8.07) list.push(box(EAST - 0.95, EAST - 0.05, z - 0.45, z + 0.45, 4.3));   // the pillars before the doors
  for (const first of [2006.7, 2087.35]) for (let i = 0; i < 5; i++) { const z = first - 4.025 + i * 8.05; list.push(box(-1831.3, -1830.5, z - 0.4, z + 0.4, 5)); }
  for (const [a, b] of HEDGE) list.push(box(-1830.7, -1829.7, a, b, 1));
  list.push(box(-1864.2, -1855.9, 2308, 2381, 4), box(-1906, -1887, 2308, 2319.4, 8.2), box(-1823, -1806, 2172, 2181, 3.2), box(-1829.4, -1826.2, 2135.1, 2140.3, 3));
  for (const [x, z] of [[-1930, 1950.6], [-1929.2, 2018.7], [-1929, 2099.7], [-1928.6, 2169.1], [-1929, 2243.7], [-1929, 2315.4]]) list.push(box(x - 0.8, x + 0.8, z - 0.8, z + 0.8, 8));   // what the jet bridges stand on
  return list;
}
// The clipped hedge between the road and the car park; it is open where people cross, and before the doors of the hall.
export const HEDGE = [[1993, 2002], [2036, 2057], [2062, 2082], [2117, 2132], [2188, 2246], [2264, 2290]];

// Roofs over places one can walk under. Only who flies has to know them: [outline, height].
const square = (x, z, r, h) => [[[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]], h], long = (a, b, c, d, h) => [[[a, c], [b, c], [b, d], [a, d]], h];
export const terminalRoofs = () => [long(-1908, EAST, 1978, 2189, 10.4), long(-1911, -1842, 2189, 2309, 17), long(-1898, -1873, 2224, 2300, 23), long(EAST, -1828.6, 2002.6, 2035, 9.6), long(EAST, -1828.6, 2083.3, 2115.6, 9.6),
  ...[2019.4, 2100.1].flatMap((z) => [[30, 12.4], [21, 15.2], [11, 19.2], [4, 23.9]].map(([r, h]) => square(-1873.1, z, r, h)))];
