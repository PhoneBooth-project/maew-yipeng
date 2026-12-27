import { expect, test } from "bun:test";
import { ENGINES, TOUCHES, createAudio, createScore, heard, revs, wakeSound } from "./audio.js";

test("without a sound nothing is heard, and the speaker says so", () => {
  const audio = createAudio();
  expect(audio.context).toBeNull();
  expect(audio.started).toBe(false);
  expect(audio.enabled).toBe(true);
  audio.update();
  audio.ping(3);
  audio.bell();
  expect(audio.heard).toBe(false);
  // Pressed while nothing is heard it can only mean one thing.
  expect(audio.toggle()).toBe(true);
  expect(audio.toggle()).toBe(true);
  expect(audio.heard).toBe(false);
});

function parameter() {
  return {
    value: 0, changes: [],
    cancelScheduledValues() {},
    cancelAndHoldAtTime(at) { this.changes.push(["hold", at]); },
    setTargetAtTime(...args) { this.changes.push(["target", ...args]); },
    setValueAtTime(...args) { this.changes.push(["set", ...args]); },
    linearRampToValueAtTime(...args) { this.changes.push(["ramp", ...args]); },
  };
}

// Record the actual Web Audio graph calls. Real PCM checks live in music/.
function context(seconds = 60) {
  const sources = [];
  function node(props) {
    return {
      ...props,
      connect(output) { this.output = output; return output; },
      disconnect() { this.output = null; },
    };
  }
  return {
    currentTime: 0, state: "suspended", sampleRate: 48000, length: seconds * 48000,
    destination: {}, sources,
    async resume() { this.state = "running"; },
    createBuffer(channels, size, rate) {
      const data = new Float32Array(size);
      return { duration: size / rate, getChannelData: () => data };
    },
    createBufferSource() {
      return node({ playbackRate: parameter(), start(at) { this.at = at; sources.push(this); } });
    },
    createGain: () => node({ gain: parameter() }),
    createWaveShaper: () => node({}),
    createStereoPanner: () => node({ pan: parameter() }),
    createBiquadFilter: () => node({ frequency: parameter(), Q: parameter() }),
    async startRendering() {
      return sources.map(s => [s.at, s.buffer.duration, s.playbackRate.value, s.output.gain.value]);
    },
  };
}

test("two gestures share one bank, mute fades, and feedback is bounded", async () => {
  const ctx = context(), audio = createAudio(ctx);
  expect(await Promise.all([audio.start(), audio.start()])).toEqual([true, true]);
  expect(audio.started).toBe(true);
  expect(ctx.state).toBe("running");
  const bank = audio.band.bank;
  for (const {buffer} of Object.values(bank)) {
    const samples = buffer.getChannelData(0);
    expect(Math.abs(samples[0]) + Math.abs(samples.at(-1))).toBe(0);
    expect(samples.every(v => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true);
  }
  audio.update();
  expect(ctx.sources.length).toBeGreaterThan(0);
  const n = ctx.sources.length;
  audio.ping();
  audio.ping();
  audio.ping(5);
  audio.bell();
  expect(ctx.sources).toHaveLength(n + 5);
  expect(ctx.sources.at(-1).buffer).toBe(bank.gong.buffer);
  // The press that has only just woken the sound does not silence it, a later one does.
  const states = [];
  audio.changed = () => states.push(audio.heard);
  expect(audio.toggle()).toBe(true);
  expect(audio.toggle(performance.now() + 1000)).toBe(false);
  expect(states).toEqual([true, false]);
  audio.bell();
  audio.ping(2);
  expect(ctx.sources).toHaveLength(n + 5);
  ctx.currentTime = 3;
  expect(audio.toggle()).toBe(true);
  const [kind, target, time, tau] = audio.band.gain.changes.at(-1);
  expect([kind, target, time]).toEqual(["target", 1, 3]);
  expect(5 * tau).toBeLessThan(.5);
  const last = ctx.sources.at(-1), gain = last.output;
  last.onended();
  expect(last.output).toBeNull();
  expect(gain.output).toBeNull();
});

// A browser that gives sound only while one of the `granted` events is handled.
function strict(granted) {
  const ctx = context(), page = Object.assign(new EventTarget(), { hidden: false }), target = new EventTarget();
  let now = null;
  const waiting = [];
  ctx.resume = () => new Promise(done => {
    waiting.push(done);
    if (granted.includes(now)) { ctx.state = "running"; ctx.onstatechange?.(); for (const each of waiting.splice(0)) each(); }
  });
  ctx.suspend = async () => { ctx.state = "suspended"; };
  const fire = async (...names) => {
    for (const name of names) { now = name; target.dispatchEvent(new Event(name)); now = null; }
    await Bun.sleep(1);
    for (let i = 0; i < 300 && ctx.state === "running" && !audio.started; i++) await Bun.sleep(5);
  };
  const audio = createAudio(ctx);
  wakeSound(audio, page, target);
  return { ctx, page, audio, fire };
}

test("a finger, a mouse, a key: whatever the browser counts wakes the sound", async () => {
  for (const [granted, presses] of [
    [["pointerup", "touchend", "click"], ["pointerdown", "pointerup", "touchend", "click"]],
    [["touchend"], ["pointerdown", "pointerup", "touchend", "click"]],
    [["click"], ["pointerdown", "pointerup", "click"]],
    [["pointerdown", "click"], ["pointerdown", "pointerup", "click"]],
    [["keydown"], ["keydown"]],
  ]) {
    const { audio, fire } = strict(granted);
    expect(audio.heard).toBe(false);
    await fire("pointerdown");
    expect(audio.heard).toBe(granted.includes("pointerdown"));
    await fire(...presses);
    expect(audio.heard).toBe(true);
  }
  expect(TOUCHES).toContain("touchend");
});

test("a browser that allows it sounds without any touch; one that stops the sound gets it back at the next touch", async () => {
  const { ctx, page, audio, fire } = strict(["click"]);
  await fire("click");
  expect(audio.running).toBe(true);
  ctx.state = "interrupted";
  expect(audio.heard).toBe(false);
  await fire("pointerdown"); expect(audio.running).toBe(false);
  await fire("click"); expect(audio.running).toBe(true);
  // That touch was on the speaker: it brings the sound back and does not mute it at once, however long ago the first note was.
  expect(audio.since).toBeGreaterThan(performance.now() - 600);
  expect(audio.toggle()).toBe(true);
  expect(audio.toggle(performance.now() + 1000)).toBe(false);
  expect(audio.toggle()).toBe(true);
  // Nothing begins in a tab that nobody sees.
  ctx.state = "suspended"; page.hidden = true;
  await fire("click"); expect(audio.running).toBe(false);

  const free = context(), at = createAudio(free);
  wakeSound(at, { hidden: false }, new EventTarget());
  for (let i = 0; i < 300 && !at.started; i++) await Bun.sleep(5);
  expect(at.heard).toBe(true);
});

test("only grounded walking sounds a paw, with a different buffer for each surface", async () => {
  const ctx = context(), audio = createAudio(ctx);
  await audio.start();
  for (const surface of ["stone", "sand", "wood"]) {
    audio.update(.08, { speed: 8, grounded: true, surface });
    expect(ctx.sources.at(-1).buffer).toBe(audio.band.bank[surface].buffer);
    expect(ctx.sources.at(-1).output.gain.value).toBeLessThan(.03);
  }
  const count = ctx.sources.length;
  audio.update(.08, { speed: 8, grounded: false });
  expect(ctx.sources).toHaveLength(count);
  audio.update(.08, { speed: 8, grounded: true, riding: true });
  expect(ctx.sources.at(-1).buffer).not.toBe(audio.band.bank.stone.buffer);
});

test("title, first meeting, return, ride, and a suspended-tab jump into the finale", async () => {
  const ctx = context(), audio = createAudio(ctx);
  await audio.start();
  function frame(time, state) {
    ctx.currentTime = time;
    audio.update(1 / 60, state);
  }
  frame(0, { title: true });
  expect(audio.score.met).toBe(false);
  frame(1, { place: "thaphae" });
  expect(audio.score.meeting).toBe(true);
  for (let i = 1; i <= 270; i++) frame(1 + i / 10, { place: "thaphae" });
  expect(audio.score.meeting).toBe(false);
  frame(29, { place: "street" });
  frame(30, { place: "thaphae" });
  expect(audio.score.meeting).toBe(false);
  expect(audio.band.beds.get("market").node.gain.changes.at(-1)).toEqual(["ramp", 0, 33.15]);
  frame(31, { riding: true });
  expect(ctx.sources.some(s => s.buffer === audio.band.bank.engine.buffer)).toBe(true);
  frame(35, { finale: true });
  const n = ctx.sources.length;
  frame(61.94, { finale: true });
  expect(ctx.sources.slice(n).map(s => s.at)).toEqual([62]);
  frame(69, { place: "doisuthep", found: 30 });
  expect(audio.score.next).toBeFinite();
});

test("the same 8-bar question and answer play only at the meeting and release", async () => {
  const cues = [
    { at: 0, place: "thaphae" }, { at: 29, place: "ping" },
    { at: 35, place: "thaphae" }, { at: 64, finale: true },
  ];
  const events = await createScore(context(97), { cues, seed: 1 });
  const lead = at => events.filter(([t, duration, rate]) =>
    duration === 4.12 && t >= at && t < at + 21 && rate > .8
  ).map(([, , rate]) => Math.round(Math.log2(rate) * 12));
  const answer = lead(70).slice(0, 28);
  expect(answer).toHaveLength(28);
  const opening = events.filter(([t, duration, rate]) => duration === 4.12 && t < 25 && rate > .8);
  expect(opening.map(([, , rate]) => Math.round(Math.log2(rate) * 12))).toEqual(answer);
  expect(lead(35)).not.toEqual(answer);
  const last = events.at(-1);
  expect(last[0]).toBe(91);
  expect(last[0] + last[1] / last[2]).toBeLessThanOrEqual(97);
  expect(events.some(([t, duration]) => t === 70 && duration === .94)).toBe(true);
  expect(events.some(([t, duration]) => t > 88 && t < 91 && duration === 4.12)).toBe(true);
});

test("film cues sort without mutation, persist, and reproduce by seed", async () => {
  const cues = [{ at: 8, riding: true }, { at: 0, place: "sea" }, { at: 10, hour: 2 }];
  const render = seed => createScore(context(17), { seed, cues });
  const take = await render(922);
  expect(await render(922)).toEqual(take);
  expect(await render(72)).not.toEqual(take);
  expect(cues[0].at).toBe(8);
  expect(take.some(([t, duration]) => t === 0 && duration === 9.8)).toBe(true);
  expect(take.some(([t, duration]) => t > 11 && duration === 4.6)).toBe(true);
  expect(take.every(([t]) => t >= 0 && t < 17)).toBe(true);
});

test("a 65 s film holds its pulse, releases at 49.2 and rings the last five seconds", async () => {
  const cues = [
    { at: 0, place: null }, { at: 6, place: "thaphae" }, { at: 10.5, place: "street" },
    { at: 14.5, place: "chediluang" }, { at: 19, place: "ping" }, { at: 23, riding: true },
    { at: 27.5, place: "sea" }, { at: 33, hour: 1 }, { at: 40, place: "street" },
    { at: 43.2, finale: true, finish: 21.8 }, { at: 44, place: "doisuthep" },
  ];
  const take = await createScore(context(65), { cues, seconds: 65 });
  const gongs = take.filter(([, duration]) => duration === 5.98).map(([t]) => t);
  expect(gongs[0]).toBe(.7);
  expect(gongs.at(-2)).toBeCloseTo(49.2, 6);
  expect(gongs.at(-1)).toBeCloseTo(60, 6);
  expect(take.filter(([t, duration]) => t < 6 && duration === 2.62)).toHaveLength(1);
  expect(take.some(([t, duration]) => t >= 28 && t < 40 && duration === 9.8)).toBe(true);
  expect(take.some(([t, duration]) => t > 54 && t < 60 && duration === 2.85)).toBe(true);
  for (const [t] of take.filter(([at]) => at < 43.2 && at !== .7)) {
    const pulse = t / .75;
    expect(Math.min(Math.abs(pulse - Math.round(pulse)), Math.abs(pulse % 1 - .56))).toBeLessThan(1e-6);
  }
});

test("an engine climbs through its gears, higher the faster, and never screams", () => {
  for (const [kind, { idle, high, gears }] of Object.entries(ENGINES)) {
    expect(revs(kind, 0, 0)).toBeCloseTo(idle);
    let shifts = 0, before = 0;
    for (let v = 0; v <= gears.at(-1) * 1.2; v += .1) {
      const f = revs(kind, v, 1);
      expect(f).toBeGreaterThanOrEqual(idle); expect(f).toBeLessThanOrEqual(high * 1.081);
      if (f < before - 5) shifts++;
      before = f;
    }
    expect(shifts).toBe(gears.length - 1);
    expect(revs(kind, -3, 0)).toBeCloseTo(revs(kind, 3, 0));
  }
});

test("the car in hand is heard while it is driven, and silent when it is left", async () => {
  const ctx = context(), audio = createAudio(ctx), voices = [];
  const plain = () => ({ frequency: parameter(), connect(o) { this.output = o; return o; }, setPeriodicWave() {}, start() { voices.push(this); } });
  ctx.createOscillator = plain; ctx.createPeriodicWave = () => ({});
  audio.drive({ kind: "car", speed: 5 });
  expect(voices).toHaveLength(0);
  await audio.start();
  audio.drive(null); expect(voices).toHaveLength(0);
  const last = p => p.changes.at(-1)[1];
  audio.drive({ kind: "tuktuk", speed: 12, gas: 1, slide: 0, lamps: 0 });
  expect(voices).toHaveLength(3);
  expect(last(audio.motor.out)).toBeGreaterThan(.03); expect(last(audio.motor.loops.squeal)).toBe(0); expect(last(audio.motor.loops.flame)).toBe(0);
  audio.drive({ kind: "tuktuk", speed: 12, gas: 1, slide: 6, lamps: 1, air: true });
  expect(last(audio.motor.out)).toBeLessThan(.03); expect(last(audio.motor.loops.squeal)).toBeGreaterThan(.03); expect(last(audio.motor.loops.flame)).toBeGreaterThan(.05);
  audio.drive(null);
  for (const p of [audio.motor.out, audio.motor.loops.squeal, audio.motor.loops.flame]) expect(last(p)).toBe(0);
  // On the river the water is heard and no engine; its horn is a small bell.
  audio.drive({ kind: "boat", speed: 4, gas: 1 });
  expect(last(audio.motor.out)).toBe(0); expect(last(audio.motor.loops.lap)).toBeGreaterThan(.05);
  audio.drive(null); expect(last(audio.motor.loops.lap)).toBe(0);
  // One horn at a time, and a bump is as loud as it was hard.
  const n = ctx.sources.length;
  audio.honk("car"); audio.honk("car"); expect(ctx.sources.length).toBe(n + 1);
  audio.bump(3); ctx.currentTime += 1; audio.bump(12);
  const [soft, hard] = ctx.sources.slice(-2).map(s => s.output.gain.value);
  expect(hard).toBeGreaterThan(soft * 1.8); expect(hard).toBeLessThan(.36);
});

test("crickets sing at dusk and at night, not in the middle of the day", async () => {
  const chirps = async hour => (await createScore(context(60), { seconds: 60, cues: [{ at: 0, place: "chediluang", hour }] })).filter(([, seconds]) => Math.abs(seconds - .22) < .001).length;
  expect(await chirps(0)).toBeGreaterThan(3); expect(await chirps(1)).toBeGreaterThan(3); expect(await chirps(3)).toBe(0);
});

test("an aircraft is loud beside the runway and a murmur in the old town, and its pitch falls when it has passed", async () => {
  const full = far => heard({ thrust: 1, far });
  expect(full(80).loud).toBeGreaterThan(.2); expect(full(3000).loud).toBeLessThan(.012); expect(full(3000).cut).toBeLessThan(500); expect(full(80).cut).toBeGreaterThan(3000);
  expect(heard({ thrust: .13, far: 60 }).loud).toBeLessThan(.03);
  expect(heard({ thrust: 1, far: 200, closing: 70 }).pitch).toBeGreaterThan(1.2); expect(heard({ thrust: 1, far: 200, closing: -70 }).pitch).toBeLessThan(.85);
  const ctx = context(), audio = createAudio(ctx);
  const parameter = () => ({ value: 0, changes: [], cancelScheduledValues() {}, setTargetAtTime(v, t) { this.changes.push([t, v]); } });
  const node = more => () => ({ gain: parameter(), frequency: parameter(), Q: parameter(), pan: parameter(), playbackRate: parameter(), connect(o) { return o; }, disconnect() {}, start() {}, ...more });
  await audio.start(); ctx.createOscillator = node(); ctx.createStereoPanner = node(); ctx.createGain = node(); ctx.createBiquadFilter = node(); ctx.createBufferSource = node();
  audio.aircraft([]); expect(audio.wings).toBeUndefined();
  audio.aircraft([{ kind: "jet", thrust: 1, far: 2500 }, { kind: "prop", thrust: .9, far: 120, side: -1 }, { kind: "jet", thrust: .1, far: 6000 }]);
  const last = p => p.changes.at(-1)[1], [one, two] = audio.wings;
  expect(last(one.hum)).toBeGreaterThan(.05); expect(last(one.pan)).toBeLessThan(0); expect(last(two.hum)).toBe(0); expect(last(two.out)).toBeLessThan(last(one.out));
  audio.aircraft([]); for (const w of audio.wings) { expect(last(w.out)).toBe(0); expect(last(w.hum)).toBe(0); }
});
