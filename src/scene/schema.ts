const SHAPE = ['shape', 'size', 'width', 'height', 'radius']
const CONTROL = ['x', 'y', ...SHAPE, 'depth', 'color']

/** The properties that each `scene` method takes. */
export const PROPERTIES = {
  enclosure: ['width', 'height', 'radius', 'depth', 'color'],
  display: ['x', 'y', 'preset', 'diagonal', 'resolution', 'colors', 'bezel'],
  button: CONTROL,
  encoder: [...CONTROL, 'steps'],
  text: ['x', 'y', 'text', 'height', 'align', 'font', 'color'],
  note: ['x', 'y', 'text', ...SHAPE, 'color'],
}
