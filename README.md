# controls-sim

Mock up a physical interface (displays, buttons, rotary encoders, enclosure) in code and see it before building it.

- [What it does and why](docs/IDEA.md)
- [Scene language](docs/SYNTAX.md)

## Development

Node version is in `.node-version`; with [fnm](https://github.com/Schniz/fnm) run `fnm use`.

```sh
npm install
npm run dev
```

| Script           | Does                                  |
| ---------------- | ------------------------------------- |
| `npm run dev`    | Development server                    |
| `npm run build`  | Type check and production build       |
| `npm test`       | Tests (`npm run test:watch` to watch) |
| `npm run lint`   | Oxlint                                |
| `npm run format` | Prettier                              |
| `npm run fonts`  | Rebuild the display fonts             |
| `npm run check`  | Format check, lint, tests and build   |
