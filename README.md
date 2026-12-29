# Marigale

A 3D arcade road race in one HTML file, for anybody who misses the big sit-down cabinets of the late eighties. Twelve places, a braid of roads, a scarlet dream car of our own design and an airship to beat.

You take the Grand Drive across the isle of Solenne in the Marigale, a low mid-engined exotic. Five places in a row, a clock that only runs down, and a fork before every checkpoint. Short tips show how to drift until you have done it three times. The airship Dowager is heading for the same coast, and she does not stop for corners.

**Play:** https://fredfesty.github.io/marigale/

![Title screen: the Marigale logo over the coupe on the harbour road](docs/title.jpg)

You need a computer with a keyboard, a gamepad or a joystick. There are touch controls as well, but they have only been tried with simulated fingers. To play offline, download `index.html` and double-click it.

## Controls

| Key | Gamepad | Action |
|---|---|---|
| Left and right, or A and D | Stick | Steer |
| Up or W | A or RT | Go |
| Down or S | LT | Brake |
| Space or Z | B or RB | Drift, while turning |
| X or Shift | X or LB | Gale, a burst of tailwind |
| H, E or B | Y | Horn: the car ahead moves over |
| C | Back | Camera |
| P or Esc / M / F / G | Start | Pause / sound / full screen / graphics |

Settings has separate volumes for music and effects, arcade screen lines and an automatic throttle. Pads and joysticks have not been tried with a real device yet.

## The road

- **The Run:** five places out of twelve, chosen fork by fork, with three different doors to knock on at the end.
- **Day Rounds:** each place on its own, with three gold stars to win: fast, sideways and close.
- **Drifting** fills the Gale and pays by the metre. So does passing other people by the width of a feather.
- **Easy, medium and hard** change the clock, the traffic, the airship and how much the steering helps.

![Lanthorn Gorge](docs/lanthorn.jpg)

![Whitecombe Pass](docs/white.jpg)

![Vesperine at night in the rain](docs/vesper.jpg)

![Cloudbridge at sunset](docs/cloud.jpg)

![Coral Causeway, under the bay](docs/coral.jpg)

## How it is made

No game engine and no downloaded art. Every car, tree and tower is built in code when the page loads, the renderer is written directly on WebGL 2, and the eight tunes and all the sounds are synthesised.

```
node tools/build.mjs              # write index.html
node tools/balance.mjs 10         # let pretend drivers play whole runs, to check the difficulty
node tools/rounds.mjs             # the same for the day rounds
node tools/look.mjs out jade:.7   # take a picture of a place
node tools/ui.mjs out             # take a picture of every screen
node tools/play.mjs out keys      # play the page with real key events (or: touch)
```

Node 22 is enough; there is nothing to install. The last three tools need Chrome.

## Credits

Marigale is an original game: its own name, island, cars, people, roads, art and music. The synthesiser and a few helpers grew out of [Cinderlap](https://github.com/fredfesty/cinderlap).

The lettering uses [Bungee](https://github.com/djrrb/Bungee) and [Barlow Semi Condensed](https://github.com/jpt/barlow), both under the [SIL Open Font License 1.1](https://openfontlicense.org).
