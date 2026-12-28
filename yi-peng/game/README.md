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
| Lantern drone up and back | F or 4. WASD flies, Space up to 3,200 m, Q down, Shift 500 km/h, E follows a car. It climbs over houses and the mountain by itself |
| In a car: drive yourself, or be taken round the town from one sight to the next | T or gamepad Y. A ride starts by itself when you get in; steer to sway for stars, press forward/back to change pace, and Space to hop without taking the wheel |
| Other players: how many, your name, go and see one | O |
| Drive the car yourself | T switches to ขับเอง. W, A, S, D: gas, steer, brake and back. Space is the hand brake, E stops and gets off |
| Somebody in the way | R sounds the horn: whoever is up to 34 m ahead in your lane moves over, into the next lane or to the edge, except in a queue at a red light. Q leaps over the car in front, about 13 m far and 3.6 m high. The granny at the wheel does both by herself when she drives you somewhere |
| One-way streets | White arrows on the asphalt and on the map, from the `oneway` of OpenStreetMap. Both rings round the moat are one-way, the outer clockwise, the inner the other way. Driving against the arrows is allowed, the grannies complain |
| Tuk-tuk with nine lanterns | G calls it. W, A, S, D drive it, hold Space to rise, Q to come down, E to land |
| Stations for water and dust | Three FloodBoy and six DustBoy of the real town (J, "สถานีวัดน้ำ กับ วัดฝุ่น", two tours). FloodBoy measures how high the water is with a radar at the end of an arm; one sees the waves run down to it. DustBoy measures PM2.5 at the height of a nose. Their screens show no real value: the game asks no server. One FloodBoy stands on the Mengrai Bridge, where the trip with the boat ends. `stations.js`, places in `city/places.json` |
| Scorpion-tail boat on the River Ping | It lies at the end of the landing stage of the iron bridge. E gets on, W, A, S, D row it, up to 70 km/h, R rings the bell. E gets off anywhere: over the gangplank beside a bank, and from the middle of the river onto the nearest bank; the boat is back at its landing stage then. A drive chosen in the boat uses the same automatic rail; T switches back to rowing. Two and a half kilometres down the river, as far as the first low bridge |
| Take me there | J opens the list of places and tours. Pick one, then walk or drive: whoever is played goes there by itself, the tuk-tuk comes for a drive. In a vehicle the direction keys sway and change the pace, Space hops, and T chooses ขับเอง or ให้พาไป. K also cycles the ride speed |
| The small aircraft at the airport | It stands at the north end of the apron, before the open gate beside the terminal. E takes it; T selects manual flight. W opens the gas, from 80 km/h on Space held lifts it, A and D bank, S slows down, Q held comes down. It climbs over houses and hills by itself and lands where there is room for its wings: on the runway, a wide road, a field. E gets off on the ground |
| Board, leave or skip a ride | E near a vehicle, at a red truck stop or while aboard. A short click does the same while the game has the mouse |
| Frames per second | I |
| Map, help and credits, album | M, H, B |
| On the map | Drag it, scroll or pinch, double-click, plus and minus, arrows. The field finds places, streets and lanes in Thai and English. A press on a sign opens its card, a press anywhere else sets a pin. The switch at the top shows the map, the picture from above, or both |
| Turn a postcard, close a panel | Left or right arrow, Esc |
| Sound, dusk / night / dawn / day | N, T. Sound begins at the first press or touch anywhere; browsers allow none before |
| Enter or leave photo mode | P |
| Move the photo camera | WASD, Q down, E up, drag to aim, scroll to zoom |
| Hide photo controls, save a clean PNG | Space, Enter |

On touchscreens the left pad walks and its rim runs. A finger anywhere on the picture turns the view, and two quick taps bring the camera behind the hero. The right thumb has buttons, as in the arena games: the big one does what there is to do here (get on, get off, land, follow a car, take the photo) and jumps when there is nothing. While being taken somewhere it says กระโดด and hops; a small button beside it handles getting out. Round it are the skills, never more than three: dash and call on foot, leap, horn and hand brake in a car, up and down in the air. A tap on a face changes the hero, a tap on the ground walks there when the view is from above. The top row includes help with the touch controls. Sound starts after the first gesture and pauses when the page is hidden.

## The map

`mapink.js` paints streets, houses, water and grounds as square tiles, for the big map and the small round one alike. `mapwords.js` decides which names stand where, without a browser, so that it can be tested. `citymap.js` is the page around it, `mapicons.js` the signs. Names, grounds and footways come from `city/maplabels.json` (made by `city/tools/maplabels.py`), places from `city/places.json`. The picture from above (`city/satellite.jpg`, 10 metres a pixel) is only loaded when somebody asks for it; from close up the houses of the game take its colours and lie over it. While the big map is open, the town behind it is not drawn.

`game.ui.atlas` in an inspected page has `view`, `dress('map'|'sat'|'hybrid')`, `choose(sign)`, `mark([x, z])`, `find(text)` and `cost`, the milliseconds of the last names and squares.

## The mountain

One function says how high the ground is, `groundAt` of `geography.js`, and everything asks it: grass, asphalt, paint, posts, wheels and paws. Between the points of the 40 m grid the land is two triangles, the very ones that are drawn. `beds.js` lays a bed for every road west of x = -3600: level from edge to edge, smooth along its way, with banks that go over into the hill; ponds up there get a level and a shore. `hillroads.js` draws it: near the camera squares of land down to 1.25 m, asphalt, paint and guard rails, farther off a ribbon over the coarse land. `forest.js` plants trees where the satellite sees crowns (`city/woods.bin`); the same place always has the same trees, and below a big road the forest is thin, so that one sees the town.

`bun test beds.test.js forest.test.js` measures all this: no road askew, no hole between squares, no grass on the asphalt.

## The airport

Chiang Mai airport lies where it lies: runway 18/36, the taxiways, the stands and the buildings are open data (`city/airport.json`), the hall one can walk into is made up. `airport.js` fetches it when somebody comes near, flies high, or has played for twelve seconds, and builds it in small steps. `airfield.js` is the made-up timetable: somebody lands and somebody takes off every few minutes, and whoever stands on the runway sends a landing one round again. `wings.js` is the small aircraft in the player's hands, and `photo.js` lays the satellite picture (`city/satellite.jpg`) over the land seen from above.

## Check a scene

Run `bun test` and `bun run build` from this directory. For a reproducible view, open [manual inspection](http://127.0.0.1:8851/?inspect=1&manual=1) and wait for `window.game`. Inspection leaves saved progress untouched. Coordinates are metres east, up and south from the old city centre. Headings are radians. Advance the clock once before setting the camera.

```js
game.tick(35)
game.walk(800.79, 0, 61.38, -Math.PI / 2)
game.setHour(0) // 0 dusk, 1 night, 2 dawn, 3 day
game.setView([798.8, .70, 60.45], [800.79, .46, 61.38])
game.tick(35)
```

## Take me there

`route.js` finds the way over two networks of streets, one for wheels (one-way streets, shut ones, a price for every turn) and one for feet (with the footpaths of `city/paths.json`). `guide.js` walks and drives along it through the same stick and wheel a player has, so walls and other cars stay what they are; `footing.js` finds the next steps round an obstacle by trying them out. `guide-line.js` draws the paw prints, arrows, pins and the light over the goal, `guide-panel.js` the list, the bar and the captions, `tours.js` the tours and the camera at a sight.

The places stand in `city/places.json`: door for feet, kerb for cars, one sentence with its source. Names, entrances and sentences are written by hand in `city/tools/places-list.json`; `bun city/tools/places.mjs <Overpass answers>` works out the rest from the map and from the houses and walls of the game. Run it again when streets or houses change.

At the wheel, `rail.js` lays one smooth thread through the streets before setting off. Distance along it only increases; queues, red lights and walls raise its clearance instead of stopping it. `guide.js` supplies current traffic and keeps walking directions separate. Every vehicle can use it; the tuk-tuk lights its existing lanterns in the air. Swaying and hopping collect rows and arcs of stars, with the count beside the speed. `rail.test.js` checks real streets and full vehicle bodies; `pass.test.js` now checks flight over traffic rather than the former waiting and lane-overtaking rules.

Manual driving has gentler steering at speed, optional lane-centre feedback from the street network, sliding wall contact and a small safe hop after 0.6 seconds of gas against an obstruction. The new mode button stays available during automatic rides and sightseeing stops.

The tune port is incomplete: in this clone `ref/Tune.luau` and `ref/tune.luau` name the same file, containing the test runner rather than the shared implementation. The exact twelve phrases, layout, hit rules and difficulty progression are unavailable. Keep the shared source under a distinct name such as `ref/Tune-shared.luau` when adding it. No replacement song has been invented. See [TUNE-PORT.md](TUNE-PORT.md) for the implemented parts and the remaining connection.

`bun guide-check.js walk|car gate|random [ids]` sends a robot to every place through the real city and its traffic, without a picture, and writes down whether it arrives and where it was stuck.

## For any web space

`python3 pages.py <folder>` writes the game as plain files with addresses that work from any folder. There is no server behind them, so the button for other players is not shown.
