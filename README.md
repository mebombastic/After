# after. — studio website

*There's before. And then there's after.*

One-page, scroll-driven 3D site for the after. studio. No build step: `index.html` and `assets/`
are published as-is to GitHub Pages by `.github/workflows/pages.yml`.

Run locally: `python3 -m http.server` in this folder, then open http://localhost:8000.

## How it works

- A hang tag with the after. wordmark floats in a three.js scene (`assets/main.js`).
  As you scroll it flips: each flip shows the next project's mobile screenshot on its face.
- Each `<section data-scene>` sets the page colours (`data-bg`, `data-ink`); the colours,
  the giant word behind the tag (`.giant-word[data-for]`) and the floating shapes blend between scenes.
- Card poses per scene are in `posesDesktop` / `posesMobile` in `assets/main.js`.
- Without WebGL the page still works and shows the screenshots as plain images.

## Things to fill in

| What | Where |
| --- | --- |
| Studio email | `index.html`, the `contact-mail` link (href and text) — currently `hello@after.studio` |
| Project copy, years, links | the three `scene-project` sections in `index.html` |
| Santos link | `https://mebombastic.github.io/santos/` — change if it moves to its own domain |
| Screenshots | `assets/work/<name>-desk.jpg` (1440×900 view) and `<name>-mob.jpg` (390×844 view) |

## Adding a project

1. Add `assets/work/<name>-desk.jpg` and `<name>-mob.jpg`.
2. Copy a `scene-project` section in `index.html`, give it `data-scene="<name>"` and colours.
3. Add a `.giant-word` with `data-for="<name>"`.
4. In `assets/main.js`: add a pose to both pose tables (one more half-turn of `ry`), add the
   texture in `frontTexFor` / `backTexFor`, and a shape set in `buildShapes`.

## Files

- `assets/logo.svg`, `assets/logo-light.svg` — the wordmark, traced from the logo artwork
- `assets/vendor/three.module.min.js` — three.js r170
- `assets/fonts/` — Inter Tight (display) and Montserrat (text), self-hosted
