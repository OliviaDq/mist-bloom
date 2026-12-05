# Mist Bloom — Project Website

Static artist and exhibition website for **Mist Bloom** (SM3805, School of Creative Media, City University of Hong Kong, 2026) by **DENG Qi** and **JIANG Nijia**.

Built with zero build tools and zero runtime external network dependencies (self-hosted fonts and local media), so it deploys cleanly anywhere including GitHub Pages and Netlify.

## Preview locally

```bash
python3 -m http.server 8000
```

Then open `http://localhost:8000` in a modern browser.

## Deploy

### GitHub Pages
1. Push the contents of this folder to a GitHub repository.
2. Open **Settings → Pages → Build and deployment**, set **Source** to **Deploy from a branch** (`main`, `/ (root)`).
3. All paths are relative, so it works on both user/org sites and `/repo-name/` project sub-paths.

> Note: `assets/video/mist-bloom.mp4` is 38 MB and the two slide PDFs are ~24–25 MB each. All stay well below GitHub's 100 MB per-file limit, though Netlify Drop / Cloudflare Pages also work cleanly with a single folder drag-and-drop.

### Netlify
Drag this entire directory onto [app.netlify.com/drop](https://app.netlify.com/drop), or connect the Git repository with an empty build command and publish directory `.`.

## Structure & where to edit

- `index.html` — All copy, exhibition metadata, 5-combination gesture guide, 14 production schedule entries, 19 visitor gallery images, artist profiles (`<!-- TODO: bio -->` placeholders ready for bios), slides links, references, and AI statement.
- `css/style.css` — Palette tokens (`:root`), typography (`Archivo Black`, `Inter`, `JetBrains Mono`), hero theatre styling, and flat editorial layout.
- `js/particles.js` — WebGL2 scroll-driven hero particle choreography (real hyacinth `assets/img/flower.png` → curl-noise mist dispersal → `MIST BLOOM` wordmark reassembly, pointer mist repulsion, Canvas2D fallback, reduced-motion handling).
- `js/main.js` — Header transition, active nav tracking, mobile menu, scroll reveals, offscreen-paused ambient video, and keyboard/swipe lightbox.
- `assets/` — Self-hosted fonts, converted web-ready JPEG/PNG imagery, compressed exhibition MP4 videos, and slide/reference PDFs.
