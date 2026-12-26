# Gyro Skater Thirteen

▶ Live: https://thirteenhere.github.io/GyroSkaterV2/

3D longboard downhill on a wet coastal road, in an anime-painted style.

## Run it
- **Easiest:** open `GyroSkaterThirteen.html` (single file, works offline, no server).
- **Project folder:** `index.html` + `js/` needs a web server (GitHub Pages, or `python3 -m http.server`).

## Controls
| Action | Keyboard | Phone |
|---|---|---|
| Steer | ← → / A D | ◀ ▶, drag, or tilt (turn Tilt on in the menu) |
| Speed up | ↑ / W | ▲ |
| Slide in corners | hold Space | hold SLIDE, or swipe down |
| Jump | J | JUMP, tap, or swipe up |
| Pause | P / Esc | pause button |

## Scoring
Pass Ren +250 · slide through bends (longer = more) · close pass on a car +50 · star +25.

## Code
`js/sky.js` painted clouds · `js/world.js` road, reflections, scenery · `js/actors.js` skater, cars ·
`js/audio.js` generated sound · `js/main.js` game, camera, HUD.
The first ~430 m are scripted (`SCRIPT` in world.js, `EVENTS` in main.js); after that it is endless.

Three.js r160 (MIT, bundled). Font: Archivo Black (SIL OFL).

Made with ❤️ by Thirtéèn
