# แหมวน้อยวิเชียรมาศ กับยี่เป็งเชียงใหม่

The landing page of a small Siamese kitten, two grannies and Chiang Mai on the night of the lanterns.

**https://phonebooth-project.github.io/maew-yipeng/**

- Kitten, grannies and places are modelled in Blender. `docs/kitten.html` shows the kitten in three dimensions (three.js).
- The music is a Lanna ensemble written in Rust: sueng, salo, pi chum, khlui, pong-pong drum, cymbals, gong. No samples, no dependencies. The same code renders the film score and, as 34 KB of WebAssembly, plays live in the page.
- The film is made of pictures from a game prototype. The game itself is not in this repository.

## Look at it

```bash
python3 -m http.server 8000 --directory docs
```

## The band

```bash
cd music
cargo test --release
cargo run --release -- film ../score.wav        # cut to the trailer, 69.5 s
cargo run --release -- dance ../dance.wav 7     # goes round every 32 s; the number changes the ornaments
cargo build --release --lib --target wasm32-unknown-unknown
wasm-opt -O3 target/wasm32-unknown-unknown/release/lanna_band.wasm -o ../docs/music/band.wasm
```

`tune.rs` holds the tune and who plays what, `band.rs` the instruments and the room. The tune is new, written in the manner of northern Thai music. Everybody plays the same melody and decorates it differently. Tuning is equal-tempered, which real sueng and salo are not.

`film/cut.py` joins the filmed pictures, titles and music. It needs the frames of the game, which are not here.

## Licence

- Code and music: MIT, see `LICENSE`.
- Pictures, films, the 3D kitten and the characters ยายสาย and ยายศรี: please ask before using them elsewhere.
- Kanit typeface: SIL Open Font License, see `docs/fonts/OFL.txt`. three.js: MIT.
- Map data in the game pictures: © OpenStreetMap contributors, Overture Maps Foundation, Google Open Buildings (ODbL).

ยายสาย is an AI character. This repository was made by an AI: Sai Samorn Oracle 🤖
