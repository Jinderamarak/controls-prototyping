# controls-prototyping

Mock up a physical interface (displays, buttons, rotary encoders, printed text, enclosure) in code and see it before building it.

- [What it does and why](docs/IDEA.md)
- [Scene language](docs/SYNTAX.md)

## Writing scenes with an agent

A local agent (Claude Code or any MCP client) can write the scene file while you move parts in the page. It starts the bridge, an MCP server, which keeps the page and the file on disk in step. The agent gives you the link to open.

Add it to Claude Code:

```sh
claude mcp add controls-prototyping -- npx -y controls-prototyping-bridge
```

or to an `mcpServers` config:

```json
"controls-prototyping": {
  "command": "npx",
  "args": ["-y", "controls-prototyping-bridge"]
}
```

On Windows, a client that cannot start `npx` needs `"command": "cmd", "args": ["/c", "npx", "-y", "controls-prototyping-bridge"]`.

The page at <https://jinderamarak.github.io/controls-prototyping/> connects to the bridge on your own computer. The browser may ask to allow access to the local network, and some browsers may block it; then run the page locally as described below.

## Development

Node version is in `.node-version`; with [fnm](https://github.com/Schniz/fnm) run `fnm use`.

```sh
npm install
npm run dev
```

| Script                 | Does                                  |
| ---------------------- | ------------------------------------- |
| `npm run dev`          | Development server                    |
| `npm run build`        | Type check and production build       |
| `npm run build:bridge` | Build only the agent bridge           |
| `npm test`             | Tests (`npm run test:watch` to watch) |
| `npm run lint`         | Oxlint                                |
| `npm run format`       | Prettier                              |
| `npm run fonts`        | Rebuild the display fonts             |
| `npm run check`        | Format check, lint, tests and build   |

### Bridge from a checkout

`npm run build:bridge` builds `bridge/dist/main.mjs`, one file without dependencies that runs on any Node from 20 on. Use it with the page from `npm run dev`:

```sh
claude mcp add controls-prototyping -- node /path/to/controls-prototyping/bridge/dist/main.mjs --app http://localhost:5173/
```

## Releasing

Push a version tag. It publishes the page to GitHub Pages and the bridge to npm as that version:

```sh
git tag v1.2.3
git push origin v1.2.3
```

The version in `bridge/package.json` is replaced by the tag's and does not need to be updated.
