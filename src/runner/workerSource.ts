import { PANEL_PRESETS } from '../scene/presets.ts'
import drawingSource from './drawing.js?raw'
import fonts from './fonts.json'
import workerSource from './worker.js?raw'

const resolutions = Object.fromEntries(
  Object.entries(PANEL_PRESETS).map(([name, { resolution }]) => [name, resolution]),
)

/** The whole worker as one script. The function keeps its names out of the project's reach. */
export const WORKER_SOURCE = `(() => {
const FONTS = ${JSON.stringify(fonts)}
const PRESET_RESOLUTIONS = ${JSON.stringify(resolutions)}
${drawingSource}
${workerSource}
})()`
