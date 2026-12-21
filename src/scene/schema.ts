const CONTROL = ['x', 'y', 'shape', 'size', 'width', 'height', 'radius', 'color']

/** The properties that each `scene` method takes. */
export const PROPERTIES = {
  enclosure: ['width', 'height', 'radius', 'color'],
  display: ['x', 'y', 'preset', 'diagonal', 'resolution', 'colors', 'bezel'],
  button: CONTROL,
  encoder: [...CONTROL, 'steps'],
}
