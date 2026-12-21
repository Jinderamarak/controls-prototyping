# Scene language

How a controls-sim project file is written. For what the app does and why, see [IDEA.md](IDEA.md).

```js
// controls-sim v1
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

## File

- A project is one plain JavaScript file.
- The first line is the version comment, `// controls-sim v1`.
- `scene` is provided; there is nothing to import, and imports are not available.
- Variables, functions, loops and conditions all work. [Parts made in a loop](#what-the-view-can-edit) cannot be dragged, though.

| Method | Creates |
|---|---|
| `scene.enclosure({...})` | The enclosure. Exactly one per file |
| `scene.display({...})` | A display |
| `scene.button({...})` | A button |
| `scene.encoder({...})` | A rotary encoder |
| `scene.text({...})` | Text printed on the enclosure |
| `scene.note({...})` | A note, shown only while editing |

Each takes one object with named properties. Displays, buttons and encoders are returned, so the file can draw on them or listen to them. Texts and notes return nothing.

## Lengths

| Written | Meaning |
|---|---|
| `"10mm"`, `"1cm"`, `"0.5in"`, `"500mil"` | A number and a unit. `"10 mm"` works too |
| `10` | Millimetres |

Calculate with plain numbers, which are millimetres:

```js
const margin = 5;
scene.button({ x: margin * 2, y: margin, size: 8 });
```

A string cannot be calculated with: `"10mm" + 5` gives `"10mm5"`, which is reported as an invalid length.

## Positions

- The origin is the top-left corner of the enclosure; `x` goes right, `y` goes down.
- For buttons, encoders and notes, `x`, `y` is the **centre**. For texts too, unless `align` says otherwise.
- For displays, `x`, `y` is the **top-left corner of the active area**, without the bezel.
- When displays and controls overlap, the one created later is on top. Texts are printed on the surface, so they are always under them.

## Parts

Colours are any CSS colour: `"red"`, `"#222"`, `"rgb(20 20 20)"`.

### Enclosure

| Property | Type | Default |
|---|---|---|
| `width`, `height` | length | required |
| `radius` | length | `0` |
| `depth` | length from front to back, for the 3D view | `20` |
| `color` | colour | `"#222"` |

### Display

| Property | Type | Default |
|---|---|---|
| `x`, `y` | length | required |
| `preset` | panel name | none |
| `diagonal` | length | required without `preset` |
| `resolution` | `[width, height]` in pixels, at most 2048 each | required without `preset` |
| `colors` | colour preset or `{ fg, bg }` | from `preset`, otherwise `"oled-white"` |
| `bezel` | length, the same on all sides | `0` |

The physical width and height follow from `diagonal` and `resolution`, assuming square pixels.

A panel preset fills in `diagonal`, `resolution` and `colors`. Anything written next to it wins:

```js
scene.display({ x: "10mm", y: "10mm", preset: "oled-0.96", colors: "oled-yellow" });
```

| Panel preset | Diagonal | Resolution | Colours |
|---|---|---|---|
| `"oled-0.91"` | 0.91in | 128 x 32 | `"oled-white"` |
| `"oled-0.96"` | 0.96in | 128 x 64 | `"oled-blue"` |
| `"oled-1.3"` | 1.3in | 128 x 64 | `"oled-white"` |
| `"eink-2.13"` | 2.13in | 250 x 122 | `"eink"` |
| `"eink-2.9"` | 2.9in | 296 x 128 | `"eink"` |

Colour presets: `"oled-blue"`, `"oled-white"`, `"oled-yellow"`, `"eink"` (black on white), `"lcd-green"`. Own colours are written as `{ fg: "#fff", bg: "#004" }`.

### Button and encoder

The properties describe the surface you touch.

| Property | Type | Default |
|---|---|---|
| `x`, `y` | length | required |
| `shape` | `"round"` or `"rect"` | `"round"` |
| `size` | length, the diameter | required when round |
| `width`, `height` | length | required when rectangular |
| `radius` | length, rectangular only | `0` |
| `depth` | how far it stands out, for the 3D view; can be `0` | `2` for a button, `12` for an encoder |
| `color` | colour | `"#888"` |
| `steps` | steps per turn, encoder only | `20` |

```js
scene.button({ x: "50mm", y: "15mm", shape: "rect", width: "12mm", height: "6mm", radius: "1mm" });
```

### Text

One line printed flat on the enclosure, such as a label under a button.

| Property | Type | Default |
|---|---|---|
| `x`, `y` | length; `y` is the middle of the capitals | required |
| `text` | string, one line of at most 200 characters | required |
| `height` | length, the height of a capital letter | required |
| `align` | `"left"`, `"center"`, `"right"`: which part of the text is at `x` | `"center"` |
| `font` | `"sans"`, `"serif"`, `"mono"` | `"sans"` |
| `color` | colour | `"#fff"` |

```js
scene.text({ x: "50mm", y: "22mm", text: "OK", height: "2.5mm" });
```

The fonts are those of the computer, so the width can differ a little elsewhere.

### Note

A remark for whoever edits the panel, such as an area to keep free. It is not part of the device: only Edit mode shows it, it may lie outside the enclosure, and nothing is reported when a part overlaps it.

| Property | Type | Default |
|---|---|---|
| `x`, `y` | length | required |
| `text` | string; `\n` starts a new line | `""` |
| `shape` | `"point"`, `"round"` or `"rect"` | `"point"` |
| `size` | length, the diameter | required when round |
| `width`, `height` | length | required when rectangular |
| `radius` | length, rectangular only | `0` |
| `color` | colour | `"red"` |

```js
scene.note({ x: "70mm", y: "40mm", shape: "rect", width: "20mm", height: "10mm", text: "Battery" });
```

## Drawing on a display

`display.draw(callback)` describes the whole screen. The callback gets a drawing object, `d` here.

- It runs once the whole file has run, always on a cleared screen. In Try mode it also runs after [events](#events), so changing a variable is enough to update the screen.
- One callback per display; a second `draw` on the same display is an error.
- It must be synchronous. An icon that is still loading is left out, and the screen redraws when it arrives.

Coordinates are whole pixels from the top-left corner of the display; fractions are rounded. Anything outside the screen is cut off.

| Member | Draws |
|---|---|
| `d.width`, `d.height` | Nothing; the resolution |
| `d.pixel(x, y)` | One pixel |
| `d.line(x1, y1, x2, y2)` | A line, both ends included |
| `d.rectangle(x, y, width, height)` | An outline |
| `d.filledRectangle(x, y, width, height)` | A filled rectangle |
| `d.circle(x, y, radius)` | An outline around a centre |
| `d.filledCircle(x, y, radius)` | A filled circle around a centre |
| `d.text(x, y, text)` | Text, with its top at `y` |
| `d.icon(x, y, name)` | An icon, with its top-left corner at `x`, `y` |

Each drawing method takes an options object as its last argument:

| Option | For | Values | Default |
|---|---|---|---|
| `color` | all | `"on"` (foreground), `"off"` (background) | `"on"` |
| `font` | text | `"small"`, `"medium"`, `"large"` | `"medium"` |
| `align` | text | `"left"`, `"center"`, `"right"`: which part of the text is at `x` | `"left"` |
| `size` | icon | pixels | `24` |

```js
const screen = scene.display({ x: 10, y: 10, preset: "oled-0.96" });

screen.draw((d) => {
  d.filledRectangle(0, 0, d.width, 14);
  d.text(d.width / 2, 2, "Menu", { align: "center", color: "off" });
});
```

| Font | Height of a line | Height of a capital |
|---|---|---|
| `"small"` | 9 | 5 |
| `"medium"` | 13 | 7 |
| `"large"` | 27 | 15 |

A line includes room for accents above and tails below. The fonts cover Latin letters, including Czech, and common symbols such as `°`, `²` and `µ`. A character that a font does not have is drawn as a box.

Icons are Material Design Icons, named as in ESPHome: `"mdi:thermometer"`.

## Events

Events and timers work in the Try mode of the view. In Edit mode the file only runs once, to draw the panel.

| Method | Called |
|---|---|
| `button.onPress(fn)`, `encoder.onPress(fn)` | When pushed down |
| `button.onRelease(fn)`, `encoder.onRelease(fn)` | When let go |
| `encoder.onTurn(fn)` | On turning; `fn` gets the number of steps, positive clockwise |
| `scene.every(ms, fn)` | Repeatedly; `ms` is at least 1 |
| `scene.after(ms, fn)` | Once |

- State is kept in ordinary variables. After each handler, every display redraws. When events come faster than the screen can show them, several share one redraw.
- A control can have several handlers for the same event; they run in the order they were added.
- Turning an encoder by several steps at once calls `fn` once, with the total.
- Timers start when the file runs, and handlers may start more of them.
- A handler may be async; the displays also redraw when it is done.
- Parts and `draw` callbacks can only be made while the file itself runs, not in a handler.
- Changing the code, Restart, and leaving Try mode all start again from the first line, so variables get their first values back.
- An error in a handler, or one that does not finish, stops the run. The last picture stays visible, and Restart starts again.

In Try mode:

| Control | Mouse or finger |
|---|---|
| Button | Pressed for as long as it is held |
| Encoder | Scroll over it (up is clockwise) or drag around its centre to turn; click to press; hold still for a moment, then drag, to turn it while pressed |

## What the view can edit

A part can be dragged when:

- the call that creates it runs exactly once, and
- its `x` and `y` are written directly in that call, as a plain string or number.

Every other property follows the same rule on its own: a button with a calculated `size` can be moved but not resized. Setting a property that is not written yet adds it to the call.

Deleting a part removes its statement, together with statements that only use its variable, such as `main.draw(...)`. When the variable is used anywhere else, the part has to be deleted in the code.

A part added in the view goes after the last part in the file, so before the drawing code.

```js
// Can be dragged and resized
scene.button({ x: "50mm", y: "15mm", size: "8mm" });

// "Edited in code": calculated position, and the call runs three times
for (let i = 0; i < 3; i++) {
  scene.button({ x: 20 + i * 15, y: "40mm", size: "8mm" });
}
```

## Mistakes

Errors are shown at the line, and the last good picture stays visible:

- an unknown property or preset, with a suggestion for likely typos (`widht` → `width`)
- a missing required property, or one that does not fit the shape (`size` on a rectangular button)
- an invalid length or colour
- a printed text that is empty or has several lines
- an unknown icon or drawing option
- no enclosure, or more than one

A part that reaches outside the enclosure is only a warning, and a note may lie anywhere.

## Why it is this way

- **`"10mm"` instead of `mm(10)`:** it reads well, is easy to parse, and is a single value for the view to rewrite in its original unit. The cost is that lengths in different units cannot be added up; plain millimetre numbers cover calculations.
- **`draw` callback instead of drawing directly:** the screen always matches the variables, with no clearing or redrawing by hand. It is also close to ESPHome's display lambda.
- **`height` for texts:** the height of a capital can be checked with a ruler, a font size cannot.
- **`size` only for diameters:** `width` and `height` mean the same everywhere, and resizing changes one plain value per side.
- **Drawing names** are ESPHome's in camelCase where a match exists (`filled_rectangle` → `filledRectangle`).
