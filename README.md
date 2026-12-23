# controls-prototyping

Mock up a physical interface (displays, buttons, rotary encoders, printed text, enclosure) in code and see it before building it.

- [What it does and why](docs/IDEA.md)
- [Scene language](docs/SYNTAX.md)

## Writing scenes with an agent

A local agent (Claude Code or any MCP client) can write the scene file while you move parts in the page. It starts the bridge, an MCP server, which keeps the page and the file on disk in step. The agent gives you the link to open.

Add it to Claude Code:

```sh
claude mcp add controls-prototyping -- npx -y controls-prototyping-bridge@latest
```

or to an `mcpServers` config:

```json
"controls-prototyping": {
  "command": "npx",
  "args": ["-y", "controls-prototyping-bridge@latest"]
}
```

On Windows, a client that cannot start `npx` needs `"command": "cmd", "args": ["/c", "npx", "-y", "controls-prototyping-bridge@latest"]`.

The page at <https://jinderamarak.github.io/controls-prototyping/> connects to the bridge on your own computer.

### Local network access

The scene is a file on your computer, so the page has to reach the bridge there, at `127.0.0.1`. Browsers call this local network access and do not let a website do it without your permission. The page explains this before the browser asks, and connects to nothing else on your network.

- **Claude's built-in browser** blocks it by default. Open the browser's menu at the top right, allow _Local network access_ for the page, and choose _Try again_ in the page.
- **Chrome, Edge, Firefox and Firefox-based browsers such as Zen** may ask when the page connects: choose _Allow_. If you blocked it before, change it in the site permissions next to the address.
- **Safari** may refuse without asking. Use another browser.

If the agent cannot open the page itself, open its link in your own browser and tell the agent when it is connected. The agent should not paste the scene into the page's editor, because that copy is not linked to the file.

If your browser does not allow it at all, run the page locally as described in [Bridge from a checkout](#bridge-from-a-checkout).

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
