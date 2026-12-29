import type { AtlasController } from "./dom"

export interface AtlasOverviewState {
  scale: number
  padding: number
  contentHeight: number
  regions: { id: string; width: number; label: string; movable: boolean }[]
}
export interface AtlasReorder {
  id: string
  /** The region's new place in `order`. */
  index: number
  /** Every region ID, in the order the move asks for. */
  order: string[]
}
/** Where on a thumbnail a dragged one lands: either side in layout direction, or in its place. */
export type AtlasDropZone = "start" | "end" | "swap"
export interface AtlasDrop {
  from: string
  to: string
  zone: AtlasDropZone
}
export interface AtlasDropOptions {
  /** The zones `to` offers while `from` is dragged. A thumbnail that offers none is no destination. */
  zones: (from: string, to: string) => readonly AtlasDropZone[]
  /** The host changes its own layout; Atlas animates every surface to where it lands. */
  onDrop: (drop: AtlasDrop) => void
  /** Text shown over the zone under the pointer. */
  label?: (zone: AtlasDropZone) => string
}
export interface AtlasOverviewOptions {
  label?: string
  /** Visual panels when navigation uses separate snap markers. */
  regions?: string
  regionLabel?: (id: string) => string
  /** Host decorations may observe geometry without owning transforms. */
  onChange?: (state: AtlasOverviewState | null) => void
  renderOverlay?: boolean
  /** A host footer outside the Atlas root, such as a business status bar. */
  footer?: HTMLElement | null | (() => HTMLElement | null)
  /** Thumbnails can be dragged to a new place. `true` moves the region element; a host that
   * renders the regions passes a function and reorders its own data. */
  reorder?: boolean | ((move: AtlasReorder) => void)
  /** Thumbnails can be dropped on one another, for layouts a plain order does not describe:
   * trading two places, or joining another region's screen on one side. Not with `reorder`. */
  drop?: AtlasDropOptions
}
/** Live thumbnails reuse the mounted track, never screenshots or duplicate views. */
export function createOverview(controller: AtlasController, options: () => boolean | AtlasOverviewOptions) {
  const { root, track } = controller
  let state: AtlasOverviewState | null = null
  let overlay: HTMLElement | null = null
  let observer: ResizeObserver | null = null
  let mutation: MutationObserver | null = null
  let frame = 0
  let focus: HTMLElement | null = null
  let inert = false
  let transition = ""
  let origin = ""
  const listeners = new Set<(state: AtlasOverviewState | null) => void>()
  const notify = () => {
    const config = options()
    if (typeof config === "object") config.onChange?.(state)
    listeners.forEach((listener) => listener(state))
  }
  const elements = () => {
    const config = options()
    const nodes = typeof config === "object" && config.regions ? track.querySelectorAll(config.regions) : track.children
    return [...nodes].filter((node): node is HTMLElement => node instanceof HTMLElement && node.offsetWidth > 0)
  }
  const idOf = (node: HTMLElement) =>
    node.dataset.atlasRegion ??
    node.dataset.atlasOverviewRegion ??
    (node.hasAttribute("data-atlas-navigation") ? "navigation" : "")
  const movable = (node: HTMLElement) =>
    !!node.dataset.atlasRegion &&
    node.dataset.atlasReorder !== "false" &&
    !node.hasAttribute("data-atlas-leading") &&
    !node.hasAttribute("data-atlas-trailing") &&
    !node.hasAttribute("data-atlas-navigation")
  // A region trades places only with the movable siblings next to it: a leading or trailing
  // screen, the navigation and a region that opted out all stay where they are.
  const runOf = (node: HTMLElement) => {
    const config = options()
    if (typeof config !== "object" || !config.reorder || !movable(node)) return []
    const all = elements()
    const joins = (other: HTMLElement | undefined) =>
      !!other && movable(other) && other.parentElement === node.parentElement
    let start = all.indexOf(node)
    let end = start
    while (joins(all[start - 1])) start--
    while (joins(all[end + 1])) end++
    return all.slice(start, end + 1)
  }
  const place = (node: HTMLElement, run: HTMLElement[], to: number) => {
    const config = options()
    const id = idOf(node)
    const rest = run.filter((other) => other !== node)
    const order = controller.getOrder().filter((other) => other !== id)
    const index = to < rest.length ? order.indexOf(idOf(rest[to])) : order.indexOf(idOf(rest[to - 1])) + 1
    order.splice(index, 0, id)
    if (typeof config === "object" && typeof config.reorder === "function") config.reorder({ id, index, order })
    else controller.move(id, index)
    schedule()
  }
  let drag: (() => void) | null = null
  let dragged = false
  const reduced = () => root.ownerDocument.defaultView!.matchMedia("(prefers-reduced-motion: reduce)").matches
  const dropOptions = () => {
    const config = options()
    if (typeof config !== "object" || !config.drop) return null
    if (config.reorder) throw new Error("Atlas overview takes either reorder or drop")
    return config.drop
  }
  const offers = (node: HTMLElement) => {
    const drop = dropOptions()
    const id = idOf(node)
    return !!drop && !!id && elements().some((other) => other !== node && drop.zones(id, idOf(other)).length > 0)
  }
  // The plate a region is drawn on. It is what a drag carries; the region keeps its place in the track.
  const surfaceOf = (node: HTMLElement) => node.querySelector<HTMLElement>(":scope > [data-atlas-surface]")
  const motions = new WeakMap<HTMLElement, Animation>()
  const settle = (surface: HTMLElement, from: DOMRect) => {
    motions.get(surface)?.cancel()
    if (!surface.isConnected || !surface.offsetWidth || reduced()) return
    const to = surface.getBoundingClientRect()
    if (to.width < 1 || to.height < 1) return
    const scale = to.width / surface.offsetWidth
    const dx = (from.left + from.width / 2 - to.left - to.width / 2) / scale
    const dy = (from.top + from.height / 2 - to.top - to.height / 2) / scale
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(from.width - to.width) < 1) return
    const animation = surface.animate(
      [
        { transform: `translate(${dx}px,${dy}px) scale(${from.width / to.width},${from.height / to.height})` },
        { transform: "none" }
      ],
      { duration: 240, easing: "cubic-bezier(.2,.75,.25,1)" }
    )
    motions.set(surface, animation)
    animation.onfinish = () => motions.delete(surface)
  }
  // Where every surface was drawn before a drop changed the layout.
  let landing: Map<HTMLElement, DOMRect> | null = null
  const pressDrop = (event: PointerEvent, node: HTMLElement, button: HTMLElement) => {
    const drop = dropOptions()!
    const from = idOf(node)
    const tiles = [...overlay!.children].filter(
      (child): child is HTMLElement => child instanceof HTMLElement && child.dataset.atlasOverviewTarget !== undefined
    )
    const surface = surfaceOf(node)
    const forward = root.dir === "rtl" ? -1 : 1
    let active = false
    let boxes: DOMRect[] = []
    let zones: (readonly AtlasDropZone[])[] = []
    let hit: { tile: HTMLElement; to: string; zone: AtlasDropZone } | null = null
    let original: DOMRect | null = null
    const lift = (moved: PointerEvent) => {
      if (!surface || !original) return
      // A carried surface is a small card under the pointer, whatever size its region has.
      const size = Math.min(0.86, 240 / original.width, 180 / original.height)
      const scale = (original.width / surface.offsetWidth) * size
      surface.style.transform = `translate(${moved.clientX}px,${moved.clientY}px) translate(-50%,-50%) scale(${scale})`
    }
    const move = (moved: PointerEvent) => {
      if (!active) {
        if (Math.hypot(moved.clientX - event.clientX, moved.clientY - event.clientY) < 5) return
        active = true
        dragged = true
        boxes = tiles.map((tile) => tile.getBoundingClientRect())
        zones = tiles.map((tile) => (tile === button ? [] : drop.zones(from, tile.dataset.atlasOverviewTarget!)))
        overlay!.dataset.atlasDragFrom = from
        tiles.forEach((tile, index) => {
          tile.dataset.atlasDestination = tile === button ? "source" : zones[index].join(" ") || "none"
        })
        if (surface) {
          original = surface.getBoundingClientRect()
          node.dataset.atlasDragSource = ""
          surface.style.setProperty("--atlas-lifted-width", `${surface.offsetWidth}px`)
          surface.style.setProperty("--atlas-lifted-height", `${surface.offsetHeight}px`)
          surface.dataset.atlasLifted = ""
          // The top layer: above the scaled track and its hit overlay, with the live content still mounted.
          surface.popover = "manual"
          surface.showPopover()
        }
      }
      lift(moved)
      const index = boxes.findIndex(
        (box) =>
          moved.clientX >= box.left &&
          moved.clientX < box.right &&
          moved.clientY >= box.top &&
          moved.clientY < box.bottom
      )
      const offered = index < 0 ? [] : zones[index]
      const along = index < 0 ? 0 : (moved.clientX - boxes[index].left) / boxes[index].width
      const part = forward > 0 ? along : 1 - along
      // The outer thirds join a side; the middle stays free for trading places.
      const zone =
        part < 1 / 3 && offered.includes("start")
          ? "start"
          : part > 2 / 3 && offered.includes("end")
            ? "end"
            : offered.includes("swap")
              ? "swap"
              : null
      hit = zone ? { tile: tiles[index], to: tiles[index].dataset.atlasOverviewTarget!, zone } : null
      for (const tile of tiles) {
        if (hit?.tile === tile) {
          tile.dataset.atlasDropZone = hit.zone
          tile.dataset.atlasDropLabel = drop.label?.(hit.zone) ?? ""
        } else {
          delete tile.dataset.atlasDropZone
          delete tile.dataset.atlasDropLabel
        }
      }
    }
    const end = (commit: boolean) => {
      drag = null
      button.removeEventListener("pointermove", move)
      button.removeEventListener("pointerup", up)
      button.removeEventListener("pointercancel", cancel)
      if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId)
      const accepted = commit && active ? hit : null
      const carried = surface && active ? surface.getBoundingClientRect() : null
      if (accepted && !reduced()) {
        landing = new Map()
        for (const other of elements()) {
          const plate = surfaceOf(other)
          if (plate) landing.set(plate, plate === surface ? carried! : plate.getBoundingClientRect())
        }
      }
      delete overlay?.dataset.atlasDragFrom
      for (const tile of tiles) {
        delete tile.dataset.atlasDestination
        delete tile.dataset.atlasDropZone
        delete tile.dataset.atlasDropLabel
      }
      if (surface && active) {
        delete node.dataset.atlasDragSource
        delete surface.dataset.atlasLifted
        if (surface.matches(":popover-open")) surface.hidePopover()
        surface.removeAttribute("popover")
        surface.style.removeProperty("--atlas-lifted-width")
        surface.style.removeProperty("--atlas-lifted-height")
        surface.style.removeProperty("transform")
        if (!accepted && carried) settle(surface, carried)
      }
      if (accepted) drop.onDrop({ from, to: accepted.to, zone: accepted.zone })
      schedule()
    }
    const up = () => end(true)
    const cancel = () => end(false)
    drag = cancel
    button.setPointerCapture(event.pointerId)
    button.addEventListener("pointermove", move)
    button.addEventListener("pointerup", up)
    button.addEventListener("pointercancel", cancel)
  }
  const press = (event: PointerEvent, node: HTMLElement, button: HTMLElement) => {
    dragged = false
    if (event.button !== 0 || !event.isPrimary || drag) return
    if (dropOptions()) return pressDrop(event, node, button)
    const run = runOf(node)
    if (run.length < 2) return
    const from = run.indexOf(node)
    const boxes = run.map((item) => item.getBoundingClientRect())
    const buttons = run.map((item) =>
      [...overlay!.children].find(
        (child): child is HTMLElement =>
          child instanceof HTMLElement && child.dataset.atlasOverviewTarget === idOf(item)
      )
    )
    const scale = state!.scale
    // Regions follow the layout direction, so their order on screen may run right to left.
    const forward = boxes[1].left > boxes[0].left ? 1 : -1
    const span = boxes[from].width + (forward > 0 ? boxes[1].left - boxes[0].right : boxes[0].left - boxes[1].right)
    const low = Math.min(...boxes.map((box) => box.left)) - boxes[from].left
    const high = Math.max(...boxes.map((box) => box.right)) - boxes[from].right
    const center = (box: DOMRect) => box.left + box.width / 2
    const styles = run.map((item) => ({
      translate: item.style.translate,
      transition: item.style.transition,
      zIndex: item.style.zIndex
    }))
    const shift = (index: number, x: number) => {
      run[index].style.translate = x ? `${x / scale}px 0` : styles[index].translate
      if (buttons[index]) buttons[index].style.translate = x ? `${x}px 0` : ""
    }
    let to = from
    let active = false
    const move = (moved: PointerEvent) => {
      const x = Math.max(low, Math.min(high, moved.clientX - event.clientX))
      if (!active) {
        if (Math.abs(moved.clientX - event.clientX) < 4) return
        active = true
        dragged = true
        button.dataset.atlasDragging = ""
        run[from].style.zIndex = "1"
        if (!reduced())
          run.forEach((item, index) => {
            if (index === from) return
            item.style.transition = "translate 180ms ease"
            if (buttons[index]) buttons[index].style.transition = "translate 180ms ease"
          })
      }
      // A neighbour gives way once the dragged thumbnail covers more than half of it.
      const half = boxes[from].width / 2
      const at = center(boxes[from]) + x
      to =
        from +
        boxes.filter((box, index) => index > from && forward * (at - center(box)) + half > 0).length -
        boxes.filter((box, index) => index < from && forward * (center(box) - at) + half > 0).length
      run.forEach((_, index) => {
        if (index === from) shift(index, x)
        else if (index > from && index <= to) shift(index, -forward * span)
        else if (index < from && index >= to) shift(index, forward * span)
        else shift(index, 0)
      })
    }
    const end = (commit: boolean) => {
      drag = null
      button.removeEventListener("pointermove", move)
      button.removeEventListener("pointerup", up)
      button.removeEventListener("pointercancel", cancel)
      if (button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId)
      delete button.dataset.atlasDragging
      run.forEach((item, index) => {
        Object.assign(item.style, styles[index])
        if (buttons[index]) buttons[index].style.translate = buttons[index].style.transition = ""
      })
      if (commit && active && to !== from) place(node, run, to)
      else schedule()
    }
    const up = () => end(true)
    const cancel = () => end(false)
    drag = cancel
    button.setPointerCapture(event.pointerId)
    button.addEventListener("pointermove", move)
    button.addEventListener("pointerup", up)
    button.addEventListener("pointercancel", cancel)
  }
  const nudge = (event: KeyboardEvent, node: HTMLElement) => {
    if (!event.altKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return
    const run = runOf(node)
    const to = run.indexOf(node) + (event.key === "ArrowRight" ? 1 : -1) * (root.dir === "rtl" ? -1 : 1)
    if (to < 0 || to >= run.length) return
    event.preventDefault()
    place(node, run, to)
  }
  const measure = () => {
    if (!state) return
    // A drag works from the geometry it started with; the measurement runs when it ends.
    if (drag) return
    const config = options()
    const width = track.scrollWidth
    const viewport = root.clientWidth
    const maxScale = Math.min(
      Math.max(0, viewport - 32) / Math.max(1, width),
      Math.max(0, root.clientHeight - 176) / Math.max(1, track.clientHeight),
      1
    )
    const scale =
      state.scale > 0 && state.scale <= maxScale && state.padding + width * state.scale <= viewport - 16
        ? state.scale
        : maxScale
    const padding = state.scale === scale ? state.padding : Math.max((viewport - width * scale) / 2, 16)
    track.style.transformOrigin = `${root.dir === "rtl" ? "right" : "left"} center`
    track.style.transform = `translate3d(${root.dir === "rtl" ? -padding : padding}px, 0, 0) scale(${scale})`
    const nodes = elements()
    state = {
      scale,
      padding,
      contentHeight: track.clientHeight * scale,
      regions: nodes.map((node) => {
        const id = idOf(node)
        return {
          id,
          movable: offers(node) || runOf(node).length > 1,
          width: node.offsetWidth * scale,
          label:
            typeof config === "object"
              ? (config.regionLabel?.(id) ?? node.getAttribute("aria-label") ?? id)
              : (node.getAttribute("aria-label") ?? id)
        }
      })
    }
    if (overlay) {
      const bounds = root.getBoundingClientRect()
      const focused = overlay.contains(document.activeElement)
        ? document.activeElement?.getAttribute("data-atlas-overview-target")
        : null
      overlay.replaceChildren(
        ...nodes.map((node, index) => {
          const box = node.getBoundingClientRect()
          const button = document.createElement("button")
          button.type = "button"
          button.dataset.atlasOverviewTarget = idOf(node)
          button.setAttribute("aria-label", state!.regions[index].label)
          button.style.cssText = `left:${box.left - bounds.left}px;top:${box.top - bounds.top}px;width:${box.width}px;height:${box.height}px`
          button.textContent = state!.regions[index].label
          button.onclick = () => {
            if (dragged) dragged = false
            else exit(idOf(node))
          }
          if (state!.regions[index].movable) {
            button.dataset.atlasMovable = ""
            button.onpointerdown = (event) => press(event, node, button)
            if (!dropOptions()) button.onkeydown = (event) => nudge(event, node)
          }
          return button
        })
      )
      if (focused)
        [...overlay.querySelectorAll<HTMLButtonElement>("button")]
          .find((button) => button.dataset.atlasOverviewTarget === focused)
          ?.focus({ preventScroll: true })
    }
    const before = landing
    landing = null
    before?.forEach((from, surface) => settle(surface, from))
    notify()
  }
  const schedule = () => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(measure)
  }
  const keydown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault()
      event.stopPropagation()
      if (drag) drag()
      else exit()
    }
  }
  const enter = () => {
    if (state || options() === false) return
    controller.suspend()
    focus = document.activeElement instanceof HTMLElement ? document.activeElement : null
    inert = track.inert
    track.inert = true
    transition = track.style.transition
    origin = track.style.transformOrigin
    track.style.transition = "none"
    track.style.transformOrigin = `${root.dir === "rtl" ? "right" : "left"} center`
    state = { scale: 0, padding: 16, contentHeight: 0, regions: [] }
    root.dataset.atlasOverview = ""
    const config = options()
    if (typeof config !== "object" || config.renderOverlay !== false) {
      overlay = document.createElement("div")
      overlay.dataset.atlasOverviewOverlay = ""
      overlay.setAttribute("role", "group")
      overlay.setAttribute("aria-label", typeof config === "object" ? (config.label ?? "Overview") : "Overview")
      root.append(overlay)
    }
    measure()
    observer = new ResizeObserver(schedule)
    observer.observe(root)
    elements().forEach((node) => observer!.observe(node))
    mutation = new MutationObserver(() => {
      elements().forEach((node) => observer?.observe(node))
      schedule()
    })
    mutation.observe(track, { childList: true })
    root.ownerDocument.addEventListener("keydown", keydown, true)
    overlay?.querySelector("button")?.focus({ preventScroll: true })
  }
  const exit = (id?: string) => {
    if (!state) return
    drag?.()
    // Regions may have traded places here, so the way back is a region, not a snap index.
    const target = id && controller.getOrder().includes(id) ? id : controller.getState().activeRegion
    const selected = controller.getGeometry().selected
    cancelAnimationFrame(frame)
    observer?.disconnect()
    mutation?.disconnect()
    root.ownerDocument.removeEventListener("keydown", keydown, true)
    overlay?.remove()
    overlay = null
    delete root.dataset.atlasOverview
    track.inert = inert
    track.style.transition = transition
    track.style.transformOrigin = origin
    state = null
    controller.resume(target ? undefined : selected)
    if (target && controller.getOrder().includes(target)) controller.goTo(target, { instant: true })
    notify()
    if (focus?.isConnected && !focus.closest("[inert]")) focus.focus({ preventScroll: true })
  }
  const doubleClick = (event: MouseEvent) => {
    if (options() === false || !(event.target instanceof Element)) return
    if (event.target.closest("button,a,input,textarea,select,[contenteditable=true],[role=button]")) return
    const config = options()
    const target = typeof config === "object" ? config.footer : undefined
    const footer = typeof target === "function" ? target() : target
    const rect = root.getBoundingClientRect()
    const inset = Number.parseFloat(root.style.getPropertyValue("--atlas-inset-bottom")) || 0
    const inBottom =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.bottom - inset &&
      event.clientY <= rect.bottom
    if (!footer?.contains(event.target) && !inBottom) return
    event.preventDefault()
    state ? exit() : enter()
  }
  root.ownerDocument.addEventListener("dblclick", doubleClick)
  return {
    enabled: () => options() !== false,
    update() {
      if (options() === false) exit()
      else if (state) measure()
    },
    enter,
    exit,
    toggle() {
      state ? exit() : enter()
    },
    getState: () => state,
    subscribe(listener: (state: AtlasOverviewState | null) => void) {
      listeners.add(listener)
      return () => {
        listeners.delete(listener)
      }
    },
    dispose() {
      root.ownerDocument.removeEventListener("dblclick", doubleClick)
      exit()
      listeners.clear()
    }
  }
}
