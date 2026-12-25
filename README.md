# thevindusk.github.io

Personal site of Thevindu Kalubowila. Static HTML, CSS and JavaScript modules, served by GitHub Pages from the root of `main`. There is no build step: push and it is live.

## Look at it locally

```bash
python3 -m http.server 8000    # then open http://localhost:8000
```

Opening a page straight from the disk will not work, because browsers block JavaScript modules on `file://`.

## Where things are

| Path | What it is |
|---|---|
| `index.html`, `research.html`, `projects.html`, `leadership.html` | The pages in the menu. Contact details are at the end of Home and Leadership |
| `radar.html`, `mesh.html`, `high-altitude.html` | The full results of each research project, linked from Research. The menu is repeated in all seven pages |
| `styles.css` | Layout, type and colours |
| `js/app.js` | Scrolling, page changes, and how the colours and scenes follow the scroll |
| `js/relief.js` | Draws the scenes (WebGL2) |
| `assets/relief/` | The data behind each scene, as images: one row per direction, one column per distance, stages stacked from top to bottom |
| `assets/stills/`, `assets/og.png` | Pictures of the scenes for browsers without WebGL, and the picture for shared links |
| `assets/Thevindu_Kalubowila_CV.pdf` | The CV. Replace the file, keep the name |

## Changing things

**Colours.** Every section has a `data-tone`: `navy`, `marigold`, `haze`, `high`, `laterite` or `clay`. The page turns from one into the next as you scroll. A tone has a ground and a text colour, written both at the top of `styles.css` and in `TONES` in `js/app.js`; `npm test` checks that they match. `VIA` lists the colours that some pairs pass through on the way.

**Photos.** To add one to a part of Leadership, put this after the text of that part:

```html
<figure><img src="assets/images/leadership/workshop.webp" width="1600" height="1067" alt="What the photo shows" loading="lazy"><figcaption class="cap">Where and when it was.</figcaption></figure>
```

**Scenes.** A scene is a `<section class="stage">` or `<section class="tell">`. `data-set` picks the data, `data-layer` the stage and `data-cam` the view. The camera steps back as far as it must to keep clear of the words, at any window size. The scene turns as the page scrolls (`SPIN` in `js/app.js`).

## Commands

These need Node 20 and `npm install`; the site itself does not.

```bash
npm test             # links, menus, scenes, colours, unused files and the version number
npm run stamp        # after any change to CSS or JavaScript: gives returning visitors the new files
npm run stills       # after any change to a scene or the top of Home (needs Google Chrome)
npm run clearance    # lists the sections that still need someone's approval (data-clear)
```

## Credits

Typefaces: [Yaldevi](https://github.com/mooniak/yaldevi-font) and [Abhaya Libre](https://github.com/mooniak/abhaya-libre-font) by Mooniak, SIL Open Font License, see `assets/fonts/LICENSES.txt`. City picture made with NVIDIA Sionna RT and its Munich scene, map data © OpenStreetMap contributors (ODbL).
