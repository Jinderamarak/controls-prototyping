# controls-prototyping

Quickly mock up a physical interface (displays, buttons, rotary encoders, enclosure) and see it before building it. Later, make it interactive.

## Decisions

| Topic | Decision |
|---|---|
| Source of truth | One JavaScript file defines the hardware, the display content and later the behaviour |
| Editing | Code and 2D view side by side; dragging a part rewrites its values in the code |
| View | 2D front view first; optional 3D preview later |
| Platform | Static web app, no backend |
| Stack | React + TypeScript + Vite |
| Display | Real 1-bit pixel grid |
| Parts | Many displays and many controls in one enclosure |
| Syntax | Described in [SYNTAX.md](SYNTAX.md) |
| Units | Every length can carry its own unit; millimetres by default |
| Output | Save/load that one `.js` file |
| Agents | A local agent writes the file; a bridge it starts as an MCP server keeps the open page and the file on disk in step |

## What a project looks like

```js
// controls-prototyping v1
scene.enclosure({ width: "90mm", height: "50mm", radius: "4mm", color: "#222" });

const main = scene.display({
  x: "10mm", y: "10mm",
  diagonal: "0.96in", resolution: [128, 64],
  colors: "oled-blue",
});
const ok = scene.button({ x: "50mm", y: "15mm", shape: "round", size: "8mm", color: "red" });
const temp = scene.encoder({ x: "70mm", y: "25mm", size: "15mm", color: "#888" });

let target = 21;

main.draw((d) => {
  d.text(0, 0, "Living room", { font: "small" });
  d.line(0, 12, d.width - 1, 12);
  d.icon(4, 20, "mdi:thermometer", { size: 24 });
  d.text(34, 24, `${target}°C`, { font: "large" });
});

temp.onTurn((delta) => { target += delta; });
ok.onPress(() => { target = 21; });
```

The language is described in [SYNTAX.md](SYNTAX.md). In short:

- Parts are placed in physical units, display content in pixels.
- Lengths are strings with a unit; a bare number means millimetres.
- A display's content is drawn in one callback, which runs again after each event.
- Icons are Material Design Icons under ESPHome's `mdi:` names, and drawing methods stay close to ESPHome's, so mockups carry over to a device config more easily.

## MVP

**Enclosure**
- Rectangle with width, height, corner radius and colour

**Display**
- Diagonal and resolution. Aspect ratio follows from the resolution (assuming square pixels), so it is not a separate setting
- Foreground and background colour, with presets: blue OLED, white OLED, yellow OLED, black-on-white e-ink, green LCD
- Size presets for common panels, e.g. 0.96" 128x64
- Text, lines, rectangles, circles, pixels and icons

**Controls**
- Button and rotary encoder
- Shape (round, rectangle with corner radius), size and colour of the surface you touch

**Editor**
- Code editor with completion for the API, and a preview that updates as you type
- Errors shown at the line; the last good picture stays visible
- An "Add" menu inserts a line of code for a new part
- Select, drag, resize and delete in the view; exact values in a side panel. All of it edits the code
- Snap to grid, align and centre helpers; zoom and pan
- Unit choice per value in the side panel, plus a default unit for rulers and measurements
- One undo history, because every change is a code change

**Saving**
- Autosave in the browser, plus export/import of the `.js` file

## Not in the MVP

- Interactions, 3D view
- True-size view (monitor calibration)
- Image, share-link and CAD export
- Greyscale or colour displays, other controls (slider, switch, LED), non-rectangular enclosures

## How dragging edits the code

This is the riskiest part, so it gets a prototype early.

- The code is parsed, and each part is linked to the call that created it.
- A drag replaces only the changed values in that call. Formatting, comments and everything else stay untouched.
- The value keeps the unit it was written in: moving `"0.5in"` gives another value in inches.
- Values that are not plain literals (`x: margin * 2`), and parts created by a call that runs more than once (a loop or function), are locked in the view and marked "edited in code".
- While dragging, only the preview moves; the code is changed once on release.

## Technical shape

- **Flow:** code → run → scene (enclosure, parts, framebuffers) → view. The scene is always derived and never saved.
- **Lengths:** converted to millimetres when the scene is built; the original text and unit remain in the code.
- **Panel:** SVG in millimetre units.
- **3D view:** three.js, loaded when it is first opened. It is built from the same scene; the enclosure and controls have an optional `depth`, which only this view uses.
- **Display:** 1-bit framebuffer, drawn as an SVG path of its lit pixels, so it stays sharp when a pixel is not a whole number of screen pixels.
- **Fonts and icons:** bitmap fonts in a few sizes, so text stays sharp; icons are turned from vector into 1-bit at the requested size and loaded on demand.
- **Running code:** in a Web Worker that is stopped on timeout, so an endless loop cannot freeze the editor. A shared project file is somebody else's code, so it must be isolated from the page, saved projects and the network. In Try mode the worker stays alive between events and has to answer regular checks.
- **Format version:** a comment at the top of the file (`// controls-prototyping v1`), so old files can be recognised.

## Milestones

1. **Code to panel:** code editor, isolated runner, units, enclosure and parts drawn to scale
2. **Code round trip:** drag a part and have its values rewritten; locked parts
3. **Display:** pixel grid, colour presets, text, shapes and icons
4. **Editor comfort:** side panel, add/resize/delete, snapping, align, zoom, code completion, autosave, export/import. *MVP complete*
5. **Interactions:** Try mode, in which buttons can be clicked and encoders turned with the scroll wheel or by dragging; events, timers, state
6. **3D preview:** parts can be selected but not dragged, generated from the same scene, with an optional depth of the enclosure and controls
7. **Agent bridge:** an agent writes the scene file and the user moves parts in the page, which writes back to the same file
8. **Texts and notes:** text printed on the enclosure, and notes that only show while editing, for example to keep an area free

## Agent bridge

An agent writes setup and behaviour, and the user then places the parts by hand. The app stays a static page, so the agent starts a small local program, the bridge, as an MCP server.

- The scene stays a `.js` file on disk. The agent edits it with its own file tools; the bridge watches the file and sends changes to the page, and writes the page's changes back.
- Tools: `scene_guide` (this language), `open_scene` (link a file; returns the page's link) and `check_scene` (the problems the page found in the file as it is on disk).
- The page connects to `ws://127.0.0.1`, port 4747 or the next free one. It is opened with `#bridge=<port>:<token>`; the bridge accepts only the app's origin and that token, because any website could try the port.
- The port is open from the first `open_scene` until the agent's session ends. Each session has a new token, so a new link.
- When the page and the disk change at once, the disk wins; the page says so, and undo brings its change back.
- Distributed as one bundled JavaScript file for Node 20 or newer, meant for npm and `npx`.
- The hosted page is on HTTPS, so browsers ask for local network access before it reaches `127.0.0.1`, or refuse it. The page explains this in a fullscreen popup before it connects, and says how to allow it when it is blocked. The bridge tells the agent the same, so that it asks the user instead of pasting the scene into the page.
- Later: a screenshot tool.

## Open questions

Each has a default, so none blocks milestone 1.

| Question | Default |
|---|---|
| Should the pixel gaps or OLED glow be imitated? | No, flat pixels |
| Which characters must the fonts cover? Czech diacritics? | Latin including Czech |
| Is generating ESPHome config a long-term goal? | No, only keep names compatible |
| Where is it hosted? | Run locally until the MVP is done |
