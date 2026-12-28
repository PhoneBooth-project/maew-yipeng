// Lantern night. Degrees count through A B C♯ E F♯, with A3 at zero.
// All excitation, resonances, room reflections and field sounds originate here.
import {createRideSounds} from './ride-audio.js'

const RATE = 16000;
const TAU = 2 * Math.PI;
const scale = [0, 2, 4, 7, 9];
const semitones = d => 12 * Math.floor(d / 5) + scale[((d % 5) + 5) % 5];
const hz = d => 220 * 2 ** (semitones(d) / 12);
const clamp = v => Math.max(0, Math.min(1, Number(v) || 0));

function randomStream(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

// Two-point interpolation gives each string its fractional round trip. The
// bridge low-pass costs another half sample, included in the tuning below.
function sueng(out, noise) {
  for (const [start, cents, weight, pick] of [[0, -2, 1, .19], [.0366, 2, .78, .27]]) {
    const period = RATE / (220 * 2 ** (cents / 1200)) - .5;
    const n = Math.floor(period), fraction = period - n;
    const line = new Float32Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const x = i / (n + 1);
      line[i] = 2 * Math.min(x / pick, (1 - x) / (1 - pick)) - 1 + .13 * noise();
    }
    let prev = 0, dc = 0;
    for (let i = Math.round(start * RATE), j = 0; i < out.length; i++) {
      const next = j === n ? 0 : j + 1;
      const wave = line[j] * fraction + line[next] * (1 - fraction);
      line[j] = (start ? .991 : .9965) * (wave + prev) * .5;
      prev = wave;
      j = next;
      dc += .003 * (wave - dc);
      // Light contact with a fret at the largest excursions.
      out[i] += weight * (wave - dc + .32 * Math.max(0, wave - .54));
    }
  }
  const bowl = band(268, 186);
  for (let i = 0; i < out.length; i++) out[i] += .053 * bowl(out[i]);
}

// A damped resonator driven by each new noise sample.
function band(center, width, rate = RATE) {
  const r = Math.exp(-Math.PI * width / rate);
  const a = 2 * r * Math.cos(TAU * center / rate);
  const b = r * r, drive = Math.sin(TAU * center / rate) * Math.sqrt(1 - b);
  let y = 0, prev = 0;
  return x => {
    const value = drive * x + a * y - b * prev;
    prev = y;
    return y = value;
  };
}

function windOrBow(out, noise, bow) {
  const body = band(bow ? 1180 : 2050, bow ? 440 : 1100);
  const air = band(bow ? 3080 : 890, 560);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE, x = i / out.length;
    const breath = .88 + .08 * Math.sin(9 * t) + .04 * Math.sin(16 * t);
    const slide = (bow ? -.069 : -.015) * Math.exp(-t / (bow ? .093 : .052));
    const vibrato = (bow ? .003 : .0014) * Math.sin(31 * t + .58 * Math.sin(5 * t)) * Math.min(1, t * 2);
    phase += TAU * (bow ? 330 : 440) / RATE * (1 + slide + vibrato);
    const s = Math.sin(phase), c = Math.cos(phase);
    const tone = bow
      ? s + .38 * Math.sin(2 * phase + .4) + .23 * Math.sin(3 * phase) +
        .14 * Math.sin(4 * phase + .8) + .09 * Math.sin(6 * phase)
      : s + .13 * s * c + .075 * Math.sin(3 * phase + .5);
    const rasp = .023 * body(noise()) + .017 * air(noise());
    const amp = Math.sin(Math.PI * x ** (bow ? .77 : .62)) ** 1.35;
    out[i] = amp * breath * (tone + rasp * (1 + .2 * Math.sin(22 * t)));
  }
}

// Each mode is a free, exponentially damped rotation. The close pairs on
// a single gong ring at different rates even after the mallet has gone.
function modes(out, fundamental, partials) {
  for (const [ratio, level, decay] of partials) {
    const angle = TAU * fundamental * ratio / RATE;
    const r = Math.exp(-1 / (RATE * decay));
    const a = 2 * r * Math.cos(angle), b = r * r;
    let prev = 0, y = level * Math.sin(angle);
    for (let i = 0; i < out.length; i++) {
      out[i] += y;
      const next = a * y - b * prev;
      prev = y;
      y = next;
    }
  }
}

function skin(out, noise) {
  const tap = band(620, 380);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    phase += TAU * 110 / RATE * (1 + .32 * Math.exp(-58 * t));
    out[i] = Math.sin(phase) * Math.exp(-10 * t) + .46 * tap(noise()) * Math.exp(-43 * t);
  }
  modes(out, 110, [[1.54, .23, .068], [2.21, .14, .04]]);
}

function texture(out, noise, name, rate) {
  const market = name === "market", water = name === "wave";
  const [low, high] = {
    river: [290, 1340], wave: [148, 2640], market: [460, 1030], wind: [348, 1460],
    stone: [780, 1830], wood: [335, 960], sand: [650, 2350], road: [138, 360],
  }[name];
  const a = band(low, low * (market ? .29 : .95), rate), b = band(high, high * .66, rate);
  const formant = band(water ? 865 : 2150, water ? 712 : 340, rate);
  let rumble = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, x = i / out.length, white = noise();
    rumble += .027 * (white - rumble);
    const l = a(white), h = b(white);
    if (water) {
      // The run-up takes almost three seconds. Cross from fine spray
      // through a lower hiss to the bass of the water drawing back.
      const rising = Math.min(1, x / .30);
      const ebb = Math.max(0, (x - .30) / .70);
      const foam = rising ** 3 * (1 - ebb);
      const shingle = (1 - ebb) ** 2 * h + 3.3 * ebb * (1 - ebb) * formant(white) + ebb * l;
      out[i] = (3 * rumble + .48 * l) * Math.sin(Math.PI * x ** .68) +
        .84 * shingle * foam * (.91 + .09 * Math.sin(8 * t));
    } else if (name === "wind") {
      const gust = .5 + .5 * Math.sin(t * 1.68 + .8 * Math.sin(t * 2.37));
      out[i] = (2 * rumble + .7 * l) * (.45 + gust) + .32 * h * gust;
    } else if (market) {
      out[i] = l * (.68 + .21 * Math.sin(11 * t)) + h * (.28 + .13 * Math.sin(17 * t)) +
        .16 * formant(white) * (1 + .55 * Math.sin(24 * t));
    } else if (name === "river") {
      out[i] = 2 * rumble + l + h * (.3 + .12 * Math.sin(7 * t));
    } else {
      const grit = name === "sand" ? .72 : .24;
      out[i] = (l + grit * h) * (Math.exp(-6 * x) + .24 * Math.exp(-24 * Math.abs(x - .33)));
    }
  }
}

// Air past the ears during a dash: noise through a band that rises and falls.
function whoosh(out, noise) {
  let a = 0, b = 0;
  for (let i = 0; i < out.length; i++) {
    const x = i / out.length, sweep = Math.sin(Math.PI * x ** .7);
    const f = 2 * Math.sin(Math.PI * (420 + 1650 * sweep) / RATE);
    // A state-variable filter: its centre may move with every sample.
    const high = noise() - a - .55 * b;
    b += f * high;
    a += f * b;
    out[i] = b * sweep ** 1.6;
  }
}

// A flock of pigeons claps up: many wings, each with its own beat, that get quieter as the birds climb.
function flutter(out, noise) {
  const birds = Array.from({ length: 10 }, (_, i) => ({ start: .012 + .05 * i + .035 * Math.abs(noise()), rate: 8.3 + 1.2 * noise(), level: .55 + .45 * Math.abs(noise()) }));
  const air = band(1750, 1300), body = band(520, 420);
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    let push = 0;
    for (const { start, rate, level } of birds) {
      const s = t - start;
      if (s < 0 || s > 1.3) continue;
      const beat = (s * rate * (1 - .1 * s)) % 1;
      push += level * Math.min(1, beat * 9) * Math.exp(-5 * beat) * Math.min(1, 14 * s) * (1 - s / 1.3) ** 1.2;
    }
    const n = noise();
    // Soft at the top: the claps of ten birds together must not crackle.
    out[i] = Math.tanh(1.2 * push * (air(n) + .8 * body(n)));
  }
}

// A small cat: a voice that rises and falls while the mouth opens from "m" through "ia" to "u". The mouth is three
// resonances that move, the voice a row of harmonics.
const MOUTH = [[0, 300, 1100, 2300, .16], [.10, 420, 2550, 3300, .55], [.34, 960, 1950, 3150, 1], [.66, 780, 1250, 2900, .8], [1, 400, 860, 2500, .3]];
function meow(out, noise) {
  const breath = band(2900, 1500);
  let phase = 0, slow = 0;
  const level = new Float32Array(14);
  for (let i = 0; i < out.length; i++) {
    const x = i / out.length, t = i / RATE;
    slow += .002 * (noise() - slow);
    const pitch = (610 + 330 * Math.sin(Math.PI * Math.min(1, x * 1.18)) ** 1.5 - 120 * x) * (1 + .012 * Math.sin(38 * t) + .5 * slow);
    phase += TAU * pitch / RATE;
    const n = Math.max(1, MOUTH.findIndex(m => m[0] >= x)), [from, ...p] = MOUTH[n - 1], [to, ...q] = MOUTH[n];
    const k = (x - from) / (to - from), [f1, f2, f3, open] = p.map((v, j) => v + (q[j] - v) * k);
    let sum = 0;
    for (let h = 1; h <= level.length && h * pitch < 7400; h++) {
      if (!(i & 31)) {
        const f = h * pitch, near = (c, w) => 1 / (1 + ((f - c) / w) ** 2);
        level[h - 1] = (near(f1, 190) + .62 * near(f2, 260) + .3 * near(f3, 380) + .03) / h ** .55;
      }
      sum += level[h - 1] * Math.sin(h * phase + h * h * .4);
    }
    out[i] = open * (sum + .05 * breath(noise())) * Math.min(1, x * 14) * (1 - x) ** .35;
  }
}

function cricket(out) {
  for (let i = 0; i < out.length; i++) {
    const t = i / RATE, pulse = (t * 18) % 1;
    out[i] = Math.sin(TAU * (3980 * t + 4 * pulse * pulse)) * Math.sin(Math.PI * pulse) ** 4;
  }
}

function motor(out, noise, name, rate) {
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    phase += TAU * 55 / rate * (1 + .002 * Math.sin(8.7 * t));
    out[i] = (.8 + .12 * Math.sin(15 * t) + .08 * Math.sin(26 * t)) *
      (Math.sin(phase) + .65 * Math.sin(phase * 2) + .19 * Math.sin(phase * 4));
  }
}

// Two reeds a third apart behind a small trumpet.
function horn(out, noise, name, rate) {
  let a = 0, b = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, bend = 1 - .05 * Math.exp(-t * 26);
    a += TAU * 392 * bend / rate; b += TAU * 494 * bend / rate;
    let y = 0;
    for (let k = 1; k < 8; k++) y += (Math.sin(a * k) + .8 * Math.sin(b * k)) * [0, 1, .72, .6, .34, .2, .12, .06][k];
    out[i] = Math.tanh(.55 * y) * Math.min(1, t * 90) * (t > .3 ? Math.exp(-(t - .3) * 26) : 1);
  }
}
// Rubber that slips on a road: a cry that wavers, on a bed of hiss. It repeats without a seam.
function squeal(out, noise, name, rate) {
  const hiss = band(1250, 620, rate), long = out.length;
  let phase = 0;
  for (let i = 0; i < long; i++) {
    const t = i / rate, turn = TAU * i / long;
    phase += TAU * (905 + 34 * Math.sin(turn * 9) + 21 * Math.sin(turn * 23)) / rate;
    out[i] = .34 * (Math.sin(phase) + .4 * Math.sin(phase * 2.01)) * (.72 + .28 * Math.sin(turn * 31)) + .8 * hiss(noise());
  }
  // The end runs into the beginning.
  const seam = Math.round(rate * .06);
  for (let i = 0; i < seam; i++) { const k = i / seam; out[i] = out[i] * k + out[long - seam + i] * (1 - k); }
}
function bump(out, noise, name, rate) {
  const tin = band(1700, 900, rate), low = band(210, 170, rate);
  let phase = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate, white = noise();
    phase += TAU * (62 + 80 * Math.exp(-t * 34)) / rate;
    out[i] = 1.1 * Math.sin(phase) * Math.exp(-t * 15) + 1.5 * low(white) * Math.exp(-t * 19) + .5 * tin(white) * Math.exp(-t * 24) +
      .2 * Math.sin(TAU * 1130 * t) * Math.exp(-t * 17) + .13 * Math.sin(TAU * 2410 * t) * Math.exp(-t * 25);
  }
}
// The flame under the paper.
function flame(out, noise, name, rate) {
  const low = band(170, 150, rate), high = band(720, 560, rate), long = out.length;
  for (let i = 0; i < long; i++) {
    const turn = TAU * i / long, white = noise();
    out[i] = (1.3 * low(white) + .34 * high(white)) * (.8 + .12 * Math.sin(turn * 13) + .08 * Math.sin(turn * 29));
  }
  const seam = Math.round(rate * .08);
  for (let i = 0; i < seam; i++) { const k = i / seam; out[i] = out[i] * k + out[long - seam + i] * (1 - k); }
}

// Water along a wooden hull: it laps, one wave after the other.
function lap(out, noise, name, rate) {
  const low = band(420, 300, rate), high = band(1650, 1100, rate), long = out.length;
  for (let i = 0; i < long; i++) {
    const turn = TAU * i / long, white = noise(), wave = .5 + .5 * Math.sin(turn * 3 + 1.2 * Math.sin(turn));
    out[i] = (low(white) * (.35 + .65 * wave) + .5 * high(white) * wave * wave) * (.85 + .15 * Math.sin(turn * 11));
  }
  const seam = Math.round(rate * .1);
  for (let i = 0; i < seam; i++) { const k = i / seam; out[i] = out[i] * k + out[long - seam + i] * (1 - k); }
}

// name, seconds, natural scale degree (null for unpitched), edge fade, model
const models = [
  ["lute", 4.12, 0, .005, sueng],
  ["salo", 2.85, 3, .035, (out, noise) => windOrBow(out, noise, true)],
  ["flute", 2.62, 5, .045, (out, noise) => windOrBow(out, noise, false)],
  ["gong", 5.98, -5, .022, out => modes(out, 110, [
    [1, .85, 1.81], [1.0037, .49, 1.62], [2.007, .31, 1.38], [2.017, .21, .91],
    [2.71, .19, .52], [4.08, .13, .31], [5.37, .07, .18], [8.18, .035, .09],
  ])],
  ["bell", 3.1, 5, .008, out => modes(out, 440, [
    [1, .82, .73], [1.003, .38, .67], [2.01, .31, .42], [2.73, .16, .24], [4.19, .12, .15],
  ])],
  ["ching", .94, 15, .004, out => modes(out, 1760, [
    [1, .6, .14], [1.013, .27, .12], [1.41, .41, .09], [1.89, .43, .16],
    [2.6, .28, .053], [3.18, .21, .086], [3.26, .19, .09],
  ])],
  ["drum", .57, -5, .004, skin],
  ["cricket", .22, null, .01, cricket],
  ["whoosh", .46, null, .02, whoosh],
  ["meow", .66, null, .018, meow],
  ["flutter", 1.82, null, .008, flutter],
  ["engine", 4.6, -10, 1.05, motor],
  ["horn", .52, null, .004, horn],
  ["bump", .5, null, .002, bump],
  ...[["river", 4.78], ["wave", 9.8], ["wind", 6.9], ["market", 5.28], ["road", .24], ["stone", .11],
    ["wood", .13], ["sand", .17]].map(([name, t]) => [name, t, null, t > 1 ? t * .27 : .006, texture]),
];

function makeVoice(context, [name, seconds, degree, edge, model]) {
  const random = randomStream(18031 + name.charCodeAt(0) * 17 + name.length);
  const rate = model === motor || model === texture ? 8000 : RATE;
  const buffer = context.createBuffer(1, Math.round(seconds * rate), rate);
  const out = buffer.getChannelData(0);
  model(out, () => 2 * random() - 1, name, rate);
  let peak = 0;
  const fadeIn = edge * rate, fadeOut = Math.max(fadeIn, out.length * .13);
  for (let i = 0; i < out.length; i++) {
    // Early wall reflections soften the attack without a live convolution.
    if (degree !== null && i >= 837) out[i] += .093 * out[i - 559] + .054 * out[i - 837];
    out[i] *= Math.min(1, i / fadeIn, (out.length - i - 1) / fadeOut);
    peak = Math.max(peak, Math.abs(out[i]));
  }
  for (let i = 0; i < out.length; i++) out[i] /= peak;
  return { buffer, degree };
}

// What sounds for as long as it lasts: played in a circle, louder and softer.
const circles = [["squeal", 1.1, squeal], ["flame", 1.6, flame], ["lap", 3.4, lap]];
function circle(context, [name, seconds, model]) {
  const random = randomStream(5099 + name.charCodeAt(0) * 31), buffer = context.createBuffer(1, Math.round(seconds * RATE), RATE);
  const out = buffer.getChannelData(0);
  model(out, () => 2 * random() - 1, name, RATE);
  const peak = out.reduce((m, v) => Math.max(m, Math.abs(v)), 1e-6);
  for (let i = 0; i < out.length; i++) out[i] /= peak;
  return buffer;
}

// The roar of a jet: broad noise, more of it below, that boils slowly and never repeats within earshot.
function roar(out, noise, name, rate) {
  const low = band(95, 120, rate), middle = band(430, 520, rate), high = band(2300, 2600, rate), long = out.length;
  for (let i = 0; i < long; i++) {
    const turn = TAU * i / long, white = noise();
    out[i] = (1.9 * low(white) + .8 * middle(white) + .16 * high(white)) * (.86 + .08 * Math.sin(turn * 5) + .06 * Math.sin(turn * 17 + 1));
  }
  const seam = Math.round(rate * .25);
  for (let i = 0; i < seam; i++) { const k = i / seam; out[i] = out[i] * k + out[long - seam + i] * (1 - k); }
}
const ROAR = ["roar", 5.2, roar];
// How loud an aircraft is from `far` metres, how much of its high sounds arrives, and how its pitch shifts when it comes closer by `closing` metres a second.
export function heard({ thrust, far, closing = 0, kind = "jet" }) {
  const power = Math.pow(Math.max(0, thrust), 1.25), size = kind === "jet" ? .5 : .24;
  return { loud: size * power * Math.pow(100 / (100 + far), 1.12), cut: 240 + 5200 * Math.exp(-far / 850) * (.35 + .65 * thrust), pitch: Math.min(1.35, Math.max(.75, 343 / (343 - Math.min(250, closing)))) };
}

// How an engine turns: how often its cylinders fire in a second, standing, and from gear to gear.
export const ENGINES = {
  car: { idle: 27, high: 108, gears: [7, 12.5, 18.5, 26], cut: 460, rough: .12 },
  songthaew: { idle: 23, high: 86, gears: [6, 10.5, 15.5, 21], cut: 380, rough: .3 },
  truck: { idle: 18, high: 62, gears: [4, 7.5, 11.5, 18], cut: 300, rough: .36 },
  bus: { idle: 18, high: 60, gears: [4, 7.5, 11.5, 17], cut: 290, rough: .34 },
  scooter: { idle: 24, high: 116, gears: [6, 11.5, 20], cut: 880, rough: .42 },
  tuktuk: { idle: 21, high: 92, gears: [5.5, 10.5, 18], cut: 640, rough: .62 },
  // Four cylinders and a propeller on one shaft: no gears, only the hand on the throttle.
  plane: { idle: 26, high: 88, gears: [70], cut: 520, rough: .2 },
};
export function revs(kind, speed, gas) {
  const { idle, high, gears } = ENGINES[kind], v = Math.abs(speed);
  const g = Math.max(0, gears.findIndex(top => v <= top)), low = g ? gears[g - 1] : 0, top = gears[v > gears.at(-1) ? gears.length - 1 : g];
  const part = Math.min(1, (v - low) / (top - low)), from = g ? idle + (high - idle) * .42 : idle;
  return (from + (high - from) * part) * (1 + .08 * Math.max(0, gas));
}

async function makeBank(context) {
  const bank = {};
  let since = performance.now();
  for (const model of models) {
    bank[model[0]] = makeVoice(context, model);
    if (performance.now() - since > 4) {
      if (globalThis.scheduler?.yield) await scheduler.yield();
      else await new Promise(resolve => setTimeout(resolve, 0));
      since = performance.now();
    }
  }
  return bank;
}

class Ensemble {
  constructor(context, bank) {
    this.context = context;
    this.bank = bank;
    const master = context.createGain(), soft = context.createWaveShaper();
    const tone = context.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = Math.min(5600, context.sampleRate * .4);
    tone.Q.value = -2;
    // Transparent up through normal levels. Saturate only coincident accents.
    soft.curve = Float32Array.from({ length: 2049 }, (_, i) => {
      const x = (i - 1024) / 1024, a = Math.abs(x);
      return a < .5 ? x : Math.sign(x) * (.5 + .34 * Math.tanh((a - .5) / .34));
    });
    master.connect(tone).connect(soft).connect(context.destination);
    this.gain = master.gain;
    this.seats = [-.68, -.29, 0, .29, .68].map(pan => {
      const node = context.createStereoPanner();
      node.pan.value = pan;
      node.connect(master);
      return node;
    });
  }

  // Each field has its own fader. A departing market or shore can
  // continue to ring while the incoming sound opens on another fader.
  setBeds(levels, at) {
    this.beds ??= new Map();
    for (const [name, value] of Object.entries(levels)) {
      let bed = this.beds.get(name);
      if (!bed && value) {
        const node = this.context.createGain();
        node.gain.value = 0;
        node.connect(this.seats[{ river: 1, market: 3, wind: 1 }[name] ?? 2]);
        bed = { node, value: 0 };
        this.beds.set(name, bed);
      }
      if (!bed || bed.value === value) continue;
      const gain = bed.node.gain;
      gain.cancelAndHoldAtTime(at);
      gain.linearRampToValueAtTime(value, at + (value ? 2.55 : 3.15));
      bed.value = value;
    }
  }

  play(name, degree, at, volume, seat = 2, speed = 1) {
    const { buffer, degree: natural } = this.bank[name];
    const voice = this.context.createBufferSource(), gain = this.context.createGain();
    voice.buffer = buffer;
    voice.playbackRate.value = natural === null ? speed : hz(degree) / hz(natural);
    gain.gain.value = volume;
    voice.connect(gain).connect(this.beds?.get(name)?.node ?? this.seats[seat]);
    voice.onended = () => {
      voice.disconnect();
      gain.disconnect();
    };
    voice.start(at);
  }
}

// Granny Sai's eight bars. The second half answers the ascent of the
// first with a higher turn, then returns below the tonic to come home.
// Each pair holds an eighth-note position and a pentatonic scale degree.
const SAI = [
  [[0, 0], [2, 2], [3, 3], [5, 4]],
  [[0, 3], [4, 2], [6, 0]],
  [[0, 1], [2, 2], [3, 3], [6, 5]],
  [[0, 4], [3, 3], [5, 1]],
  [[0, 0], [2, 2], [3, 3], [5, 5]],
  [[0, 4], [3, 3], [4, 2], [6, 0]],
  [[0, -1], [2, 0], [3, 1], [5, 2], [6, 1]],
  [[0, 0]],
];
const ROOTS = [-5, -6, -2, -2, -5, -6, -2, -5];
const TEMPO = { ping: 68, thaphae: 76, street: 88, chediluang: 62, sea: 66, doisuthep: 72 };
const LOOKAHEAD = .18;
const FILM_BEAT = .75;

function coda(finish) {
  // In a short cut, keep the head of the question and the whole cadence.
  // Compress the number of bars rather than racing through every note.
  const timed = Number.isFinite(finish) && finish > 11;
  const span = timed ? finish - 11 : 21;
  const phrases = span < 14 ? [0, 1, 6, 7] : span < 18 ? [0, 1, 4, 5, 6, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
  return { phrases, length: span / phrases.length };
}

function placeOf(state) {
  if (Object.hasOwn(TEMPO, state.place)) return state.place;
  return state.sea > .1 ? "sea" : state.river > .1 ? "ping" : "thaphae";
}

// One bar at a time. The live player only hands the imminent notes to
// Web Audio. Film cues can advance the same clock by an entire scene.
class Score {
  constructor(band, seed, continuous = false) {
    this.continuous = continuous;
    this.band = band;
    this.random = randomStream(seed);
    this.pending = [];
    this.next = 0;
    this.bar = 0;
    this.met = false;
    this.meeting = false;
    this.previous = -1;
  }

  advance(state, now, until) {
    const place = placeOf(state);
    const flight = state.title || state.place === null;
    const section = state.finale ? "finale" : state.riding ? "ride" : flight ? "title" : place;
    const greeting = !this.continuous && !this.met && section === "thaphae" && !state.found;
    if (greeting || section === "finale") this.met = true;
    const changed = section !== this.section && (!this.meeting || section === "finale");
    if (changed || greeting) {
      this.section = section;
      this.meeting = greeting;
      this.bar = 0;
      // Align short film cuts with the next quarter note on one pulse.
      // The camera's release and countdown always use the exact cue time.
      this.next = this.continuous && section !== "finale" ? Math.ceil(now / FILM_BEAT) * FILM_BEAT : now;
      if (section === "finale") this.coda = coda(state.finish);
      // Ring out the previous answer across the cut. Its remaining
      // attacks retreat under the new phrase. Sounding notes keep their tails.
      this.pending = this.pending.filter(event => {
        const [name, , at] = event;
        if (section === "finale" || !["lute", "flute", "bell", "salo"].includes(name)) return false;
        event[3] *= .55 * clamp(1 - (at - now) / 2.8);
        return event[3] > .012;
      });
    }
    const outdoors = section !== "finale";
    this.band.setBeds({
      river: outdoors && !flight ? clamp(state.river ?? (place === "ping" ? .8 : 0)) : 0,
      wave: outdoors && !flight ? clamp(state.sea ?? (place === "sea" ? 1 : 0)) : 0,
      wind: ["doisuthep", "chediluang", "thaphae", "title"].includes(section) ? 1 : 0,
      market: section === "street" ? 1 : 0,
      engine: section === "ride" && !state.wheel ? 1 : 0,
    }, now);
    // Skip missed attacks after a tab suspension. For a film, retain the
    // absolute release and last-gong times even if a frame arrives late.
    if (this.next < now - .04 && section !== "finale") this.next = now;
    while (this.next < until) {
      this.compose(state, place);
      this.bar++;
      if (this.meeting && this.bar === 8) {
        this.meeting = false;
        this.section = section;
        this.bar = 0;
      }
    }
    if (!this.pending.length) return;
    const later = [];
    for (const event of this.pending) {
      if (event[2] >= until) later.push(event);
      else if (event[2] >= now - .04) this.band.play(...event);
    }
    this.pending = later;
  }

  compose(state, place) {
    const { bar, section, random, meeting } = this;
    const final = section === "finale", ride = section === "ride", title = section === "title";
    const start = this.next, night = state.hour === 1;
    const bpm = ride ? 92 : meeting ? 76 : TEMPO[place] + (state.hour === 2 ? 2 : 0);
    // The camera releases at 6 s. Fit the eight-bar reply between that
    // frame and a lone gong at 27 s. Its tail fills the last six seconds.
    const length = final ? (bar < 2 ? 3 : this.coda.length)
      : this.continuous || title ? 4 * FILM_BEAT : 240 / bpm;
    this.next += length;
    const hit = (slot, name, degree, level, seat = 2, speed = 1) => {
      const swung = slot + (slot % 2 === 1 ? .12 : 0);
      this.pending.push([name, degree, start + swung * length / 8, level * (final ? 1 : 1.46), seat, speed]);
    };
    if (title) {
      if (!bar) {
        hit(0, "flute", 0, .139, 3);
        this.pending.push(["gong", -5, start + .7, .31, 2, 1]);
      }
      hit(0, "wind", null, .048 * (.72 + random() * .6), 1, .76 + random() * .34);
      return;
    }
    if (final && bar === this.coda.phrases.length + 2) {
      hit(0, "gong", -5, .44);
      this.next = Infinity;
      return;
    }
    if (final && bar < 2) {
      if (!bar) {
        hit(0, "lute", -5, .24, 1);
        hit(2, "salo", 0, .11, 3);
        hit(5, "bell", 5, .12, 4);
      } else {
        for (let i = 0; i < 3; i++) {
          hit(2 + i * 2, "drum", -5, .13 + i * .052, 1);
          hit(2 + i * 2, "lute", [0, 2, 3][i], .2 + i * .043, 3);
        }
      }
      return;
    }

    // Every layer takes its pitch material from this bar, including the
    // bass, antiphonal answers, vehicle and tuned percussion.
    let phrase = final ? this.coda.phrases[bar - 2] : bar;
    if (!final && !meeting) {
      phrase = (this.previous + 1 + Math.floor(random() * 7)) % SAI.length;
      this.previous = phrase;
    }
    const melody = SAI[phrase], root = ROOTS[phrase], first = melody[0][1];
    const last = melody.at(-1)[1];
    const shimmer = .8 + .2 * clamp(state.found / 30);
    const side = random() < .5 ? 0 : 4;
    const level = () => .87 + .19 * random();
    const ring = (slot, degree, gain) => hit(slot, "bell", degree + 5, gain * level(), side);

    if (final || meeting) {
      const lift = final ? [1, .95, 1, .88, 1.08, 1, .84, .72][phrase] : .71;
      for (const [slot, degree] of melody) {
        hit(slot, "lute", degree, (slot ? .29 : .34) * lift * level(), 2);
      }
      if (phrase % 2 === 0 || final) hit(0, "lute", root, .19 * lift, 1);
      if (final) {
        if (phrase < 6) {
          hit(0, "drum", -5, .155 * lift, 1);
          hit(4, "ching", 15, .037 * lift, 4);
          if (phrase % 2 === 0) hit(5, "drum", -2, .087 * lift, 3);
        }
        if (phrase === 0 || phrase === 4) {
          hit(0, "gong", -5, .24, 2);
          hit(0, "flute", 5, .123, 4);
          hit(0, "ching", 15, .062, 3);
        }
        if ([0, 2, 4, 5].includes(phrase)) hit(0, "salo", first, .145 * lift, 1);
        if (phrase === 1 || phrase === 3) hit(2, "flute", last + 5, .12, 4);
        if (phrase < 6) ring(phrase % 2 ? 6 : 0, phrase % 2 ? last : first, .145 * lift);
        // The camera comes home. After the drum drops away the salo
        // holds the tonic under a last, small turn of the opening line.
        if (phrase === 6) hit(2, "salo", 0, .152, 1);
        if (phrase === 7) {
          for (const [slot, d] of [[2, 2], [3, 3], [5, 2], [6, 0]]) {
            hit(slot, "lute", d, .215 * level(), 3);
          }
        }
      } else if (phrase === 3 || phrase === 7) {
        ring(4, last, .08);
      }
    } else {
      // A pickup, a shortened answer or a mirror of its intervals. A
      // fragment never contains the whole four-bar question or answer.
      const fragment = (name, volume, offset, count) => {
        const n = Math.min(count, melody.length);
        const from = Math.floor(random() * (melody.length - n + 1));
        const pickup = random() < .32 ? 1 : 0;
        const reverse = random() < .29;
        for (let i = 0; i < n; i++) {
          const slot = melody[from + i][0] - melody[from][0] + pickup;
          const d = melody[from + (reverse ? n - i - 1 : i)][1] + offset;
          hit(slot, name, d, volume * level() * (i ? .82 : 1), i % 2 ? 3 : 1);
        }
      };
      if (ride) {
        hit(0, "engine", -10, .103);
        for (const slot of [0, 3, 4, 7]) hit(slot, "road", null, .054 * level(), slot > 3 ? 1 : 3, level());
        fragment("lute", .25, 0, 2 + Math.floor(random() * 2));
        if (bar % 2) ring(6, last, .09);
      } else if (place === "ping") {
        if (!bar || random() < .64) fragment("lute", .29, -3, random() < .56 ? 2 : 1);
        if (random() < .24) hit(6, "lute", root, .155, 3);
      } else if (place === "thaphae") {
        if (random() < .86) fragment("lute", .28, 0, 2 + Math.floor(random() * 2));
        if (bar % 2 === 0) hit(0, "lute", root, .16, 1);
        if (random() < .57) ring(6, last, .156);
      } else if (place === "street") {
        hit(0, "drum", -5, .22 * level(), 1);
        hit(4, "drum", -2, .14 * level(), 3);
        if (random() < .73) hit(random() < .5 ? 3 : 7, "drum", -5, .094, 1);
        hit(random() < .5 ? 2 : 6, "ching", 15, .045 * level(), 4);
        if (random() < .87) fragment("lute", .29, random() < .33 ? 2 : 0, 3);
        if (random() < .31) ring(4, last, .15);
        hit(0, "market", null, .061, side, .83 + random() * .31);
      } else if (place === "chediluang") {
        if (bar === 0 || (bar % 3 === 0 && random() < .74)) hit(0, "gong", -5, .26 * level());
        else if (bar % 2 || random() < .38) ring(2 + Math.floor(5 * random()), last, .047 + .045 * random());
      } else if (place === "sea") {
        const swell = clamp(state.swell ?? (.65 + .35 * random()));
        if (bar % 2 === 0) {
          hit(0, "flute", root + 5, .09 + .043 * swell, 0);
          hit(2, "flute", first + 5, .112 + .064 * swell, 4);
          hit(5, "lute", root, .15 * level(), 1);
        } else if (random() < .8) {
          hit(2, "flute", last + 5, .137 * level(), 1);
          if (random() < .5) ring(6, last, .082);
        }
      } else {
        if (bar % 3 === 0) hit(0, "salo", first, .175 * level(), 1);
        else if (random() < .62) fragment("lute", .21, 0, 2);
        if (random() < .74) ring(4, last + 2, .17 * shimmer);
      }
    }
    if (final) return;
    const river = clamp(state.river ?? (place === "ping" ? .8 : 0));
    const sea = clamp(state.sea ?? (place === "sea" ? 1 : 0));
    if (["doisuthep", "chediluang", "thaphae", "title"].includes(section)) {
      hit(0, "wind", null, .021 + random() * .027, side, .67 + random() * .68);
    }
    if (river) hit(0, "river", null, .083 * level(), side, .85 + random() * .18);
    if (sea && bar % 2 === 0) {
      // The shore breaks in the first bar and runs back in the second.
      const size = clamp(state.swell ?? (.19 + .81 * random()));
      hit(bar ? Math.floor(3 * random()) : 0, "wave", null, .077 + .113 * size, 2, .97 + .29 * random());
    }
    // Crickets sing when the sun is low or gone.
    if (random() < (night ? .88 : .56) && !sea && state.hour !== 3) {
      hit(Math.floor(random() * 7), "cricket", null, (night ? .017 : .011) * level(), side, .92 + random() * .23);
    }
  }
}

function fade(param, value, now) {
  param.cancelScheduledValues(now);
  param.setTargetAtTime(value, now, .061);
}

// The sound may begin at once where a browser allows it, for example after a click on the page before. Everywhere else it
// waits for a hand: see wakeSound().
const FRESH = 700;

class YiPengAudio {
  constructor(context) {
    this.context = context;
    this.enabled = true;
    this.started = false;
    // When the sound last began.
    this.since = -Infinity;
    // Called whenever the answer of `heard` may be another one.
    this.changed = () => {};
    this.stepDistance = 0;
    this.lastNearPing = -Infinity;
    this.random = randomStream(Math.random() * 4294967296);
  }

  get running() {
    return this.started && this.context.state === "running";
  }

  get heard() {
    return this.running && this.enabled;
  }

  async start() {
    if (!this.context) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!Audio) return false;
      // A game counts as playback: the silent switch at the side of an iPad or iPhone does not mute it.
      try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch {}
      this.context = new Audio({ latencyHint: "interactive" });
    }
    // Unlock during the gesture, before yielding to make the instruments. Without a gesture this waits for the next one.
    const ctx = this.context;
    ctx.onstatechange = () => { this.since = performance.now(); this.changed(); };
    if (ctx.state !== "running") await ctx.resume();
    if (!this.started) {
      this.build ??= makeBank(ctx).then(bank => {
        this.band = new Ensemble(ctx, bank);
        this.ride = createRideSounds(ctx, this.band.seats[2]);
        this.ride.warm();
        this.score = new Score(this.band, this.random() * 4294967296);
        this.band.gain.value = 0;
        fade(this.band.gain, this.enabled ? 1 : 0, ctx.currentTime);
        this.started = true;
        this.since = performance.now();
      });
      await this.build;
    }
    this.changed();
    return true;
  }

  // The speaker turns off what is heard. While nothing is heard it turns the sound on, and the press that has only just woken
  // the sound was never meant to silence it.
  toggle(now = performance.now()) {
    this.enabled = !(this.heard && now - this.since > FRESH);
    if (this.started) fade(this.band.gain, this.enabled ? 1 : 0, this.context.currentTime);
    this.changed();
    return this.enabled;
  }

  update(dt = 0, state = {}) {
    if (!this.started) return;
    const now = this.context.currentTime;
    this.score.advance(state, now, now + LOOKAHEAD);
    const { grounded, speed, surface } = state;
    if (!grounded || !(speed > .2) || state.riding || state.finale) {
      this.stepDistance = 0;
      return;
    }
    const stride = speed > 3 ? .58 : .42;
    this.stepDistance += speed * Math.min(Math.max(dt, 0), .08);
    if (this.stepDistance >= stride) {
      this.stepDistance %= stride;
      const material = surface === "wood" || surface === "sand" ? surface : "stone";
      this.band.play(material, null, now + .005, .019 + this.random() * .007, 2, .87 + this.random() * .27);
    }
  }

  rideNote(string='kim0',rate=1){
    if(this.started&&this.enabled)this.ride.play(string,rate,.25)
  }

  rideUmbrella(rate=1){
    if(this.started&&this.enabled)this.ride.play('rom',rate,.3)
  }

  rideFold(){
    if(this.started&&this.enabled)this.ride.play('flop',1,.18)
  }

  ridePhrase(){
    if(this.started&&this.enabled)this.ride.play('phrase',1,.3)
  }

  rideLeap(){
    if(this.started&&this.enabled)this.ride.play('leap',1,.28)
  }

  ping(number = 0) {
    if (!this.started || !this.enabled) return;
    const now = this.context.currentTime;
    if (!number) {
      if (now - this.lastNearPing < 1.8) return;
      this.lastNearPing = now;
      this.band.play("bell", 8, now, .078, 3);
    } else {
      const d = Math.min(5, Math.max(1, Math.round(number)));
      for (let i = 0; i < 3; i++) this.band.play(i === 2 ? "bell" : "lute", d + i * 2, now + i * .13, .18, 1 + i);
    }
  }

  // speed: a little higher or lower each time, no cat says it twice the same way.
  meow() {
    if (this.started && this.enabled) this.band.play("meow", null, this.context.currentTime, .2, 2, .94 + this.random() * .14);
  }

  dash() {
    if (this.started && this.enabled) this.band.play("whoosh", null, this.context.currentTime, .1, 2, .92 + this.random() * .2);
  }

  pigeons() {
    if (this.started && this.enabled) this.band.play("flutter", null, this.context.currentTime, .15, 2, .95 + this.random() * .12);
  }

  bell() {
    if (this.started && this.enabled) this.band.play("gong", -5, this.context.currentTime, .32);
  }

  // The car in the player's hands: {kind, speed, gas, slide, lamps, air}, or null when nobody drives. Once a picture.
  drive(car) {
    if (!this.started || !car && !this.motor) return;
    const { context } = this, now = context.currentTime;
    if (!this.motor) {
      const out = context.createGain(), tone = context.createBiquadFilter(), body = context.createGain();
      out.gain.value = 0; tone.type = "lowpass"; tone.Q.value = .8; body.gain.value = .6;
      out.connect(this.band.seats[2]); tone.connect(body).connect(out);
      const wave = context.createPeriodicWave(new Float32Array(9), Float32Array.of(0, 1, .74, .5, .42, .22, .2, .1, .08));
      const voice = [1, .5].map(() => { const o = context.createOscillator(); o.setPeriodicWave(wave); o.connect(tone); o.start(); return o; });
      const putt = context.createOscillator(), depth = context.createGain();
      putt.type = "square"; depth.gain.value = 0; putt.connect(depth).connect(body.gain); putt.start();
      const loops = {};
      for (const sound of circles) {
        const source = context.createBufferSource(), gain = context.createGain();
        source.buffer = circle(context, sound); source.loop = true; gain.gain.value = 0;
        source.connect(gain).connect(this.band.seats[2]); source.start(now);
        loops[sound[0]] = gain.gain;
      }
      this.motor = { out: out.gain, tone: tone.frequency, voice, putt: putt.frequency, depth: depth.gain, loops, bumped: 0 };
    }
    const m = this.motor, to = (parameter, value, tau) => parameter.setTargetAtTime(value, now, tau);
    if (!car) { to(m.out, 0, .12); to(m.loops.squeal, 0, .05); to(m.loops.flame, 0, .2); to(m.loops.lap, 0, .3); return; }
    // A boat has no engine: the river is heard, louder the faster it goes.
    if (car.kind === "boat") { to(m.out, 0, .1); to(m.loops.squeal, 0, .05); to(m.loops.flame, 0, .1); to(m.loops.lap, .02 + Math.min(.075, Math.abs(car.speed) * .016), .4); return; }
    to(m.loops.lap, 0, .3);
    const { kind, speed, gas = 0, slide = 0, lamps = 0, air = false, thrust = 0 } = car, { cut, rough, idle, high } = ENGINES[kind], plane = kind === "plane";
    // In the air the engine rests, and the flames are heard.
    const f = plane ? idle + (high - idle) * thrust : revs(kind, air ? 0 : speed, gas), work = plane ? thrust : Math.abs(gas);
    to(m.voice[0].frequency, f, .07); to(m.voice[1].frequency, f * .502, .07); to(m.putt, f / 2, .07);
    to(m.tone, cut + f * 5 + work * 420, .09); to(m.depth, rough * .55, .1);
    to(m.out, (air && !plane ? .018 : .05 + .045 * work) * (kind === "tuktuk" ? .85 : 1), .12);
    to(m.loops.squeal, Math.min(.075, Math.max(0, slide - 2.6) * .022), .05);
    to(m.loops.flame, lamps * lamps * (air ? .085 : .05), .14);
  }

  // The aircraft that are heard: [{kind, thrust, far, closing, side}], side from -1 left to 1 right. The two loudest have a voice each. Once a picture.
  aircraft(list) {
    if (!this.started || !list.length && !this.wings) return;
    const { context } = this, now = context.currentTime;
    if (!this.wings) {
      const buffer = circle(context, ROAR);
      this.wings = [0, 1].map((n) => {
        const out = context.createGain(), pan = context.createStereoPanner(), tone = context.createBiquadFilter(), source = context.createBufferSource();
        out.gain.value = 0; tone.type = "lowpass"; tone.Q.value = .3; source.buffer = buffer; source.loop = true;
        source.connect(tone).connect(out).connect(pan); pan.connect(this.band.seats[2]); source.start(now, n * 1.9);
        const whine = [1, 1.52].map(() => { const o = context.createOscillator(), g = context.createGain(); o.type = "triangle"; g.gain.value = 0; o.connect(g).connect(pan); o.start(); return { frequency: o.frequency, gain: g.gain }; });
        const buzz = context.createOscillator(), low = context.createBiquadFilter(), hum = context.createGain();
        buzz.type = "sawtooth"; low.type = "lowpass"; low.frequency.value = 420; hum.gain.value = 0; buzz.connect(low).connect(hum).connect(pan); buzz.start();
        return { out: out.gain, pan: pan.pan, tone: tone.frequency, rate: source.playbackRate, whine, buzz: buzz.frequency, hum: hum.gain };
      });
    }
    const to = (parameter, value, tau) => parameter.setTargetAtTime(value, now, tau);
    const best = list.map(p => ({ ...p, ...heard(p) })).filter(p => p.loud > .0012).sort((a, b) => b.loud - a.loud);
    this.wings.forEach((w, i) => {
      const p = best[i];
      if (!p) { to(w.out, 0, .25); to(w.hum, 0, .25); for (const h of w.whine) to(h.gain, 0, .25); return; }
      const jet = p.kind === "jet", near = Math.exp(-p.far / 420);
      to(w.out, Math.min(.42, p.loud * (jet ? 1 : .5)), .14); to(w.tone, p.cut, .2); to(w.rate, p.pitch, .14); to(w.pan, (p.side ?? 0) * .7, .14);
      // The fan sings, and only close by one hears it. A propeller hums far across the fields.
      w.whine.forEach((h, k) => { to(h.frequency, (780 + 1500 * p.thrust) * [1, 1.52][k] * p.pitch, .14); to(h.gain, jet ? p.loud * near * [.05, .03][k] : 0, .14); });
      to(w.buzz, (78 + 26 * Math.min(1, p.thrust * 1.6)) * p.pitch, .14); to(w.hum, jet ? 0 : Math.min(.2, p.loud * 1.1), .14);
    });
  }

  // The wind of a fast flight: metres a second, 0 when nobody flies. Once a picture.
  gale(speed) {
    if (!this.started || !speed && !this.blow) return;
    const { context } = this, now = context.currentTime;
    if (!this.blow) {
      const source = context.createBufferSource(), tone = context.createBiquadFilter(), out = context.createGain();
      source.buffer = circle(context, ROAR); source.loop = true; tone.type = "bandpass"; tone.Q.value = .55; out.gain.value = 0;
      source.connect(tone).connect(out).connect(this.band.seats[2]); source.start(now);
      this.blow = { out: out.gain, tone: tone.frequency, rate: source.playbackRate };
    }
    const fast = Math.min(1, Math.max(0, speed - 6) / 134);
    this.blow.out.setTargetAtTime(.13 * fast ** 1.4, now, .18); this.blow.tone.setTargetAtTime(240 + 1250 * fast, now, .2); this.blow.rate.setTargetAtTime(.8 + .7 * fast, now, .2);
  }

  honk(kind = "car") {
    if (!this.started || !this.enabled) return;
    const now = this.context.currentTime, pitch = { car: 1, songthaew: .88, truck: .6, bus: .66, tuktuk: 1.5, scooter: 1.32 }[kind] ?? 1;
    if (now - (this.honked ?? -9) < .32) return;
    this.honked = now;
    if (kind === "boat") return void this.band.play("bell", 3, now, .16, 2);
    this.band.play("horn", null, now, .13, 2, pitch);
    if (kind === "tuktuk") this.band.play("horn", null, now + .17, .13, 2, pitch * 1.06);
  }

  // hard: metres a second that the wall took.
  bump(hard) {
    if (!this.started || !this.enabled) return;
    const now = this.context.currentTime;
    if (now - (this.bumped ?? -9) < .16) return;
    this.bumped = now;
    this.band.play("bump", null, now, Math.min(.34, .05 + hard * .024), 2, 1.12 - Math.min(.3, hard * .02));
  }
}

// Which event counts as a touch of the page differs: a mouse button or a key when it goes down, a finger when it goes up. So all
// of them try, for as long as the page is open: a phone call or another program can stop the sound of a tablet at any time.
export const TOUCHES = ["pointerdown", "pointerup", "touchend", "click", "keydown"];
export function wakeSound(audio, page = globalThis.document, target = globalThis) {
  const wake = () => {
    if (page.hidden || audio.running) return;
    audio.start().then(() => {
      if (page.hidden && audio.context) return audio.context.suspend();
    }).catch(console.warn);
  };
  for (const name of TOUCHES) target.addEventListener(name, wake, true);
  wake();
  return wake;
}

export function createAudio(context = null) {
  return new YiPengAudio(context);
}

// Add any film-only sounds to the context first. Resolves to the rendered
// AudioBuffer. Times are seconds. In a montage each new place ends the
// previous flight or ride. A finale cue's finish is its remaining film time.
export async function createScore(offlineContext, { seconds = offlineContext.length / offlineContext.sampleRate,
  cues = [], seed = 27711 } = {}) {
  const band = new Ensemble(offlineContext, await makeBank(offlineContext));
  const end = Math.min(seconds, offlineContext.length / offlineContext.sampleRate);
  const changes = cues.filter(c => c.at >= 0 && c.at < end).sort((a, b) => a.at - b.at);
  // A rapid opening cut, an explicit flight, or a timed coda indicates a
  // montage. A short stop later in a walk must not erase the first meeting.
  const continuous = changes.some(cue => cue.place === null || cue.finish != null) ||
    (changes.length > 1 && changes[1].at - changes[0].at < 8);
  const score = new Score(band, seed, continuous);
  const state = {};
  let at = 0, index = 0;
  function schedule(until) {
    while (index < changes.length && changes[index].at < until) {
      const cue = changes[index++];
      if (cue.at > at) score.advance(state, at, cue.at);
      if (continuous && cue.place !== undefined) {
        state.title = false;
        state.riding = false;
      }
      Object.assign(state, cue);
      at = cue.at;
    }
    if (until > at) score.advance(state, at, until);
    at = until;
  }
  band.gain.setValueAtTime(0, 0);
  band.gain.linearRampToValueAtTime(1, Math.min(.14, end * .2));
  band.gain.setValueAtTime(1, end - Math.min(.55, end * .35));
  band.gain.linearRampToValueAtTime(0, end);
  // Limit the live graph for long films. Avoid processing hundreds of
  // silent future buffer sources for every quantum of the first minute.
  const block = offlineContext.suspend ? 12 : end;
  schedule(Math.min(end, block));
  let pause = block < end ? offlineContext.suspend(block) : null;
  const rendered = offlineContext.startRendering();
  while (pause) {
    await pause;
    const until = Math.min(end, at + block);
    schedule(until);
    pause = until < end ? offlineContext.suspend(until) : null;
    await offlineContext.resume();
  }
  return rendered;
}
