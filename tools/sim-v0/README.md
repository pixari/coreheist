# sim-v0 (Phase 0 reference, throwaway)

The Python simulator used in Phase 0 to test and correct the rulebook (about 44,000 bot matches).
It is a reference only: the `simulator` change must reproduce its numbers in TypeScript on top of
`@coreheist/rules`, and then this folder is deleted.

- `sim.py`: rules v0 plus knobs (`ped_offset`, `first_turn_units`, `carrier_pen`, class table) and the role bot.
- `gen.py`, `genmany.py`: mirrored map generator with the three-routes check.
- `final.py`, `guard.py`: the runs behind the numbers in `docs/decisions.md`.

Reference result (rules v0.1, variant B, Guardian move 3, 400 matches per map): captures 46–67%,
draws 11–31% (map m1 fails the map gate), starting side 44–51%, classes 44–55%.

Run: `cd tools/sim-v0 && python3 guard.py` (Python 3.11+, standard library only).
