//! The instruments, and the room they sit in.
use crate::RATE;
use std::f32::consts::{PI, TAU};

const R: f32 = RATE as f32;

pub struct Mix {
    left: Vec<f32>,
    right: Vec<f32>,
    send: Vec<f32>,
    seed: u32,
}

/// One note of a bowed or blown line: start and end in seconds, pitch in Hz, loudness.
#[derive(Clone, Copy)]
pub struct Note {
    pub at: f32,
    pub end: f32,
    pub hz: f32,
    pub level: f32,
}

/// Who plays a continuous line.
#[derive(Clone, Copy, PartialEq)]
pub enum Voice {
    /// Two strings over a coconut shell, played with a bow.
    Salo,
    /// A free-reed bamboo pipe.
    Pi,
    /// A bamboo flute.
    Khlui,
}

/// A resonance that is fed sample by sample.
struct Band {
    a: f32,
    b: f32,
    drive: f32,
    y: f32,
    prev: f32,
}
impl Band {
    fn new(center: f32, width: f32) -> Self {
        let r = (-PI * width / R).exp();
        Band { a: 2.0 * r * (TAU * center / R).cos(), b: r * r, drive: (1.0 - r * r) * 0.5, y: 0.0, prev: 0.0 }
    }
    fn next(&mut self, x: f32) -> f32 {
        let y = self.drive * x + self.a * self.y - self.b * self.prev;
        self.prev = self.y;
        self.y = y;
        y
    }
}

impl Mix {
    pub fn new(seconds: f32, seed: u32) -> Self {
        let n = (seconds * R) as usize;
        Mix { left: vec![0.0; n], right: vec![0.0; n], send: vec![0.0; n], seed: seed.wrapping_mul(2_654_435_761) | 1 }
    }

    /// Between 0 and 1.
    pub fn chance(&mut self) -> f32 {
        self.seed ^= self.seed << 13;
        self.seed ^= self.seed >> 17;
        self.seed ^= self.seed << 5;
        (self.seed >> 8) as f32 / 16_777_216.0
    }
    fn noise(&mut self) -> f32 {
        self.chance() * 2.0 - 1.0
    }

    /// pan: -1 left, 1 right. room: how much goes to the reverberation.
    fn put(&mut self, i: usize, v: f32, pan: f32, room: f32) {
        if i < self.left.len() {
            let angle = (pan + 1.0) * PI / 4.0;
            self.left[i] += v * angle.cos();
            self.right[i] += v * angle.sin();
            self.send[i] += v * room;
        }
    }

    /// The sueng: a wooden lute whose steel strings run in pairs. The two are never quite in tune.
    pub fn sueng(&mut self, at: f32, hz: f32, level: f32, pan: f32) {
        let start = (at * R) as usize;
        let mut body = [Band::new(240.0, 90.0), Band::new(520.0, 160.0), Band::new(1350.0, 420.0)];
        let long = (R * 1.9) as usize;
        let mut out = vec![0f32; long];
        for (cents, delay, pick) in [(-3.5f32, 0usize, 0.13f32), (3.5, 190, 0.17)] {
            // The damping filter costs a quarter of a sample of the round trip.
            let period = R / (hz * 2f32.powf(cents / 1200.0)) - 0.25;
            let n = period as usize;
            let part = period - n as f32;
            let mut line = vec![0f32; n + 1];
            let mut soft = 0.0;
            for (i, v) in line.iter_mut().enumerate() {
                let x = i as f32 / (n + 1) as f32;
                let bend = if x < pick { x / pick } else { (1.0 - x) / (1.0 - pick) };
                soft += 0.62 * (self.noise() - soft);
                *v = (bend * 2.0 - 1.0) * 0.55 + soft * 0.75;
            }
            let mean = line.iter().sum::<f32>() / line.len() as f32;
            line.iter_mut().for_each(|v| *v -= mean);
            // High strings lose their energy sooner.
            let keep = 0.001f32.powf(1.0 / (hz * (2.1 - (hz / 700.0).min(1.1))));
            let (mut j, mut prev) = (0usize, 0f32);
            for o in out.iter_mut().skip(delay) {
                let next = if j == n { 0 } else { j + 1 };
                let wave = line[j] * (1.0 - part) + line[next] * part;
                // Read before write keeps the length at n + part.
                line[j] = keep * (0.75 * wave + 0.25 * prev);
                prev = wave;
                *o += wave;
                j = next;
            }
        }
        for (i, v) in out.iter().enumerate() {
            let t = i as f32 / R;
            let wood: f32 = body.iter_mut().map(|b| b.next(*v)).sum();
            let click = if i < 260 { self.noise() * (1.0 - i as f32 / 260.0) * 0.18 } else { 0.0 };
            let edge = (i as f32 / 30.0).min(1.0) * (1.0 - t / 1.9).max(0.0).sqrt();
            self.put(start + i, (v * 0.55 + wood * 2.2 + click) * edge * level * 0.62, pan, 0.16);
        }
    }

    /// A line without gaps: pitch slides, breath and bow go on. `slide` in seconds.
    pub fn line(&mut self, voice: Voice, notes: &[Note], pan: f32) {
        let (Some(first), Some(last)) = (notes.first(), notes.last()) else { return };
        let (from, to) = ((first.at * R) as usize, ((last.end + 0.12) * R) as usize);
        let mut shell = match voice {
            Voice::Salo => [Band::new(620.0, 170.0), Band::new(1450.0, 380.0), Band::new(2900.0, 700.0)],
            Voice::Pi => [Band::new(980.0, 240.0), Band::new(2150.0, 420.0), Band::new(3700.0, 900.0)],
            Voice::Khlui => [Band::new(900.0, 700.0), Band::new(2300.0, 900.0), Band::new(4200.0, 1500.0)],
        };
        let (slide, depth, rate, room) = match voice {
            Voice::Salo => (0.028, 0.0085, 5.6, 0.30),
            Voice::Pi => (0.012, 0.0035, 6.4, 0.22),
            Voice::Khlui => (0.018, 0.0060, 4.9, 0.42),
        };
        let (mut k, mut hz, mut loud, mut phase) = (0usize, first.hz * 0.94, 0f32, 0f32);
        let wander = self.chance() * TAU;
        for i in from..to {
            let t = i as f32 / R;
            while k + 1 < notes.len() && t >= notes[k + 1].at {
                k += 1;
            }
            let note = notes[k];
            let age = t - note.at;
            hz += (note.hz - hz) / (slide * R);
            let on = if t < note.end { note.level } else { 0.0 };
            // A bow that changes direction leaves a small dent; a pipe hardly does.
            let dent = if voice == Voice::Pi { 0.12 } else { 0.38 } * (-age * 32.0).exp();
            loud += (on * (1.0 - dent) - loud) / (R * if on > loud { 0.016 } else { 0.05 });
            let shake = depth * ((age - 0.10) * 7.0).clamp(0.0, 1.0) * (TAU * rate * t + wander).sin();
            phase = (phase + hz * (1.0 + shake) / R).fract();
            let p = phase * TAU;
            let air = self.noise();
            let raw = match voice {
                // Harmonics stop below 9 kHz so that nothing folds back.
                Voice::Salo => {
                    let mut sum = 0.0;
                    for h in 1..=((8800.0 / hz) as usize).min(14) {
                        sum += (h as f32 * p).sin() / (h as f32).powf(0.92);
                    }
                    sum + air * 0.10
                }
                Voice::Pi => {
                    let mut sum = 0.0;
                    for h in 1..=((8800.0 / hz) as usize).min(12) {
                        let odd = if h % 2 == 1 { 1.0 } else { 0.42 };
                        sum += odd * (h as f32 * p + 0.3 * h as f32).sin() / (h as f32).powf(0.72);
                    }
                    sum * (1.0 + 0.05 * (TAU * 27.0 * t).sin()) + air * 0.07
                }
                Voice::Khlui => p.sin() + 0.26 * (2.0 * p).sin() + 0.10 * (3.0 * p).sin() + air * 0.16,
            };
            let color: f32 = shell.iter_mut().map(|b| b.next(raw)).sum();
            let v = if voice == Voice::Khlui { raw * 0.8 + color * 0.5 } else { raw * 0.30 + color * 2.4 };
            self.put(i, v * loud * 0.32, pan, room);
        }
    }

    /// Partials that ring down on their own: (ratio, level, seconds).
    fn metal(&mut self, at: f32, hz: f32, level: f32, pan: f32, room: f32, parts: &[(f32, f32, f32)]) {
        let start = (at * R) as usize;
        let long = parts.iter().fold(0f32, |m, p| m.max(p.2)) * 5.0;
        for i in 0..(long * R) as usize {
            let t = i as f32 / R;
            let v: f32 = parts.iter().map(|(ratio, l, ring)| l * (-t / ring).exp() * (TAU * hz * ratio * t).sin()).sum();
            self.put(start + i, v * level * (i as f32 / 60.0).min(1.0), pan, room);
        }
    }
    pub fn gong(&mut self, at: f32, level: f32) {
        self.metal(at, 73.42, level * 0.42, 0.0, 0.34, &[(1.0, 0.9, 1.7), (1.006, 0.5, 1.5), (2.0, 0.42, 1.1), (2.013, 0.25, 0.9), (2.74, 0.2, 0.5), (4.1, 0.13, 0.3), (5.4, 0.08, 0.17)]);
    }
    /// Small cymbals. Open they ring, closed they click.
    pub fn sa(&mut self, at: f32, open: bool, level: f32) {
        let ring = if open { 0.30 } else { 0.035 };
        self.metal(at, 2350.0, level * 0.20, 0.45, 0.2, &[(1.0, 0.6, ring), (1.012, 0.4, ring * 0.9), (1.47, 0.5, ring * 0.7), (2.09, 0.45, ring * 0.45), (2.61, 0.3, ring * 0.3)]);
    }
    /// The two heads of the pong-pong drum: the large one says "pong", the small one "ping".
    pub fn drum(&mut self, at: f32, small: bool, level: f32) {
        let start = (at * R) as usize;
        let (hz, drop, ring, slap) = if small { (232.0, 0.12, 0.085, 0.55) } else { (92.0, 0.42, 0.20, 0.30) };
        let mut skin = Band::new(if small { 1250.0 } else { 540.0 }, 420.0);
        let mut phase = 0f32;
        for i in 0..(R * ring * 6.0) as usize {
            let t = i as f32 / R;
            phase += TAU * hz * (1.0 + drop * (-t * 42.0).exp()) / R;
            let hit = skin.next(self.noise()) * (-t * 70.0).exp() * 5.0;
            let v = (phase.sin() + 0.35 * (phase * 1.59).sin() * (-t * 22.0).exp()) * (-t / ring).exp() + slap * hit;
            self.put(start + i, v * level * 0.42 * (i as f32 / 40.0).min(1.0), if small { -0.18 } else { -0.08 }, 0.13);
        }
    }
    /// Night air. Rises and falls.
    pub fn wind(&mut self, from: f32, to: f32, level: f32) {
        let (mut a, mut b) = (Band::new(420.0, 380.0), Band::new(900.0, 700.0));
        for i in (from * R) as usize..(to * R) as usize {
            let t = i as f32 / R;
            let gust = 0.6 + 0.4 * (t * 0.9 + (t * 0.53).sin()).sin();
            let edge = ((t - from) / 1.5).min((to - t) / 1.5).clamp(0.0, 1.0);
            let n = self.noise();
            let v = (a.next(n) + 0.5 * b.next(n)) * gust * edge * level;
            self.put(i, v, (t * 0.4).sin() * 0.5, 0.1);
        }
    }

    #[cfg(test)]
    pub fn dry_left(&self) -> Vec<f32> {
        self.left.clone()
    }

    /// Adds the room: eight delay lines that feed each other, like walls of teak at different distances.
    pub fn finish(mut self) -> Vec<f32> {
        let sizes = [1447usize, 1693, 1999, 2311, 2687, 3109, 3571, 4099];
        let mut lines: Vec<Vec<f32>> = sizes.iter().map(|n| vec![0.0; *n]).collect();
        let mut at = [0usize; 8];
        let mut damp = [0f32; 8];
        for i in 0..self.left.len() {
            let mut heard = [0f32; 8];
            for k in 0..8 {
                damp[k] += 0.42 * (lines[k][at[k]] - damp[k]);
                heard[k] = damp[k];
            }
            let sum: f32 = heard.iter().sum::<f32>() * 0.25;
            for k in 0..8 {
                lines[k][at[k]] = self.send[i] * 0.35 + (heard[k] - sum) * 0.82;
                at[k] = (at[k] + 1) % sizes[k];
            }
            self.left[i] += heard[0] + heard[2] - heard[4] + heard[6];
            self.right[i] += heard[1] - heard[3] + heard[5] + heard[7];
        }
        // A slow high-pass takes away what no speaker can play.
        for side in [&mut self.left, &mut self.right] {
            let mut slow = 0f32;
            for v in side.iter_mut() {
                slow += 0.0032 * (*v - slow);
                *v -= slow;
            }
        }
        let peak = self.left.iter().chain(&self.right).fold(1e-6f32, |m, v| m.max(v.abs()));
        // Round the few highest peaks, then bring everything to one level.
        let shape = |v: f32| (v / peak * 1.7).tanh() / 1.7f32.tanh() * 0.89;
        self.left.iter().zip(&self.right).flat_map(|(l, r)| [shape(*l), shape(*r)]).collect()
    }
}
