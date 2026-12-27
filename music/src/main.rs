//! lanna-band <film|dance> <out.wav> [seed]
use lanna_band::{render, Piece, RATE};

fn main() -> std::io::Result<()> {
    let arg: Vec<String> = std::env::args().collect();
    if arg.len() < 3 {
        eprintln!("usage: lanna-band <film|dance> <out.wav> [seed]");
        std::process::exit(2);
    }
    let piece = if arg[1] == "dance" { Piece::Dance } else { Piece::Film };
    let out = render(piece, arg.get(3).and_then(|s| s.parse().ok()).unwrap_or(27));
    let bytes = out.len() as u32 * 2;
    let mut wav = Vec::with_capacity(44 + bytes as usize);
    wav.extend(b"RIFF");
    wav.extend((36 + bytes).to_le_bytes());
    wav.extend(b"WAVEfmt ");
    wav.extend(16u32.to_le_bytes());
    for v in [1u16, 2] {
        wav.extend(v.to_le_bytes());
    }
    wav.extend((RATE as u32).to_le_bytes());
    wav.extend((RATE as u32 * 4).to_le_bytes());
    for v in [4u16, 16] {
        wav.extend(v.to_le_bytes());
    }
    wav.extend(b"data");
    wav.extend(bytes.to_le_bytes());
    for v in &out {
        wav.extend(((v * 32767.0) as i16).to_le_bytes());
    }
    std::fs::write(&arg[2], wav)?;
    println!("{} {:.1} s", arg[2], out.len() as f32 / 2.0 / RATE as f32);
    Ok(())
}
