//! A Lanna ensemble in the manner of a salo-so-sueng band, synthesised from nothing.
//!
//! What makes it sound northern is less the scale than the way of playing together: everybody has the same tune and
//! each instrument decorates it in its own way. The sueng repeats every note and fills the gaps with its low string,
//! the salo slides from note to note, the pi chum buzzes along almost without a breath. The tune itself is new.
//! Tuning is an equal-tempered pentatonic, a simplification: real sueng and salo are fretted and bowed by ear.

mod band;
mod tune;

use band::Mix;

pub const RATE: usize = 48_000;

/// Which piece: the film score cut to the trailer, or a dance that goes round.
#[derive(Clone, Copy, PartialEq)]
pub enum Piece {
    Film,
    Dance,
}

/// Interleaved stereo at 48 kHz, peak at 0.89.
pub fn render(piece: Piece, seed: u32) -> Vec<f32> {
    let seconds = if piece == Piece::Film { 69.5 } else { 34.0 };
    let mut mix = Mix::new(seconds, seed);
    match piece {
        Piece::Film => tune::film(&mut mix),
        Piece::Dance => tune::dance(&mut mix),
    }
    mix.finish()
}

static mut OUT: Vec<f32> = Vec::new();

/// For the page: renders the dance and returns where the samples are. The number of floats is `len()`.
#[no_mangle]
pub extern "C" fn dance(seed: u32) -> *const f32 {
    // A page calls this from one thread and copies the samples out before it calls again.
    unsafe {
        OUT = render(Piece::Dance, seed);
        (*core::ptr::addr_of!(OUT)).as_ptr()
    }
}

#[no_mangle]
pub extern "C" fn len() -> usize {
    unsafe { (*core::ptr::addr_of!(OUT)).len() }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn whole_and_not_clipped() {
        for piece in [Piece::Film, Piece::Dance] {
            let out = render(piece, 7);
            assert!(out.iter().all(|v| v.is_finite()));
            let peak = out.iter().fold(0f32, |m, v| m.max(v.abs()));
            assert!((0.8..0.9).contains(&peak), "peak {peak}");
        }
    }

    #[test]
    fn same_seed_same_music_other_seed_other_ornaments() {
        assert!(render(Piece::Dance, 3) == render(Piece::Dance, 3));
        assert!(render(Piece::Dance, 3) != render(Piece::Dance, 4));
    }

    #[test]
    fn strings_are_in_tune() {
        // The sueng's delay line, heard by counting its period after the pluck has settled.
        for hz in [146.83f32, 293.66, 587.33] {
            let mut mix = Mix::new(1.0, 1);
            mix.sueng(0.0, hz, 1.0, 0.0);
            let s: Vec<f32> = mix.dry_left();
            let from = RATE / 5;
            let n = 9600;
            let score = |lag: f32| {
                let (whole, part) = (lag as usize, lag.fract());
                (0..n).map(|i| s[from + i] * (s[from + i + whole] * (1.0 - part) + s[from + i + whole + 1] * part)).sum::<f32>()
            };
            let lag = RATE as f32 / hz;
            let best = (-40..=40).map(|k| lag * (1.0 + k as f32 * 0.0005)).max_by(|a, b| score(*a).total_cmp(&score(*b))).unwrap();
            let cents = 1200.0 * (lag / best).log2();
            assert!(cents.abs() < 12.0, "{hz} Hz is {cents} cents off");
        }
    }
}
