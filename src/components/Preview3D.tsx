import { useEffect, useRef, useState } from 'react'
import type { Scene } from '../scene/types.ts'
import { createStage, type Stage } from '../view3d/stage.ts'

/** The panel in 3D, only to look at. Imported when first shown, because three.js is large. */
export default function Preview3D({ scene }: { scene: Scene }) {
  const container = useRef<HTMLDivElement>(null)
  const stage = useRef<Stage>(null)
  const [isUnsupported, setIsUnsupported] = useState(false)

  useEffect(() => {
    // A new canvas each time, because a canvas keeps its graphics context even when that is lost.
    const canvas = document.createElement('canvas')
    canvas.className = 'preview-3d'
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', '3D preview')
    container.current!.append(canvas)
    try {
      stage.current = createStage(canvas)
    } catch {
      // oxlint-disable-next-line react/set-state-in-effect -- only known once there is a canvas
      setIsUnsupported(true)
    }
    return () => {
      stage.current?.dispose()
      stage.current = null
      canvas.remove()
    }
  }, [])

  useEffect(() => stage.current?.show(scene), [scene])

  const description = isUnsupported
    ? 'This browser cannot show 3D, because WebGL is not available'
    : 'Drag to turn, scroll to zoom, drag with the right button to move'
  return (
    <>
      <div ref={container} className="stage" />
      <footer className="status">
        <span className="description" title={description}>
          {description}
        </span>
        <span className="zoom">
          <button type="button" disabled={isUnsupported} onClick={() => stage.current?.resetView()}>
            Reset view
          </button>
        </span>
      </footer>
    </>
  )
}
