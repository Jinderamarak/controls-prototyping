# controls-prototyping

Mock up a physical interface (displays, buttons, rotary encoders, printed text, enclosure) in code and see it before building it.

- [What it does and why](docs/IDEA.md)
- [Scene language](docs/SYNTAX.md)

## Writing scenes with an agent

A local agent (Claude Code or any MCP client) can write the scene file while you move parts in the page. It starts the bridge, an MCP server, which keeps the page and the file on disk in step. The agent gives you the link to open.

Build the bridge with the project's Node version (see [Development](#development)):

```sh
fnm use
npm run build:bridge
```

The built `bridge/dist/main.mjs` is one file without dependencies and runs on any Node from 20 on; only the build needs the newer version.

Add it to Claude Code:

```sh
claude mcp add controls-prototyping -- node /path/to/controls-prototyping/bridge/dist/main.mjs
```

or to an `mcpServers` config:

```json
"controls-prototyping": {
  "command": "node",
  "args": ["/path/to/controls-prototyping/bridge/dist/main.mjs"]
}
```

Use the path of your checkout. The page has to run at `http://localhost:5173/` (`npm run dev`); `--app <url>` after the path sets another address.

Once the bridge is published to npm, the command will be `npx -y controls-prototyping-bridge` (`"command": "npx", "args": ["-y", "controls-prototyping-bridge"]`). On Windows, a client that cannot start `npx` needs `"command": "cmd", "args": ["/c", "npx", "-y", "controls-prototyping-bridge"]`.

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
