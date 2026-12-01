# Mist Bloom — project website spec

Static, English, single-page artist/project site for **Mist Bloom**, an interactive fog-screen installation by **DENG Qi** and **JIANG Nijia** (Creative Media BAS, City University of Hong Kong, 2026). Must work by opening via any static server (GitHub Pages / Netlify), no build step, **no runtime network dependencies** (no CDNs, no Google Fonts — visitors may be in mainland China).

## Files to create

```
index.html
css/style.css
js/particles.js     # hero particle system (WebGL2 points, Canvas2D fallback)
js/main.js          # nav, reveal-on-scroll, lightbox, video, etc.
README.md           # how to preview locally + deploy to GitHub Pages / Netlify; where to edit text
```

Already present (do not rename/move; you may read them):

- `assets/img/flower.png` — 480×670 RGBA cutout of the pink/lilac hyacinth from the installation (transparent background). **Particle source.**
- `assets/img/artists/deng-qi.jpg`, `jiang-nijia.jpg` (899×1200 portraits)
- `assets/img/process/p01-…p14-*.jpg` (see table below)
- `assets/img/gallery/visitor-01.jpg … visitor-19.jpg` (mostly 1200×1600 portrait, visitor-19 is 900×1600)
- `assets/video/mist-bloom.mp4` (1920×1080, 1:52, with audio, 38 MB), `assets/video/poster.jpg` (frame of the bloom on the fog screen), `assets/video/loop-fog.mp4` (12 s muted 1280px loop of the projection on mist — use as ambient background)
- `assets/docs/mist-bloom-proposal.pdf`, `assets/docs/mist-bloom-final-presentation.pdf`, `assets/docs/references.pdf`
- `assets/fonts/archivo-black-latin-400-normal.woff2`, `inter-latin-{300,400,500}-normal.woff2`, `jetbrains-mono-latin-400-normal.woff2` — use via `@font-face` with `font-display: swap`.

## Visual direction

Black, quiet, gallery-like. References: sharonazagi.com (minimal works list: year · title · materials · one paragraph), lubowskidesign.com (dark, "Selected works" grid with mono meta like `2026 · TouchDesigner`), nicolaplant.co.uk (artist bio + works).

- Background `#050505`, text `#e8e6e3`, muted `#8a8a8a`, hairlines `rgba(255,255,255,.12)`. Single accent: soft lilac `#c9a7ff` (from the flower), used sparingly (hover, active nav, focus ring).
- Type: Archivo Black for the wordmark and big section titles (uppercase, tight tracking); Inter 300/400 for body (17–18px, line-height 1.6, max ~62ch); JetBrains Mono 12–13px uppercase letter-spaced for meta/labels/dates/section numbers (`01 — ARTWORK`).
- Generous whitespace, thin rules between sections, no cards with shadows, no gradients except subtle mist/vignette. Images slightly desaturated at rest (`filter: grayscale(.25) brightness(.9)`), full colour on hover.
- Subtle fixed film-grain/noise overlay (CSS, very low opacity) is welcome.
- Fully responsive (360px phones → 1920px desktop). Accessible: semantic landmarks, alt text, keyboard-focusable lightbox, visible focus, `prefers-reduced-motion` respected.

## Layout / sections (in order)

Fixed minimal top bar: left `MIST BLOOM` (small, Archivo Black), right nav links `Artwork  Process  Gallery  Artists  Slides  References` (mono, small). Transparent over hero, gets a `rgba(5,5,5,.8)` + backdrop-blur background after the hero. Mobile: hamburger → full-screen black overlay menu. Smooth scroll to anchors.

### 0. Hero — "open your hands" particle sequence (the centrepiece)

Concept: in the installation, raising **two open hands** makes the flower dissolve, and a fist makes it **re-assemble**. The homepage re-enacts this with scrolling.

- Hero section is ~350vh tall with a `position: sticky` full-viewport stage containing a full-screen canvas. Scroll progress `p ∈ [0,1]` across the section drives the animation (smoothed/lerped so it feels fluid, not steppy).
- Particles: sample `assets/img/flower.png` (alpha > ~0.35) into N points with their pixel colours. N ≈ 16000 desktop, ≈ 7000 on small/low-power screens (use `devicePixelRatio`, viewport width, `navigator.hardwareConcurrency` heuristics). Flower is centred, height ≈ 70vh.
- Target B: the wordmark **MIST BLOOM** rendered in Archivo Black (wait for `document.fonts.load`) to an offscreen canvas, sampled into the same N points (reuse points randomly if fewer samples). Width ≈ 80vw desktop, two lines (`MIST` / `BLOOM`) on portrait mobile. Colour: near-white with a hint of lilac, with slight per-particle variation.
- Timeline:
  - `p 0 → 0.12`: intact flower, gently "breathing" — tiny per-particle drift via noise, like light on mist. Two thin-line SVG open-palm icons sit left and right of the flower with mono caption `SCROLL — OPEN YOUR HANDS`. As p increases these hands slide outward/apart and fade (the gesture of opening hands).
  - `p 0.12 → 0.50`: **disperse** — particles explode outward from the centre and get carried by curl-noise turbulence into a drifting mist cloud filling the screen; size slightly increases, alpha drops, colour cools toward grey-lilac. Should look like fog, not confetti.
  - `p 0.50 → 0.85`: **re-assemble** — particles flow (eased, staggered per particle so it ripples in) into the MIST BLOOM wordmark.
  - `p 0.85 → 1`: wordmark holds with micro-shimmer; below it fade in mono line `AN INTERACTIVE FOG-SCREEN INSTALLATION` and `DENG QI & JIANG NIJIA — 2026`, plus a small `↓` cue.
  - Scrolling back up reverses everything smoothly (the animation is a pure function of smoothed p + time for noise).
- Mouse/touch: particles within ~120px of the pointer are pushed away with a spring back (like a hand touching the fog screen). Works in every phase.
- Rendering: WebGL2 `gl.POINTS` with additive blending, round soft-edged sprites (gl_PointCoord falloff), per-particle position computed in the vertex shader from attributes (flower pos, text pos, random seed, colour) + uniforms (progress, time, pointer, resolution) — so the CPU does not loop over particles each frame. Pointer repulsion can be done in the shader too. If WebGL2 unavailable, fall back to Canvas2D with fewer particles (~4000).
- Handle resize (re-sample targets, debounce), DPR cap at 2, pause the RAF loop when the hero is offscreen (IntersectionObserver) and when the tab is hidden.
- `prefers-reduced-motion: reduce`: no particle animation; show the static flower image (flower.png) and the static wordmark + subtitle, section height 100vh.
- A very faint radial vignette/mist glow behind the canvas.

### 1. Artwork (`#artwork`) — `01 — ARTWORK`

- Big title `MIST BLOOM`, mono meta row: `2026 · INTERACTIVE INSTALLATION · TOUCHDESIGNER · FOG SCREEN · PROJECTION · WEBCAM`.
- Main video: `<video controls playsinline preload="metadata" poster="assets/video/poster.jpg">` with `mist-bloom.mp4`, full-bleed-ish (max 1400px), 16:9.
- Intro text (two columns on desktop: left "About", right "How it works"):

  **About.** *Mist Bloom* is an interactive installation in which a flower made of light blooms on a curtain of mist. A projector casts a TouchDesigner-generated hyacinth onto a thin fog screen in front of a black backdrop; a webcam reads the visitor's hands, letting them grow the plant, scatter it into drifting particles and call it back into full bloom. The flower is visible and seemingly within reach, yet it cannot be held — when a hand passes through the screen the image breaks apart in the vapour and slowly gathers itself again. The work plays with that boundary between the tangible and the virtual, and with the brief, fragile life of things that bloom.

  **How it works.** A fog machine produces a laminar sheet of water mist that acts as a semi-transparent projection surface. A webcam tracks hand gestures, and a TouchDesigner network maps them to the growth, dispersal and re-assembly of a particle-based flower, which a projector throws onto the mist. Visitors can also reach into the fog and touch the image directly.

- Gesture guide — 4 steps in a row (2×2 on tablet, stacked on mobile), each with a minimal inline SVG line icon (hands) + mono `STEP 1` label:
  1. **Raise one open hand** — Raise one hand and open your palm. The plant begins to grow.
  2. **Raise the other open hand** — Keep the first hand open and raise your other hand open. The plant disappears.
  3. **Make one hand a fist** — Clench one hand into a fist while keeping the other open. The plant restores to full bloom.
  4. **Make both hands fists** — Clench both hands into fists. The flower returns to an un-budded state.
- Setup list (mono, small): `TouchDesigner — real-time particle flower` / `Webcam — hand gesture tracking` / `Projector` / `Fog screen (water mist)` / `Black backdrop`.

### 2. Production schedule (`#process`) — `02 — PROCESS`

Vertical timeline (date in mono on the left, image + caption on the right; on desktop alternate image sizes for rhythm, not a boring grid). Click image → lightbox. Entries:

| file | date | title | caption |
|---|---|---|---|
| p01-10-26.jpg | 26 Oct | First particle flower | Early TouchDesigner experiments turning a flower into point-cloud particles. |
| p02-10-27.jpg | 27 Oct | Concept diagram | Projector above, water-mist screen, TouchDesigner flower and humidifier — the first layout of the installation. |
| p03-11-05.jpg | 5 Nov | Growth network | Building the TouchDesigner network that drives the hyacinth's growth. |
| p04-11-09-site-test.jpg | 9 Nov | Site survey | Testing the exhibition corridor for space, light and power. |
| p05-11-09-materials.jpg | 9 Nov | Materials | Choosing boards and boxes for the plinth and enclosure. |
| p06-11-09-fog-screen-test.jpg | 9 Nov | Fog screen test | First run of the fog machine to check how stable the mist sheet is. |
| p07-11-09-fog-screen-measure.jpg | 9 Nov | Measuring | Measuring the fog machine to plan the enclosure. |
| p08-11-12.jpg | 12 Nov | First projection on mist | The flower appears on the fog for the first time. |
| p09-11-13.jpg | 13 Nov | Enclosure sketch | Planning the dimensions of the black enclosure. |
| p10-11-16.jpg | 16 Nov | Building the plinth | Assembling the white plinth that houses the equipment. |
| p11-11-18.jpg | 18 Nov | On site | Fog machine mounted on the plinth in the exhibition space. |
| p12-11-18-lights-on.jpg | 18 Nov | Projection test | Testing colour and brightness of the flower in the mist. |
| p13-11-23.jpg | 23 Nov | Calibration | Aligning projector, webcam and laptop for gesture control. |
| p14-11-25.jpg | 25 Nov | Final installation | The finished enclosure with projector, black backdrop and gesture guide. |

### 3. Visitor gallery (`#gallery`) — `03 — VISITOR GALLERY`

Short line: "Visitors reaching into the mist at the exhibition." Masonry-style CSS columns (3 desktop / 2 tablet / 2 phone) of visitor-01…19, `loading="lazy"`, `decoding="async"`, explicit width/height attributes to avoid layout shift. Click → lightbox with prev/next (arrow keys, swipe on touch, Esc to close, focus trap).

### 4. Artists (`#artists`) — `04 — ARTISTS`

Two columns: portrait (4:5 crop via object-fit), name in Archivo Black, mono `CREATIVE MEDIA (BAS) · CITY UNIVERSITY OF HONG KONG`, emails as mailto links:

- **DENG Qi** — School: q.deng@my.cityu.edu.hk · Personal: m13641406908@163.com
- **JIANG Nijia** — School: nijijiang2-c@my.cityu.edu.hk · Personal: ttunguskafish97@gmail.com

Add a one-line placeholder bio for each wrapped in an HTML comment `<!-- TODO: bio -->` — do not invent biographical facts; leave the visible bio out.

### 5. Slides (`#slides`) — `05 — SLIDES`

Two large link rows (hover: lilac arrow slides right):
- `Proposal` → online https://khsj.cn/2jv4qkdo9ohclxj · PDF `assets/docs/mist-bloom-proposal.pdf` (24 MB)
- `Final presentation` → online https://khsj.cn/96qgqoxiraztw4q · PDF `assets/docs/mist-bloom-final-presentation.pdf` (25 MB)
External links `target="_blank" rel="noopener"`.

### 6. References (`#references`) — `06 — REFERENCES & AI STATEMENT`

APA list (deduplicate — the source repeats one entry):
- Biersteker, T., & Amp.Amsterdam. (2016, July 7). *Periscopista* [Video]. Vimeo. https://vimeo.com/173683777
- HazeDisplay. (2026, April 13). *Darth Vader Star Wars hologram projected on a HazeDisplay fog machine* [Video]. YouTube. https://youtube.com/shorts/67rbL250wHY
- HazeDisplay. (2026, April 13). *Dancing cat hologram projected onto a HazeDisplay fog machine* [Video]. YouTube. https://youtube.com/shorts/xe5jJs-Ux9E
- HazeDisplay. (2025, June 20). *Interactive cyberpunk holograms projected on a fog machine* [Video]. YouTube. https://www.youtube.com/shorts/Q3rG4C1Kq_4
- HazeDisplay. (2026, March 13). *Hatsune Miku dancing hologram projected on a HazeDisplay fog machine* [Video]. YouTube.

AI statement (boxed, mono label `AI STATEMENT`): "Website beautification is assisted by AI for production."

### Footer

`MIST BLOOM` · `© 2026 DENG Qi & JIANG Nijia` · `City University of Hong Kong — School of Creative Media` · back-to-top link.

## Behaviour details

- Sections fade/slide up subtly on enter (IntersectionObserver, CSS transitions; disabled under reduced motion).
- Active nav link highlights the current section.
- `loop-fog.mp4`: muted autoplay loop, low opacity (~0.25), behind the Artwork section title area, `playsinline`, paused when offscreen.
- Meta: title, description, Open Graph (`og:image` = `assets/video/poster.jpg`), theme-color `#050505`, an inline SVG favicon (small lilac dot/flower).
- No frameworks, no build tools, vanilla ES modules. Keep JS readable and commented where non-obvious. Everything relative-path so it works under a GitHub Pages sub-path.

## Done when

- `python3 -m http.server` in this folder serves a working site with no console errors and no 404s.
- Hero sequence flower → mist → MIST BLOOM works forwards and backwards, pointer repulsion works, ~60 fps on a normal laptop.
- All 14 process images, 19 gallery images, 2 portraits, video, PDFs load; lightbox works with keyboard.
- Looks right at 390px and 1440px widths.
