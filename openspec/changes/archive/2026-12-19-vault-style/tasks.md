## 1. Structure

- [x] 1.1 `Theme` interface; `render.ts` draws only through it; shared geometries and materials
- [x] 1.2 Unit test: a turn redrawn many times does not create new materials or geometries

## 2. Look

- [x] 2.1 Vault theme: tiles, pieces, cores, holographic marks, fog, night
- [x] 2.2 One shadow light, painted light pools; bloom through the WebGPU render pipeline, lighter on small screens

## 3. Check

- [x] 3.1 `pnpm check`, e2e (desktop, phone, online); screenshots of a real match, desktop and phone
- [x] 3.2 The owner plays and says if the board reads well (own/enemy, walls/crates, fog) (owner, 2026-12-19: "Per ora nulla da dire, funziona")
