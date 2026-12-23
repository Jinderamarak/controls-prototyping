# controls-prototyping-bridge

MCP server that lets a coding agent write a [controls-prototyping](https://github.com/Jinderamarak/controls-prototyping) scene file, a mock-up of a physical control panel, while you move its parts in the browser. It keeps the [page](https://jinderamarak.github.io/controls-prototyping/) and the file on disk in step.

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

Then ask the agent for a scene; it gives you the link to open. `--app <url>` at the end of the command uses a page at another address. Needs Node 20 or newer.

The page connects to the bridge on your computer, which browsers call local network access, so your browser may ask you to allow it. Claude's built-in browser blocks it by default: open the browser's menu at the top right, allow _Local network access_ for the page, and choose _Try again_ in the page. Safari may refuse without asking; use another browser.
