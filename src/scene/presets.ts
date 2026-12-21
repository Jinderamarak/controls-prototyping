import type { DisplayColors } from './types.ts'

export const COLOR_PRESETS: Record<string, DisplayColors> = {
  'oled-blue': { fg: '#5cc8ff', bg: '#05070a' },
  'oled-white': { fg: '#f4f8ff', bg: '#060606' },
  'oled-yellow': { fg: '#ffd83d', bg: '#080704' },
  eink: { fg: '#1c1c1c', bg: '#e6e5de' },
  'lcd-green': { fg: '#1f2a10', bg: '#9dbb3c' },
}

interface PanelPreset {
  diagonal: string
  resolution: [number, number]
  colors: string
}

export const PANEL_PRESETS: Record<string, PanelPreset> = {
  'oled-0.91': { diagonal: '0.91in', resolution: [128, 32], colors: 'oled-white' },
  'oled-0.96': { diagonal: '0.96in', resolution: [128, 64], colors: 'oled-blue' },
  'oled-1.3': { diagonal: '1.3in', resolution: [128, 64], colors: 'oled-white' },
  'eink-2.13': { diagonal: '2.13in', resolution: [250, 122], colors: 'eink' },
  'eink-2.9': { diagonal: '2.9in', resolution: [296, 128], colors: 'eink' },
}
