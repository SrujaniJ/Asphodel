# 0003. Stage 1 hides its message in a chosen bit plane and channel

**Date:** 2026-11-03
**Files touched:** `src/puzzles/lsb.mjs`, `test/lsb.test.mjs`, `test/build.test.mjs`, `content/secrets.example.json`, `content/stages.json`, `docs/02-experience-design.md`, `docs/03-architecture.md`, `docs/05-test-plan.md`, `CLAUDE.md`

## What changed

Stage 1 used to hide its message in the lowest bit of every red, green and blue value. That is the most common layout there is, and `zsteg` finds it in seconds without the player thinking at all.

The generator can now hide the message in any single bit position (a "bit plane", 0 to 7) of any chosen colour channels. Two new optional fields in `secrets.json` control it:

- `bit`: which bit plane, 0 is the lowest. Default 0.
- `channels`: which colours carry the message and in what order, such as `"b"` or `"rgb"`. Default `"rgb"`.

The sample secrets now use blue, bit 2. The stage 0 sample plaintext carries the clue ("look only at the blue, two steps above the floor"), so the player learns where to look by solving the previous stage.

## Why

The difficulty target is now at least a weekend for a skilled player (decision D7). Stage 1 needed to take thought, not one command.

A lone higher bit plane should beat the obvious tool: as far as we know, `zsteg -a` tries the lowest 1, 2, 3 and so on bits together, not a single higher bit by itself. This has not been confirmed with zsteg yet (see "How to check it"). The stage stays fair, because standard tools can still read it once the player knows the plane and channel: CyberChef "Extract LSB" has a colour and a bit setting, and StegSolve "Data Extract" has a checkbox for every bit of every channel.

Alternatives considered:

- **Encrypting or encoding the hidden text.** That would stack a second technique into an early stage, which the design rules save for stages 4 and 5.
- **Changing the pixel order.** zsteg already tries column order, so it adds little.

## How it works

- `parseOptions({ bit, channels })` checks the settings and turns the channel letters into positions inside a pixel (red 0, green 1, blue 2). Anything invalid throws a clear error, and `generate` adds the stage id to it.
- `embed(png, message, options)` walks the pixels left to right, top to bottom. For each chosen channel it clears the chosen bit with a mask (`1 << bit`) and writes one message bit there. Bytes go most significant bit first and end with a zero byte, as before.
- `extract(png, options)` does the reverse. Tests use it, and it works the same way the player's tool does.
- With no options, both functions behave exactly as before, so the default layout still works for any later stage that wants it.

A higher plane changes a colour value by more than 1 (bit 2 changes it by 4 out of 255). The cover image is grainy, with random noise of up to 24, so the change still does not show.

## How to check it

```bash
npm test
```

New tests: a higher plane round trips through a real PNG file, only the chosen bit of the chosen channel changes, default LSB settings do not reveal the message, channel order matters, bad settings are rejected, and a bad `bit` in the secrets file stops the build with the stage named.

I also built the sample site and decoded `signal.png` with a separate Python script that reads the PNG with only the standard library and shares no code with ours. It found the message in blue bit 2 and nowhere else among the other channel and plane combinations it tried.

Still to do by hand before launch (test plan): recover the message with CyberChef and StegSolve, and confirm `zsteg -a` misses it.

## How to explain it in an interview

Every colour value in an image is 8 bits, and each bit position across the image is a "bit plane". Classic steganography uses the lowest plane, which every tool checks first. I made the plane and channel configurable and put the message in one higher plane of one colour, with the clue to find it hidden in the previous stage. That defeats automated scanners but stays solvable with standard tools once you read the clue.
