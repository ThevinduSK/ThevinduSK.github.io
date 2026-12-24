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
| `index.html`, `research.html`, `projects.html`, `leadership.html` | The pages in the menu. Contact details are at the end of Home |
| `radar.html`, `mesh.html`, `high-altitude.html` | The full results of each research project, linked from Research. The menu is repeated in all seven pages |
| `styles.css` | Layout, type and page colours |
| `js/app.js` | Scrolling, page changes, camera and scene colours |
| `js/relief.js` | Draws the relief (WebGL2) |
| `assets/relief/` | The data behind each scene, as images: one row per direction, one column per distance, stages stacked from top to bottom |
| `assets/stills/`, `assets/og.png` | Pictures of the scenes, for browsers without WebGL and for shared links |
| `assets/Thevindu_Kalubowila_CV.pdf` | The CV. Replace the file, keep the name |

A scene is a `<section class="stage">`. `data-set` picks the data, `data-layer` the stage, `data-tone` the colours and `data-cam` the view. The scene turns as the page scrolls (`SPIN` in `js/app.js`). To fill a photo box on Leadership, put `<img src="..." alt="...">` in place of its text.

## Commands

These need Node 20 and `npm install`; the site itself does not.

```bash
npm test             # links, menus, scenes and version number
npm run stamp        # after any change to CSS or JavaScript: gives returning visitors the new files
npm run stills       # after any change to a scene (needs Google Chrome)
npm run clearance    # lists what still needs approval (data-clear) or filling in (data-todo)
```

## Credits

City picture made with NVIDIA Sionna RT and its Munich scene, map data © OpenStreetMap contributors (ODbL). Special Gothic, SIL Open Font License, see `assets/fonts/LICENSES.txt`.
