import {
  Box3,
  Box3Helper,
  DirectionalLight,
  HemisphereLight,
  LineBasicMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene as World,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Group,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { toHexColor } from '../scene/isCssColor.ts'
import type { Scene } from '../scene/types.ts'
import type { Item } from '../view/item.ts'
import { CLICK_THRESHOLD } from '../view/viewport.ts'
import { buildModel, disposeModel, itemOf } from './buildModel.ts'
import { drawText } from './drawText.ts'

/** From where the panel is seen at first: from the front, a bit from the right and from above. */
const DIRECTION = new Vector3(0.45, 0.5, 1).normalize()
const FIELD_OF_VIEW = 30
const MARGIN = 1.05
/** The same as in the front view. */
const SELECTION_COLOR = '#4c9ffe'

export interface Stage {
  show(scene: Scene): void
  /** Outlines an item, also in the scenes shown later. */
  select(item: Item | null): void
  resetView(): void
  dispose(): void
}

/**
 * Draws a scene in 3D on the canvas, which the pointer can turn, move and zoom. A click calls
 * `onSelect` with the item under it. Throws when the browser has no WebGL.
 */
export function createStage(
  canvas: HTMLCanvasElement,
  onSelect: (item: Item | null) => void,
): Stage {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true })
  renderer.shadowMap.enabled = true

  const world = new World()
  const camera = new PerspectiveCamera(FIELD_OF_VIEW)
  const light = new DirectionalLight('#ffffff', 2.4)
  light.castShadow = true
  light.shadow.mapSize.set(2048, 2048)
  light.shadow.normalBias = 0.05
  const backLight = new DirectionalLight('#ffffff', 0.8)
  world.add(new HemisphereLight('#ffffff', '#888888', 1.6), light, light.target, backLight)

  const controls = new OrbitControls(camera, canvas)
  let model: Group | null = null
  let centre = new Vector3()
  let radius = 1
  /** Until then the view follows the size of the enclosure. */
  let isMoved = false
  let isControlled = false
  let selected: Item | null = null
  let outline: Box3Helper | null = null
  /** The press that is a click unless the pointer moves. */
  let press: { pointerId: number; x: number; y: number } | null = null
  let frame = 0

  // Only when something changed; an idle preview costs nothing.
  const draw = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0
      renderer.render(world, camera)
    })
  }

  const fit = () => {
    const vertical = (FIELD_OF_VIEW * Math.PI) / 360
    const horizontal = Math.atan(Math.tan(vertical) * camera.aspect)
    const distance = (radius * MARGIN) / Math.sin(Math.min(vertical, horizontal))
    controls.target.copy(centre)
    camera.position.copy(centre).addScaledVector(DIRECTION, distance)
    controls.update()
    draw()
  }

  const resize = () => {
    const { clientWidth: width, clientHeight: height } = canvas
    if (width === 0 || height === 0) return
    renderer.setPixelRatio(window.devicePixelRatio)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    if (!isMoved) fit()
    draw()
  }

  const drawOutline = () => {
    if (outline) {
      world.remove(outline)
      outline.dispose()
      outline = null
    }
    const object = model?.children.find((child) => selected !== null && itemOf(child) === selected)
    if (object) {
      outline = new Box3Helper(new Box3().setFromObject(object), SELECTION_COLOR)
      // Visible from every side, also through the enclosure.
      const material = outline.material as LineBasicMaterial
      material.depthTest = false
      material.transparent = true
      outline.renderOrder = 1
      world.add(outline)
    }
    draw()
  }

  const itemAt = ({ clientX, clientY }: PointerEvent): Item | null => {
    if (!model) return null
    const { left, top, width, height } = canvas.getBoundingClientRect()
    const x = ((clientX - left) / width) * 2 - 1
    const y = 1 - ((clientY - top) / height) * 2
    // There may have been no frame since the last change.
    camera.updateMatrixWorld()
    model.updateMatrixWorld()
    const raycaster = new Raycaster()
    raycaster.setFromCamera(new Vector2(x, y), camera)
    const [nearest] = raycaster.intersectObject(model)
    return nearest ? itemOf(nearest.object) : null
  }

  const onPointerDown = (event: PointerEvent) => {
    // A field takes over its text when it is left, which is too late once another part is selected.
    ;(document.activeElement as HTMLElement | null)?.blur()
    const { pointerId, clientX: x, clientY: y } = event
    // A second finger zooms.
    press = event.isPrimary && event.button === 0 ? { pointerId, x, y } : null
  }
  const onPointerMove = (event: PointerEvent) => {
    if (press?.pointerId !== event.pointerId) return
    if (Math.hypot(event.clientX - press.x, event.clientY - press.y) >= CLICK_THRESHOLD) {
      press = null
    }
  }
  const onPointerUp = (event: PointerEvent) => {
    if (press?.pointerId !== event.pointerId) return
    press = null
    onSelect(itemAt(event))
  }
  const onPointerCancel = () => (press = null)

  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerCancel)

  // A click starts and ends the controls too, without moving anything.
  controls.addEventListener('start', () => (isControlled = true))
  controls.addEventListener('end', () => (isControlled = false))
  controls.addEventListener('change', () => {
    if (isControlled) isMoved = true
    draw()
  })
  canvas.addEventListener('webglcontextrestored', draw)
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)

  return {
    show(scene) {
      if (model) {
        world.remove(model)
        disposeModel(model)
      }
      model = buildModel(scene, toHexColor, drawText)
      world.add(model)
      drawOutline()

      const { width, height, depth } = scene.enclosure
      centre = new Vector3(width / 2, -height / 2, -depth / 2)
      radius = Math.hypot(width, height, depth) / 2
      camera.near = radius / 50
      camera.far = radius * 50
      camera.updateProjectionMatrix()
      controls.minDistance = radius / 5
      controls.maxDistance = radius * 20

      light.target.position.copy(centre)
      light.position.copy(centre).add(new Vector3(-1, 1.6, 2.2).setLength(radius * 4))
      backLight.position.copy(centre).add(new Vector3(1, -0.5, -2))
      const shadow = light.shadow.camera
      shadow.left = shadow.bottom = -radius * 1.2
      shadow.right = shadow.top = radius * 1.2
      shadow.near = radius
      shadow.far = radius * 7
      shadow.updateProjectionMatrix()

      if (!isMoved) fit()
      draw()
    },

    select(item) {
      selected = item
      drawOutline()
    },

    resetView() {
      isMoved = false
      fit()
    },

    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('webglcontextrestored', draw)
      canvas.removeEventListener('pointerdown', onPointerDown)
      canvas.removeEventListener('pointermove', onPointerMove)
      canvas.removeEventListener('pointerup', onPointerUp)
      canvas.removeEventListener('pointercancel', onPointerCancel)
      controls.dispose()
      if (model) disposeModel(model)
      outline?.dispose()
      light.shadow.dispose()
      renderer.dispose()
      // Browsers allow only a few contexts and free them late.
      renderer.forceContextLoss()
    },
  }
}
