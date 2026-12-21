import { untrack } from "svelte"
import type { Action } from "svelte/action"

import type { AtlasState } from "./core"
import { type AtlasController, type AtlasOptions, createAtlas } from "./dom"
export interface AtlasActionOptions extends AtlasOptions {
  onReady?: (atlas: AtlasController) => void
  onStateChange?: (state: AtlasState) => void
}
export const atlas: Action<HTMLElement, AtlasActionOptions | undefined> = (node, initial = {}) => {
  let options = initial
  const controller = untrack(() => createAtlas(node, options))
  options.onReady?.(controller)
  options.onStateChange?.(controller.getState())
  const stop = controller.subscribe((state) => options.onStateChange?.(state))
  return {
    update(next = {}) {
      options = next
      untrack(() => controller.update(next))
    },
    destroy() {
      stop()
      controller.destroy()
    }
  }
}
