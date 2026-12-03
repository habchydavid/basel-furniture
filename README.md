# Habchi Express – 3D scroll-story website

Furniture moving and kitchen installation, Ettingen near Basel. One pinned Three.js scene driven by scroll (GSAP ScrollTrigger), followed by normal content sections. German (default, Swiss "ss"), English, French.

## Run the preview
ES modules need a web server (opening `index.html` as a file will not work):

```
cd habchi-express
node server.mjs 8080      # then open http://localhost:8080/
# or: python3 -m http.server 8080
```
Everything (Three.js r160, GSAP 3.12) is vendored in `assets/vendor/` – no build step. Only the Manrope font comes from Google Fonts (falls back to system sans).

QA switches: `?webgl=off` forces the no-WebGL fallback, `?lang=fr` picks a language. Reduced motion follows the OS/browser setting.

## Edit text
All text is in **`js/content.js`**: `CONFIG` (WhatsApp number, brand, service ids, legal links) and `CONTENT.de / en / fr`. Anything in `[square brackets]` is a placeholder to replace: address, opening days and hours, about text, Impressum/Datenschutz links (`CONFIG.impressumHref`, `CONFIG.datenschutzHref`). No prices, reviews or invented facts are included.

## Asset slots (`assets/manifest.js`)
Drop the file at the path below, or change the path in `manifest.js`. Missing file = placeholder stays; nothing else to change.

| Slot | Default path | Used for |
|---|---|---|
| `brand-logo` | `assets/images/brand-logo.svg` (or change ext) | Header + footer. Text logo until supplied |
| `hero-poster` | `assets/images/hero-poster.svg` | No-WebGL poster (a placeholder ships) |
| `service-local-moves` … `service-kitchen-installation` (5) | `assets/images/<slot>.jpg` | Service row images |
| `lift-feature-media` | `assets/images/lift-feature-media.jpg` | Furniture lift section |
| `kitchen-feature-media` | `assets/images/kitchen-feature-media.jpg` | Kitchen section |
| `kitchen-before-after` | set `KITCHEN_BEFORE_AFTER.before/after` | Slider; appears only when **both** are set |
| `gallery-photos` | fill `GALLERY_PHOTOS` with `{src, alt}` | Real photos only; empty list hides the section |
| `about-photo` | `assets/images/about-photo.jpg` | Optional; section hides it if missing |

### 3D models (GLB, in `assets/models/`)
`van-model`, `furniture-lift-model`, `moving-box-model`, `sofa-model`, `kitchen-module-set`, `house-model`.

One loader (`loadSlot` in `js/scene.js`) tries the GLB first and falls back to the placeholder group of the same name. The GLB is auto-scaled to the placeholder's size and sat on the ground; check orientation:
- **Van**: faces **+X**, origin at ground centre, left side (-Z) is the loading side.
- **Boxes**: one model reused for all boxes. **Sofa**: reused in both homes (the plastic wrap is added by the scene).
- **House**: reused for both homes. Name the roof node `roof` so it can lift off; open-top upper floor needed for the story.
- **Lift**: animation uses nodes named `mast` (pivot at base, points +Y), `upper` (sliding rail), `outrigger0..3`, `platform` (origin at deck top). Without them the model stays static.
- **Kitchen set**: name groups `base_cabinets`, `countertop`, `wall_cabinets`, `sink`, `hob`, `appliances`, modelled relative to the house centre against its back wall. Without these names it animates as one piece.
Camera framing and scroll timing live in `KF` (camera keyframes) and `update(p)` in `scene.js` and stay unchanged when models are swapped.

## How it works
`update(p)` is a pure function of scroll progress, so reverse scrolling is exact. Beats: hero 0–0.15, packing 0.15–0.35, van + lift 0.35–0.55, drive 0.55–0.70, kitchen 0.70–0.90, final 0.90–1.0. Scroll length is 8 viewport heights on desktop, 5 on phones. Reduced motion shows five rendered still states with captions; no WebGL shows the poster plus captions. A screen-reader description of the whole transformation is always in the page.
The form never sends data: it builds a message in the current language and opens `https://wa.me/41763493488?text=…`.
