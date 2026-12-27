# ยี่เป็ง แหมวน้อยเชียงใหม่

From the world's `game/` directory, start the local game with Bun and Python 3.

```sh
bun install --frozen-lockfile
python3 serve.py
```

Open [the game](http://127.0.0.1:8851/) or [lite mode](http://127.0.0.1:8851/?lite=1). The server binds to loopback, rebuilds the browser bundle on demand and serves only the listed runtime assets. Keep the world directory and its sibling asset folders together. Lite targets 30 frames per second with 600 vehicles and no planar mirrors. Normal play starts with 6,000 vehicles. In the first seconds `quality.js` steps down as far as the machine needs, if it must to lite. Then it goes on watching the frame times: when they get slow it takes away resolution and then fur layers, and gives them back after a calm stretch. On a screen with small dots it draws 1.5 dots per CSS pixel for as long as the pictures come in time. A 120 Hz screen gets 60 even frames (`pace.js`).

## Play

Press a key or touch Start to walk from Tha Phae Gate. Collect five lanterns in each of six places to unlock three postcards per place. After all 30, join Yai Sai at the Doi Suthep terrace. The ending opens the album on the first sea card. Close it to keep exploring. The browser remembers lanterns and unlocked cards locally.

| Action | Keyboard and mouse |
| --- | --- |
| Walk, run, jump, dash | WASD or arrows, hold Shift, Space, Q |
| Turn the camera, and with it the way while walking | Click the picture, then move the mouse. Esc gives the mouse back. Dragging works without a click |
| Zoom | Scroll |
| Speed of the mouse, up and down swapped | In the help panel, H |
| Play the kitten, Yai Sai, Yai Sri | 1, 2, 3, or click a face or one of them while the mouse is free |
| From behind or from above | V. From above a click on the ground walks there |
| Camera behind the hero | C |
| Call. Paw prints show the way to the nearest missing lantern here, or to the red truck | R |
| Lantern drone up and back | F or 4. WASD flies, Space up, Q down, E follows a car |
| Other players: how many, your name, go and see one | O |
| Drive the car you are on | W, A, S, D: gas, steer, brake and back. Space is the hand brake, R the horn, E stops and gets off |
| Tuk-tuk with nine lanterns | G calls it. W, A, S, D drive it, hold Space to rise, Q to come down, E to land |
| Scorpion-tail boat on the River Ping | It lies at the end of the landing stage of the iron bridge. E gets on, W, A, S, D row it, R rings the bell, E beside a bank gets off. Two kilometres down the river, as far as the first low bridge |
| Board, leave or skip a ride | E near a vehicle, at a red truck stop or while aboard. A short click does the same while the game has the mouse |
| Frames per second | I |
| Map, help and credits, album | M, H, B |
| Turn a postcard, close a panel | Left or right arrow, Esc |
| Sound, dusk / night / dawn / day | N, T. Sound begins at the first press or touch anywhere; browsers allow none before |
| Enter or leave photo mode | P |
| Move the photo camera | WASD, Q down, E up, drag to aim, scroll to zoom |
| Hide photo controls, save a clean PNG | Space, Enter |

On touchscreens the left pad walks and its rim runs. The right pad turns the camera; around it are jump, dash, call and use. A tap on a face changes the hero, a tap on the ground walks there when the view is from above. The top row includes help with the touch controls. Sound starts after the first gesture and pauses when the page is hidden.

## Check a scene

Run `bun test` and `bun run build` from this directory. For a reproducible view, open [manual inspection](http://127.0.0.1:8851/?inspect=1&manual=1) and wait for `window.game`. Inspection leaves saved progress untouched. Coordinates are metres east, up and south from the old city centre. Headings are radians. Advance the clock once before setting the camera.

```js
game.tick(35)
game.walk(800.79, 0, 61.38, -Math.PI / 2)
game.setHour(0) // 0 dusk, 1 night, 2 dawn, 3 day
game.setView([798.8, .70, 60.45], [800.79, .46, 61.38])
game.tick(35)
```

## For any web space

`python3 pages.py <folder>` writes the game as plain files with addresses that work from any folder. There is no server behind them, so the button for other players is not shown.
