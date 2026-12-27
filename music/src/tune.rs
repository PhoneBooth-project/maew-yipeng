//! The tune and who plays what.
use crate::band::{Mix, Note, Voice};

/// Eighth notes, four to a bar of 2/4. One second is one bar, so every cut of the trailer falls on a beat.
const STEP: f32 = 0.25;
/// Hold the note before.
const H: i32 = 99;

/// Sixteen eighths each, as degrees of D E F# A B. As in most Thai music the weight is on the END of a bar.
const FIRST: [[i32; 16]; 4] = [
    [H, 0, 2, 3, H, 4, 3, 2, H, 3, 5, 4, H, 4, 3, 3],
    [H, 5, 4, 3, H, 2, 4, 3, H, 2, 1, 2, H, 1, 0, 0],
    [H, 0, 2, 3, H, 4, 3, 5, H, 6, 5, 4, H, 5, 3, 3],
    [4, 5, 4, 3, H, 2, 3, 1, H, 2, 1, -1, H, 1, 0, 0],
];
const SECOND: [[i32; 16]; 4] = [
    [H, 5, 6, 7, H, 6, 5, 5, H, 7, 6, 5, H, 4, 3, 3],
    [H, 4, 5, 6, H, 5, 4, 3, H, 5, 4, 2, H, 3, 1, 1],
    [H, 5, 6, 7, H, 8, 7, 6, H, 5, 7, 6, H, 5, 4, 4],
    [5, 4, 3, 5, H, 4, 3, 2, H, 3, 2, 1, H, -1, 0, 0],
];

fn hz(degree: i32) -> f32 {
    const SCALE: [i32; 5] = [0, 2, 4, 7, 9];
    293.66 * 2f32.powf((12 * degree.div_euclid(5) + SCALE[degree.rem_euclid(5) as usize]) as f32 / 12.0)
}

/// (step, degree, steps) of a phrase.
fn notes(phrase: &[i32; 16]) -> Vec<(usize, i32, usize)> {
    let mut out: Vec<(usize, i32, usize)> = Vec::new();
    for (i, d) in phrase.iter().enumerate() {
        if *d != H {
            out.push((i, *d, 1));
        } else if let Some(last) = out.last_mut() {
            last.2 += 1;
        }
    }
    out
}

/// The sueng plays the tune in the middle and never lets it rest: every long note is struck again, the low string between.
fn pluck(m: &mut Mix, at: f32, phrase: &[i32; 16], level: f32, busy: bool) {
    for (step, d, long) in notes(phrase) {
        let t = at + step as f32 * STEP;
        let late = m.chance() * 0.008;
        m.sueng(t + late, hz(d), level * if step % 4 == 3 { 1.0 } else { 0.78 }, -0.38);
        if !busy {
            continue;
        }
        if long > 1 {
            m.sueng(t + STEP + late, hz(d), level * 0.55, -0.38);
        }
        // A quick turn before some of the strong beats.
        if step % 4 == 3 && m.chance() < 0.45 {
            m.sueng(t - STEP * 0.5, hz(d + 1), level * 0.42, -0.38);
        }
    }
    for beat in 0..8 {
        let low = if beat % 4 == 3 { -7 } else { -5 };
        m.sueng(at + beat as f32 * STEP * 2.0, hz(low), level * if busy { 0.50 } else { 0.38 }, -0.52);
        if busy {
            m.sueng(at + (beat as f32 * 2.0 + 1.0) * STEP, hz(-5), level * 0.26, -0.52);
        }
    }
}

/// Salo, pi and khlui: one long breath per phrase, with small notes on the way.
fn sing(m: &mut Mix, voice: Voice, at: f32, phrase: &[i32; 16], shift: i32, level: f32, pan: f32) {
    let mut line: Vec<Note> = Vec::new();
    for (step, d, long) in notes(phrase) {
        let (t, end) = (at + step as f32 * STEP, at + (step + long) as f32 * STEP);
        let f = hz(d + shift);
        let turn = m.chance();
        let loud = level * if step % 4 == 3 { 1.0 } else { 0.86 };
        if voice != Voice::Khlui && turn < 0.34 {
            // Touch the note above, then settle.
            line.push(Note { at: t, end: t + 0.07, hz: hz(d + shift + 1), level: loud });
            line.push(Note { at: t + 0.07, end, hz: f, level: loud });
        } else if voice == Voice::Pi && long == 1 && turn > 0.80 {
            // The pi doubles: note, neighbour, note in the time of one.
            for (k, e) in [0, -1, 0].iter().enumerate() {
                let part = STEP / 3.0;
                line.push(Note { at: t + k as f32 * part, end: t + (k + 1) as f32 * part, hz: hz(d + shift + e), level: loud });
            }
        } else {
            line.push(Note { at: t, end, hz: f, level: loud });
        }
    }
    // Somewhere the player has to breathe.
    if let Some(last) = line.last_mut() {
        last.end -= 0.09;
    }
    m.line(voice, &line, pan);
}

/// Four bars of pong-pong drum and small cymbals.
fn beat(m: &mut Mix, at: f32, level: f32, turn: bool) {
    for bar in 0..4 {
        let t = at + bar as f32;
        for (step, small, l) in [(0.0, false, 0.62), (1.0, true, 0.42), (1.5, true, 0.30), (2.0, true, 0.52), (3.0, false, 0.95)] {
            m.drum(t + step * STEP, small, l * level);
        }
        if turn && bar == 3 {
            for k in 0..4 {
                m.drum(t + (2.0 + k as f32 * 0.5) * STEP, k % 2 == 0, (0.45 + 0.13 * k as f32) * level);
            }
        }
        m.sa(t + STEP, true, 0.55 * level);
        m.sa(t + 3.0 * STEP, false, 0.85 * level);
    }
    m.gong(at + 3.75, 0.46 * level);
}

/// The whole band, 32 seconds: once through both halves. Then it can start again.
pub fn dance(m: &mut Mix) {
    m.gong(0.0, 0.5);
    for (i, phrase) in FIRST.iter().chain(&SECOND).enumerate() {
        let at = 0.1 + i as f32 * 4.0;
        pluck(m, at, phrase, 0.62, true);
        beat(m, at, 0.62, i % 4 == 3);
        if i > 0 {
            sing(m, Voice::Salo, at, phrase, 0, 0.32, 0.42);
        }
        if i > 1 {
            sing(m, Voice::Pi, at, phrase, 0, 0.21, 0.14);
        }
    }
}

/// Cut to the trailer: the flight, the gate at 6 s, the sea at 32 s, the street at 45 s, the lanterns at 54.2 s, end at 69.5 s.
pub fn film(m: &mut Mix) {
    // Above the city: a salo alone, free of any beat.
    m.wind(0.0, 7.0, 0.22);
    m.gong(0.5, 0.55);
    let call = [(0.9, 1.7, 0), (1.7, 2.0, 2), (2.0, 3.2, 3), (3.2, 3.45, 4), (3.45, 3.7, 3), (3.7, 4.5, 2), (4.5, 4.75, 1), (4.75, 5.9, 0)];
    let line: Vec<Note> = call.iter().map(|(a, e, d)| Note { at: *a, end: *e, hz: hz(*d), level: 0.52 }).collect();
    m.line(Voice::Salo, &line, 0.3);
    for (t, d) in [(1.7, -5), (3.2, -2), (4.75, -5), (5.0, 0), (5.25, 2), (5.5, 3), (5.75, 4)] {
        m.sueng(t, hz(d), 0.5, -0.4);
    }
    // The gate, the street, the temple, the bridge, the red truck: the band comes in one after the other.
    let walk = [&FIRST[0], &FIRST[1], &FIRST[2], &FIRST[3], &SECOND[0], &SECOND[1]];
    m.gong(6.0, 0.75);
    for (i, phrase) in walk.iter().enumerate() {
        let at = 6.0 + i as f32 * 4.0;
        pluck(m, at, phrase, 0.62, true);
        if i > 0 {
            sing(m, Voice::Salo, at, phrase, 0, 0.32, 0.42);
        }
        if i > 1 {
            sing(m, Voice::Pi, at, phrase, 0, 0.22, 0.14);
        }
        beat(m, at, if i == 0 { 0.42 } else { 0.62 }, i == 3 || i == 5);
    }
    // Two bars to let go.
    m.gong(30.0, 0.7);
    for (k, d) in [5, 4, 3, 2, 3, 2, 1, 0].iter().enumerate() {
        m.sueng(30.0 + k as f32 * STEP, hz(*d), 0.58 - 0.03 * k as f32, -0.38);
    }
    // The sea that Chiang Mai does not have, then the pond: drums rest, a flute dreams the tune.
    m.wind(31.0, 45.5, 0.20);
    for (i, phrase) in [&SECOND[2], &FIRST[1], &FIRST[3]].iter().enumerate() {
        let at = 32.0 + i as f32 * 4.0;
        sing(m, Voice::Khlui, at, phrase, 0, 0.62, 0.2);
        pluck(m, at, phrase, 0.40, false);
        m.gong(at, 0.40);
        if i == 2 {
            sing(m, Voice::Salo, at, phrase, -5, 0.30, 0.45);
        }
    }
    // Night on the walking street and the tunnel of lanterns: everybody, up to the release.
    for k in 0..4 {
        m.drum(44.0 + k as f32 * STEP, k % 2 == 0, 0.32 + 0.11 * k as f32);
    }
    m.gong(45.0, 0.8);
    for (i, phrase) in [&SECOND[0], &SECOND[3]].iter().enumerate() {
        let at = 45.0 + i as f32 * 4.0;
        pluck(m, at, phrase, 0.66, true);
        beat(m, at, 0.70, i == 1);
        sing(m, Voice::Salo, at, phrase, 0, 0.36, 0.42);
        sing(m, Voice::Pi, at, phrase, 0, 0.25, 0.14);
    }
    // Hands on the lantern: one low string that hurries, a drum under it.
    for k in 0..12 {
        let x = k as f32 / 12.0;
        let t = 53.0 + 1.2 * x;
        m.sueng(t, hz([0, 1, 2, 3, 2, 3, 4, 3, 4, 5, 4, 5][k]), 0.35 + 0.3 * x, -0.38);
        m.drum(t, k % 2 == 1, 0.20 + 0.35 * x);
    }
    // They fly. The first phrase once more, at half the speed.
    m.gong(54.2, 1.0);
    m.sa(54.2, true, 0.8);
    m.wind(54.0, 69.0, 0.16);
    let home = [(54.2, 0), (55.0, 2), (55.4, 3), (56.6, 4), (57.0, 3), (57.4, 2), (58.2, 3), (59.0, 5), (59.4, 4), (60.6, 3), (61.4, 2), (62.2, 1), (63.0, 2), (63.4, 1), (64.2, 0)];
    let mut line: Vec<Note> = Vec::new();
    for (k, (t, d)) in home.iter().enumerate() {
        let end = home.get(k + 1).map_or(67.0, |n| n.0);
        line.push(Note { at: *t, end, hz: hz(*d), level: if k == home.len() - 1 { 0.42 } else { 0.50 } });
        m.sueng(*t, hz(*d), 0.50, -0.38);
        if k % 2 == 0 {
            m.sueng(*t + 0.2, hz(d - 5), 0.30, -0.5);
        }
    }
    m.line(Voice::Salo, &line, 0.35);
    let high: Vec<Note> = line.iter().skip(6).map(|n| Note { hz: n.hz * 2.0, level: 0.26, ..*n }).collect();
    m.line(Voice::Khlui, &high, -0.1);
    m.gong(58.2, 0.45);
    m.gong(64.2, 0.85);
}
