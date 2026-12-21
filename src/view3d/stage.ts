import {
  DirectionalLight,
  HemisphereLight,
  PerspectiveCamera,
  Scene as World,
  Vector3,
  WebGLRenderer,
  type Group,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { toHexColor } from '../scene/isCssColor.ts'
import type { Scene } from '../scene/types.ts'
import { buildModel, disposeModel } from './buildModel.ts'
import { drawText } from './drawText.ts'

/** From where the panel is seen at first: from the front, a bit from the right and from above. */
const DIRECTION = new Vector3(0.45, 0.5, 1).normalize()
const FIELD_OF_VIEW = 30
const MARGIN = 1.05

export interface Stage {
  show(scene: Scene): void
  resetView(): void
  dispose(): void
}

/**
 * Draws a scene in 3D on the canvas, which the pointer can turn, move and zoom. Throws when the
 * browser has no WebGL.
 */
export function createStage(canvas: HTMLCanvasElement): Stage {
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

  controls.addEventListener('start', () => (isMoved = true))
  controls.addEventListener('change', draw)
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

    resetView() {
      isMoved = false
      fit()
    },

    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      canvas.removeEventListener('webglcontextrestored', draw)
      controls.dispose()
      if (model) disposeModel(model)
      light.shadow.dispose()
      renderer.dispose()
      // Browsers allow only a few contexts and free them late.
      renderer.forceContextLoss()
    },
  }
}
