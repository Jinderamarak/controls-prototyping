#!/usr/bin/env node
// MCP server that connects a coding agent to the controls-prototyping page. It talks MCP over stdio, so
// stdout belongs to the protocol and logs go to stderr.
import { parseArgs } from 'node:util'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import syntax from '../docs/SYNTAX.md?raw'
import type { Problem } from '../src/scene/types.ts'
import packageInfo from './package.json' with { type: 'json' }
import { createSession, type CheckResult } from './session.ts'

const DEFAULT_APP = 'https://jinderamarak.github.io/controls-prototyping/'

const { values } = parseArgs({ options: { app: { type: 'string', default: DEFAULT_APP } } })
const session = createSession({ app: values.app! })

/** Agents otherwise paste the scene into the page, or take the failed connection for a bug. */
const BROWSER_ACCESS = `The page connects to this computer, which browsers call local network access. Only the user may allow it: ask them to, do not change the permission yourself, and wait until they say it is done.
- Claude's built-in browser blocks it by default: the user opens the menu at the top right of the browser, allows "Local network access" for the page, and then chooses "Try again" in the page.
- Other browsers ask after the user chooses "Connect" in the page.
- If it still does not connect, give the user the link to open in their own browser.
Never paste the scene into the page's code editor instead: that copy is not linked to the file. Keep editing the file.`

const INSTRUCTIONS = `controls-prototyping mocks up a physical control panel (enclosure, displays, buttons, rotary encoders, printed text) from one JavaScript file. The user sees it in a web page and moves parts there by dragging, which rewrites values in the same file.

Workflow:
1. Call scene_guide once to learn the scene language before writing a scene.
2. Call open_scene with the file's path. Give the user the link it returns, so they can open the page.
3. Edit the file with your normal file tools.
4. After each edit, call check_scene and fix the problems it reports.

The user moves parts in the page, which changes the file at any time: read it again before each edit. Write x, y and sizes of parts as plain values in their own call, such as x: "20mm", so that the user can still drag them. Notes (scene.note) are remarks that only show while editing, such as areas to keep free: respect them when placing parts.

${BROWSER_ACCESS}`

const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] })

function formatProblems(problems: Problem[]): string {
  if (problems.length === 0) return 'No problems.'
  return problems
    .map(({ severity, message, position }) =>
      position
        ? `Line ${position.line}, column ${position.column}: ${severity}: ${message}`
        : `${severity}: ${message}`,
    )
    .join('\n')
}

function describeCheck(result: CheckResult): string {
  switch (result.state) {
    case 'checked':
      return formatProblems(result.problems)
    case 'no-file':
      return 'No scene file is open, or it cannot be read. Call open_scene first.'
    case 'no-page':
      return `The page is not open, so the scene cannot be checked. Ask the user to open ${result.link}\n\nIf it is open but not connected: ${BROWSER_ACCESS}`
    case 'timeout':
      return `The page has not run the current file yet. The user may be editing it in the page; read the file again and retry. If it keeps happening, ask the user to open ${result.link}`
  }
}

const server = new McpServer(
  { name: 'controls-prototyping', version: packageInfo.version },
  { instructions: INSTRUCTIONS },
)

server.registerTool(
  'scene_guide',
  {
    title: 'Scene language guide',
    description:
      'Returns the reference for the controls-prototyping scene language. Read it before writing a scene.',
    annotations: { readOnlyHint: true },
  },
  async () => text(syntax),
)

server.registerTool(
  'open_scene',
  {
    title: 'Open a scene file',
    description:
      'Links a scene file to the controls-prototyping page and returns the link for the user to open. Creates the file with an empty enclosure if it does not exist. A relative path is resolved against the working directory; an absolute path is safer.',
    inputSchema: { path: z.string().min(1).describe('Path of the .js scene file') },
  },
  async ({ path }) => {
    const { path: absolute, link, created } = await session.open(path)
    return text(
      `${created ? 'Created' : 'Opened'} ${absolute}.\nThe user can see and edit it at ${link}\nThe link works while this session runs; it is the same for other files opened later.\n\n${BROWSER_ACCESS}`,
    )
  },
)

server.registerTool(
  'check_scene',
  {
    title: 'Check the scene',
    description:
      'Waits until the page has run the scene file as it is on disk now, and returns the problems found, with line numbers. Errors inside event handlers only show once the user tries them.',
    annotations: { readOnlyHint: true },
  },
  async () => text(describeCheck(await session.check())),
)

let isClosing = false
async function shutdown() {
  if (isClosing) return
  isClosing = true
  await session.close().catch(() => {})
  process.exit(0)
}

// The stdio transport does not end the process when the agent goes away, and the open WebSocket
// server would keep it alive.
process.stdin.on('end', shutdown)
process.stdin.on('close', shutdown)
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

const transport = new StdioServerTransport()
transport.onclose = shutdown
await server.connect(transport)
console.error(`controls-prototyping bridge ready; the page is ${values.app}`)
