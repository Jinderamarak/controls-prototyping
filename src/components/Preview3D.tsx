import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { Scene } from '../scene/types.ts'
import type { Item } from '../view/item.ts'
import { createStage, type Stage } from '../view3d/stage.ts'

interface Preview3DProps {
  scene: Scene
  selected: Item | null
  onSelect: (item: Item | null) => void
}

/**
 * The panel in 3D, where parts can be selected but not dragged. Imported when first shown, because
 * three.js is large.
 */
export default function Preview3D({ scene, selected, onSelect }: Preview3DProps) {
  const container = useRef<HTMLDivElement>(null)
  const stage = useRef<Stage>(null)
  const [isUnsupported, setIsUnsupported] = useState(false)

  const select = useEffectEvent(onSelect)

  useEffect(() => {
    // A new canvas each time, because a canvas keeps its graphics context even when that is lost.
    const canvas = document.createElement('canvas')
    canvas.className = 'preview-3d'
    canvas.setAttribute('role', 'img')
    canvas.setAttribute('aria-label', '3D preview')
    container.current!.append(canvas)
    try {
      stage.current = createStage(canvas, (item) => select(item))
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
  useEffect(() => stage.current?.select(selected), [selected])

  const description = isUnsupported
    ? 'This browser cannot show 3D, because WebGL is not available'
    : 'Click to select, drag to turn, scroll to zoom, drag with the right button to move'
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
