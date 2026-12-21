const CONTROL = ['x', 'y', 'shape', 'size', 'width', 'height', 'radius', 'depth', 'color']

/** The properties that each `scene` method takes. */
export const PROPERTIES = {
  enclosure: ['width', 'height', 'radius', 'depth', 'color'],
  display: ['x', 'y', 'preset', 'diagonal', 'resolution', 'colors', 'bezel'],
  button: CONTROL,
  encoder: [...CONTROL, 'steps'],
}
