/** Position in the project file; both are counted from 1. */
export interface SourcePosition {
  line: number
  column: number
}

export interface Problem {
  severity: 'error' | 'warning'
  message: string
  /** Missing when the problem belongs to the whole file. */
  position?: SourcePosition
}

/** One `scene.*` call recorded by the runner. The arguments are unchecked project data. */
export interface SceneCall {
  method: string
  props: unknown
  /** What was drawn, for a display. */
  pixels?: unknown
  position?: SourcePosition
}

/** All lengths in a scene are millimetres. */
export interface Scene {
  enclosure: Enclosure
  /** In creation order, so later parts are on top. */
  parts: Part[]
}

/** Which of the recorded calls created it. */
interface Created {
  callIndex: number
}

export interface Enclosure extends Created {
  width: number
  height: number
  radius: number
  /** From front to back. */
  depth: number
  color: string
}

export interface DisplayColors {
  fg: string
  bg: string
}

export interface Display {
  kind: 'display'
  /** Top-left corner of the active area. */
  x: number
  y: number
  width: number
  height: number
  bezel: number
  resolution: [number, number]
  colors: DisplayColors
  /** One byte (0 or 1) per pixel, row by row; null when nothing is drawn. */
  pixels: Uint8Array | null
}

export type Shape =
  { type: 'round'; size: number } | { type: 'rect'; width: number; height: number; radius: number }

interface Control {
  /** Centre. */
  x: number
  y: number
  shape: Shape
  /** How far it stands out of the enclosure. */
  depth: number
  color: string
}

export interface Button extends Control {
  kind: 'button'
}

export interface Encoder extends Control {
  kind: 'encoder'
  steps: number
}

export type Part = (Display | Button | Encoder) & Created
