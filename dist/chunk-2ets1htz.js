import {
  desktopDefaults2,
  applyLayout2
} from "./chunk-ka1sq4j5.js";
import {
  resolveReleaseSnap2
} from "./chunk-38rw0hwj.js";

// src/dom.ts
import EmblaCarousel from "embla-carousel";

// src/hover.ts
import { animate } from "motion";
function attachHoverNavigation(root, api, options, blocked, foreignAt, onChange) {
  const navigation = root.querySelector("[data-atlas-navigation]");
  const surface = navigation?.querySelector("[data-atlas-navigation-surface]");
  if (!navigation || !surface)
    return { update() {}, dispose() {} };
  const properties = ["translate", "width", "opacity", "transform"];
  let savedStyle = [];
  let savedInert = surface.inert;
  const media = root.ownerDocument.defaultView.matchMedia("(prefers-reduced-motion: reduce)");
  let visible = false;
  let floating = false;
  let disposed = false;
  let pointerX = null;
  let pointerY = 0;
  let triggerHovered = false;
  let triggerReady = false;
  let blockedUntilLeave = false;
  let approachFromX = null;
  let timer;
  let animation;
  let animationGeneration = 0;
  const captures = new Set;
  const clearTrigger = () => {
    clearTimeout(timer);
    timer = undefined;
    triggerReady = false;
  };
  const popup = () => surface.hasAttribute("data-popup-open") || surface.querySelector("[aria-haspopup][aria-expanded='true']") !== null;
  const obscured = () => {
    if (pointerX !== null)
      return foreignAt(pointerX, pointerY);
    const bounds = surface.getBoundingClientRect();
    return foreignAt(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2);
  };
  const eligible = () => options().navigationPinned === false && options().hoverNavigation !== false && !blocked() && !api.internalEngine().slideRegistry[api.selectedScrollSnap()]?.some((index) => {
    const region = api.slideNodes()[index];
    return region?.hasAttribute("data-atlas-leading") && region.offsetWidth > 0;
  });
  const reset = () => {
    animationGeneration += 1;
    animation?.stop();
    visible = false;
    if (!floating)
      return;
    floating = false;
    delete navigation.dataset.atlasFloating;
    delete root.dataset.atlasNavigationPeeking;
    properties.forEach((property, index) => {
      const value = savedStyle[index];
      if (value)
        surface.style.setProperty(property, value);
      else
        surface.style.removeProperty(property);
    });
    surface.inert = savedInert;
    onChange(false);
  };
  const setVisible = (next) => {
    if (next === visible)
      return;
    animation?.stop();
    visible = next;
    if (next && !floating) {
      savedStyle = properties.map((property) => surface.style.getPropertyValue(property));
      savedInert = surface.inert;
      const bounds = root.getBoundingClientRect();
      const parent = navigation.getBoundingClientRect();
      const rootStyle = getComputedStyle(root);
      const rtl = rootStyle.direction === "rtl";
      const offset = rtl ? bounds.right - Number.parseFloat(rootStyle.paddingRight) - parent.right : bounds.left + Number.parseFloat(rootStyle.paddingLeft) - parent.left;
      navigation.dataset.atlasFloating = "";
      root.dataset.atlasNavigationPeeking = "";
      surface.style.translate = `${offset}px 0`;
      surface.style.width = `${(options().navigationWidth ?? desktopDefaults2.navigationWidth) + 4 * (options().gutter ?? desktopDefaults2.gutter)}px`;
      surface.style.opacity = "0";
      surface.style.transform = `translateX(${rtl ? 8 : -8}px)`;
      floating = true;
      onChange(true);
    }
    surface.inert = true;
    const rtl = getComputedStyle(root).direction === "rtl";
    const generation = ++animationGeneration;
    const opacity = Number.parseFloat(getComputedStyle(surface).opacity) || 0;
    animation = animate(opacity, next ? 1 : 0, {
      type: media.matches ? "tween" : "spring",
      duration: media.matches ? 0 : 0.5,
      bounce: 0.1,
      onUpdate: (value) => {
        if (disposed || generation !== animationGeneration)
          return;
        surface.style.opacity = String(value);
        surface.style.transform = `translateX(${(1 - value) * (rtl ? 8 : -8)}px)`;
      },
      onComplete: () => {
        if (disposed || generation !== animationGeneration)
          return;
        if (!visible)
          reset();
        else
          surface.inert = false;
      }
    });
  };
  const evaluate = () => {
    if (!eligible()) {
      if (options().navigationPinned)
        blockedUntilLeave = true;
      clearTrigger();
      reset();
      return;
    }
    if (!triggerHovered && !triggerReady && obscured())
      return;
    const bounds = root.getBoundingClientRect();
    const rtl = getComputedStyle(root).direction === "rtl";
    const x = pointerX === null ? null : rtl ? bounds.right - pointerX : pointerX - bounds.left;
    const edge = x !== null && x >= 0 && x <= Math.max(4, options().gutter ?? desktopDefaults2.gutter);
    if (blockedUntilLeave) {
      blockedUntilLeave = edge || triggerHovered;
      if (blockedUntilLeave)
        return;
    }
    const inside = x !== null && x >= 0 && x <= (options().navigationWidth ?? desktopDefaults2.navigationWidth) + 3 * (options().gutter ?? desktopDefaults2.gutter);
    if (triggerReady && !inside)
      approachFromX = x;
    else if (inside || x === null || approachFromX === null || x > approachFromX)
      approachFromX = null;
    setVisible(visible ? inside || popup() || captures.size > 0 || triggerReady || approachFromX !== null : edge || triggerReady);
  };
  const move = (event) => {
    if (event.pointerType !== "mouse")
      return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    const target = event.target instanceof Element ? event.target.closest("[data-atlas-navigation-trigger]") : null;
    const hovered = !!target && (root.contains(target) || [navigation.id, surface.id].some((id) => !!id && target.getAttribute("aria-controls") === id));
    if (triggerHovered !== hovered) {
      triggerHovered = hovered;
      clearTrigger();
      if (hovered && eligible() && !blockedUntilLeave)
        timer = setTimeout(() => {
          timer = undefined;
          triggerReady = true;
          evaluate();
        }, 100);
    }
    evaluate();
  };
  const leave = () => {
    pointerX = null;
    triggerHovered = false;
    clearTrigger();
    evaluate();
  };
  const out = (event) => {
    if (event.relatedTarget === null)
      leave();
  };
  const capture = (event) => {
    if (event.target instanceof Node && surface.contains(event.target))
      captures.add(event.pointerId);
  };
  const release = (event) => {
    captures.delete(event.pointerId);
    evaluate();
  };
  const held = new WeakSet;
  const hold = (event) => {
    if (!visible)
      return;
    if (event instanceof PointerEvent ? foreignAt(event.clientX, event.clientY) : obscured())
      held.add(event);
  };
  const key = (event) => {
    if (held.has(event))
      return;
    if (event.key === "Escape" && !popup()) {
      blockedUntilLeave = true;
      setVisible(false);
    }
  };
  const dismiss = (event) => {
    if (held.has(event))
      return;
    if (!visible || popup() || !(event.target instanceof Element))
      return;
    if (surface.contains(event.target) || event.target.closest("[data-atlas-navigation-trigger]"))
      return;
    blockedUntilLeave = true;
    setVisible(false);
  };
  const motionChange = () => {
    if (media.matches && floating) {
      if (!visible)
        reset();
      else {
        animationGeneration += 1;
        animation?.stop();
        surface.style.opacity = "1";
        surface.style.transform = "translateX(0px)";
        surface.inert = false;
      }
    }
    evaluate();
  };
  const observer = new MutationObserver(evaluate);
  observer.observe(surface, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["data-popup-open", "aria-expanded"]
  });
  window.addEventListener("pointermove", move, {
    capture: true,
    passive: true
  });
  window.addEventListener("pointerout", out, true);
  window.addEventListener("blur", leave);
  window.addEventListener("gotpointercapture", capture, true);
  window.addEventListener("lostpointercapture", release, true);
  window.addEventListener("keydown", hold, true);
  window.addEventListener("pointerdown", hold, true);
  window.addEventListener("keydown", key);
  window.addEventListener("pointerdown", dismiss);
  media.addEventListener("change", motionChange);
  api.on("scroll", reset).on("reInit", reset).on("pointerDown", reset);
  return {
    update: evaluate,
    dispose() {
      disposed = true;
      clearTrigger();
      reset();
      observer.disconnect();
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerout", out, true);
      window.removeEventListener("blur", leave);
      window.removeEventListener("gotpointercapture", capture, true);
      window.removeEventListener("lostpointercapture", release, true);
      window.removeEventListener("keydown", hold, true);
      window.removeEventListener("pointerdown", hold, true);
      window.removeEventListener("keydown", key);
      window.removeEventListener("pointerdown", dismiss);
      media.removeEventListener("change", motionChange);
      api.off("scroll", reset).off("reInit", reset).off("pointerDown", reset);
    }
  };
}

// src/input.ts
function attachInput(api, blocked, flickMinIndex = 0, panButton = "middle") {
  const root = api.rootNode();
  let owner = null;
  let mouseButton = null;
  let previousCursor = "";
  const isPanButton = (button) => panButton === "side" ? button === 3 || button === 4 : button === 1;
  let x = 0;
  let startIndex = 0;
  let startLocation = 0;
  let width = 0;
  let pointerId = null;
  let lastGestureTime = -Infinity;
  let secondaryUntil = -Infinity;
  let lastEnd = -Infinity;
  let disposed = false;
  const position = (value) => {
    const e = api.internalEngine();
    e.animation.stop();
    e.target.set(value);
    e.location.set(value);
    e.previousLocation.set(value);
    e.offsetLocation.set(value);
    e.scrollBody.useDuration(0).seek();
    e.translate.to(value);
  };
  const drag = (displacement) => {
    const e = api.internalEngine();
    const projected = startLocation + e.axis.direction(displacement);
    const edge = e.limit.constrain(projected);
    const overflow = projected - edge;
    const limit = Math.min(64, width * 0.06);
    position(edge + Math.sign(overflow) * limit * (1 - Math.exp(-Math.abs(overflow) * 0.18 / limit)));
    e.eventHandler.emit("scroll");
  };
  const restore = () => {
    api.scrollTo(Math.min(startIndex, api.scrollSnapList().length - 1));
  };
  const end = (cancelled) => {
    if (!owner)
      return;
    if (owner === "mouse")
      root.style.cursor = previousCursor;
    owner = null;
    mouseButton = null;
    const captured = pointerId;
    pointerId = null;
    if (captured !== null && root.hasPointerCapture(captured))
      root.releasePointerCapture(captured);
    const e = api.internalEngine();
    const location = e.location.get();
    const target = cancelled ? startIndex : resolveReleaseSnap2({
      startIndex,
      location,
      displacement: location - startLocation,
      snapPoints: e.scrollSnaps,
      viewportWidth: width,
      flickMinIndex
    });
    lastEnd = performance.now();
    e.eventHandler.emit("pointerUp");
    api.scrollTo(Math.min(target, api.scrollSnapList().length - 1));
    if (e.target.get() === e.location.get())
      e.eventHandler.emit("settle");
  };
  const cancel = () => {
    if (owner)
      end(true);
  };
  const begin = (kind, initialX) => {
    if (owner || blocked() || performance.now() <= secondaryUntil)
      return;
    width = root.clientWidth;
    if (width <= 0)
      return;
    startIndex = api.selectedScrollSnap();
    startLocation = api.internalEngine().offsetLocation.get();
    position(startLocation);
    x = initialX;
    owner = kind;
    api.internalEngine().eventHandler.emit("pointerDown");
  };
  const secondary = () => {
    secondaryUntil = performance.now() + 300;
    const shouldRestore = owner !== null || performance.now() - lastEnd <= 300;
    end(true);
    if (shouldRestore)
      restore();
  };
  const down = (event) => {
    if (!(event.target instanceof Node) || !root.contains(event.target))
      return;
    if (event.target instanceof Element && event.target.closest("[data-atlas-viewport]") !== root)
      return;
    if (event.button === 2)
      secondary();
    if (!isPanButton(event.button) || event.target instanceof Element && event.target.closest("[data-no-drag], [role=separator]"))
      return;
    if (blocked() || owner)
      return;
    event.preventDefault();
    begin("mouse", event.clientX);
    if (owner === "mouse") {
      mouseButton = event.button;
      pointerId = event.pointerId;
      root.setPointerCapture(event.pointerId);
      previousCursor = root.style.cursor;
      root.style.cursor = "grabbing";
    }
  };
  const move = (event) => {
    if (owner !== "mouse" || event.pointerId !== pointerId)
      return;
    if (blocked()) {
      cancel();
      return;
    }
    const mask = mouseButton === 1 ? 4 : mouseButton === 3 ? 8 : 16;
    if (!(event.buttons & mask)) {
      end(false);
      return;
    }
    drag(event.clientX - x);
  };
  const up = (event) => {
    if (owner === "mouse" && event.pointerId === pointerId && event.button === mouseButton) {
      event.preventDefault();
      end(false);
    }
  };
  const auxclick = (event) => {
    if (isPanButton(event.button) && event.target instanceof Element && !event.target.closest("[data-no-drag], [role=separator]"))
      event.preventDefault();
  };
  const menu = (event) => {
    if (event.target instanceof Node && root.contains(event.target))
      secondary();
  };
  const scroll = () => {
    root.scrollLeft = 0;
    root.scrollTop = 0;
  };
  const reinit = () => cancel();
  const pointerCancel = (event) => {
    if (owner === "mouse" && event.pointerId === pointerId)
      cancel();
  };
  window.addEventListener("pointerdown", down, true);
  window.addEventListener("contextmenu", menu, true);
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  root.addEventListener("pointercancel", pointerCancel);
  root.addEventListener("lostpointercapture", pointerCancel);
  window.addEventListener("blur", cancel);
  root.addEventListener("scroll", scroll);
  root.addEventListener("auxclick", auxclick);
  api.on("reInit", reinit);
  return {
    gesture(event) {
      if (disposed)
        return;
      if (![event.totalDx, event.totalDy, event.ts].every(Number.isFinite))
        throw new Error("Invalid trackpad position or timestamp");
      if (event.ts < lastGestureTime)
        return;
      lastGestureTime = event.ts;
      if (event.fingers !== 3) {
        if (owner === "trackpad")
          cancel();
        return;
      }
      if (blocked()) {
        cancel();
        return;
      }
      if (event.phase === "began") {
        if (owner === "trackpad")
          cancel();
        begin("trackpad", 0);
        if (owner === "trackpad")
          drag(event.totalDx * width);
      } else if (owner === "trackpad") {
        if (event.phase === "changed")
          drag(event.totalDx * width);
        else if (event.phase === "ended") {
          drag(event.totalDx * width);
          end(false);
        } else if (event.phase === "cancelled")
          cancel();
        else
          throw new Error("Invalid trackpad phase");
      }
    },
    cancel,
    dispose() {
      if (disposed)
        return;
      cancel();
      disposed = true;
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("contextmenu", menu, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      root.removeEventListener("pointercancel", pointerCancel);
      root.removeEventListener("lostpointercapture", pointerCancel);
      window.removeEventListener("blur", cancel);
      root.removeEventListener("scroll", scroll);
      root.removeEventListener("auxclick", auxclick);
      api.off("reInit", reinit);
    }
  };
}

// src/overview.ts
function createOverview(controller, options) {
  const { root, track } = controller;
  let state = null;
  let overlay = null;
  let observer = null;
  let mutation = null;
  let frame = 0;
  let focus = null;
  let inert = false;
  let transition = "";
  let origin = "";
  const listeners = new Set;
  const notify = () => {
    const config = options();
    if (typeof config === "object")
      config.onChange?.(state);
    listeners.forEach((listener) => listener(state));
  };
  const elements = () => {
    const config = options();
    const nodes = typeof config === "object" && config.regions ? track.querySelectorAll(config.regions) : track.children;
    return [...nodes].filter((node) => node instanceof HTMLElement && node.offsetWidth > 0);
  };
  const idOf = (node) => node.dataset.atlasRegion ?? node.dataset.atlasOverviewRegion ?? (node.hasAttribute("data-atlas-navigation") ? "navigation" : "");
  const movable = (node) => !!node.dataset.atlasRegion && node.dataset.atlasReorder !== "false" && !node.hasAttribute("data-atlas-leading") && !node.hasAttribute("data-atlas-trailing") && !node.hasAttribute("data-atlas-navigation");
  const runOf = (node) => {
    const config = options();
    if (typeof config !== "object" || !config.reorder || !movable(node))
      return [];
    const all = elements();
    const joins = (other) => !!other && movable(other) && other.parentElement === node.parentElement;
    let start = all.indexOf(node);
    let end = start;
    while (joins(all[start - 1]))
      start--;
    while (joins(all[end + 1]))
      end++;
    return all.slice(start, end + 1);
  };
  const place = (node, run, to) => {
    const config = options();
    const id = idOf(node);
    const rest = run.filter((other) => other !== node);
    const order = controller.getOrder().filter((other) => other !== id);
    const index = to < rest.length ? order.indexOf(idOf(rest[to])) : order.indexOf(idOf(rest[to - 1])) + 1;
    order.splice(index, 0, id);
    if (typeof config === "object" && typeof config.reorder === "function")
      config.reorder({ id, index, order });
    else
      controller.move(id, index);
    schedule();
  };
  let drag = null;
  let dragged = false;
  const reduced = () => root.ownerDocument.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dropOptions = () => {
    const config = options();
    if (typeof config !== "object" || !config.drop)
      return null;
    if (config.reorder)
      throw new Error("Atlas overview takes either reorder or drop");
    return config.drop;
  };
  const offers = (node) => {
    const drop = dropOptions();
    const id = idOf(node);
    return !!drop && !!id && elements().some((other) => other !== node && drop.zones(id, idOf(other)).length > 0);
  };
  const surfaceOf = (node) => node.querySelector(":scope > [data-atlas-surface]");
  const motions = new WeakMap;
  const settle = (surface, from) => {
    motions.get(surface)?.cancel();
    if (!surface.isConnected || !surface.offsetWidth || reduced())
      return;
    const to = surface.getBoundingClientRect();
    if (to.width < 1 || to.height < 1)
      return;
    const scale = to.width / surface.offsetWidth;
    const dx = (from.left + from.width / 2 - to.left - to.width / 2) / scale;
    const dy = (from.top + from.height / 2 - to.top - to.height / 2) / scale;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(from.width - to.width) < 1)
      return;
    const animation = surface.animate([
      { transform: `translate(${dx}px,${dy}px) scale(${from.width / to.width},${from.height / to.height})` },
      { transform: "none" }
    ], { duration: 240, easing: "cubic-bezier(.2,.75,.25,1)" });
    motions.set(surface, animation);
    animation.onfinish = () => motions.delete(surface);
  };
  let landing = null;
  const pressDrop = (event, node, button) => {
    const drop = dropOptions();
    const from = idOf(node);
    const tiles = [...overlay.children].filter((child) => child instanceof HTMLElement && child.dataset.atlasOverviewTarget !== undefined);
    const surface = surfaceOf(node);
    const forward = root.dir === "rtl" ? -1 : 1;
    let active = false;
    let boxes = [];
    let zones = [];
    let hit = null;
    let original = null;
    const lift = (moved) => {
      if (!surface || !original)
        return;
      const size = Math.min(0.86, 240 / original.width, 180 / original.height);
      const scale = original.width / surface.offsetWidth * size;
      surface.style.transform = `translate(${moved.clientX}px,${moved.clientY}px) translate(-50%,-50%) scale(${scale})`;
    };
    const move = (moved) => {
      if (!active) {
        if (Math.hypot(moved.clientX - event.clientX, moved.clientY - event.clientY) < 5)
          return;
        active = true;
        dragged = true;
        boxes = tiles.map((tile) => tile.getBoundingClientRect());
        zones = tiles.map((tile) => tile === button ? [] : drop.zones(from, tile.dataset.atlasOverviewTarget));
        overlay.dataset.atlasDragFrom = from;
        tiles.forEach((tile, index) => {
          tile.dataset.atlasDestination = tile === button ? "source" : zones[index].join(" ") || "none";
        });
        if (surface) {
          original = surface.getBoundingClientRect();
          node.dataset.atlasDragSource = "";
          surface.style.setProperty("--atlas-lifted-width", `${surface.offsetWidth}px`);
          surface.style.setProperty("--atlas-lifted-height", `${surface.offsetHeight}px`);
          surface.dataset.atlasLifted = "";
          surface.popover = "manual";
          surface.showPopover();
        }
      }
      lift(moved);
      const index = boxes.findIndex((box) => moved.clientX >= box.left && moved.clientX < box.right && moved.clientY >= box.top && moved.clientY < box.bottom);
      const offered = index < 0 ? [] : zones[index];
      const along = index < 0 ? 0 : (moved.clientX - boxes[index].left) / boxes[index].width;
      const part = forward > 0 ? along : 1 - along;
      const zone = part < 1 / 3 && offered.includes("start") ? "start" : part > 2 / 3 && offered.includes("end") ? "end" : offered.includes("swap") ? "swap" : null;
      hit = zone ? { tile: tiles[index], to: tiles[index].dataset.atlasOverviewTarget, zone } : null;
      for (const tile of tiles) {
        if (hit?.tile === tile) {
          tile.dataset.atlasDropZone = hit.zone;
          tile.dataset.atlasDropLabel = drop.label?.(hit.zone) ?? "";
        } else {
          delete tile.dataset.atlasDropZone;
          delete tile.dataset.atlasDropLabel;
        }
      }
    };
    const end = (commit) => {
      drag = null;
      button.removeEventListener("pointermove", move);
      button.removeEventListener("pointerup", up);
      button.removeEventListener("pointercancel", cancel);
      if (button.hasPointerCapture(event.pointerId))
        button.releasePointerCapture(event.pointerId);
      const accepted = commit && active ? hit : null;
      const carried = surface && active ? surface.getBoundingClientRect() : null;
      if (accepted && !reduced()) {
        landing = new Map;
        for (const other of elements()) {
          const plate = surfaceOf(other);
          if (plate)
            landing.set(plate, plate === surface ? carried : plate.getBoundingClientRect());
        }
      }
      delete overlay?.dataset.atlasDragFrom;
      for (const tile of tiles) {
        delete tile.dataset.atlasDestination;
        delete tile.dataset.atlasDropZone;
        delete tile.dataset.atlasDropLabel;
      }
      if (surface && active) {
        delete node.dataset.atlasDragSource;
        delete surface.dataset.atlasLifted;
        if (surface.matches(":popover-open"))
          surface.hidePopover();
        surface.removeAttribute("popover");
        surface.style.removeProperty("--atlas-lifted-width");
        surface.style.removeProperty("--atlas-lifted-height");
        surface.style.removeProperty("transform");
        if (!accepted && carried)
          settle(surface, carried);
      }
      if (accepted)
        drop.onDrop({ from, to: accepted.to, zone: accepted.zone });
      schedule();
    };
    const up = () => end(true);
    const cancel = () => end(false);
    drag = cancel;
    button.setPointerCapture(event.pointerId);
    button.addEventListener("pointermove", move);
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", cancel);
  };
  const press = (event, node, button) => {
    dragged = false;
    if (event.button !== 0 || !event.isPrimary || drag)
      return;
    if (dropOptions())
      return pressDrop(event, node, button);
    const run = runOf(node);
    if (run.length < 2)
      return;
    const from = run.indexOf(node);
    const boxes = run.map((item) => item.getBoundingClientRect());
    const buttons = run.map((item) => [...overlay.children].find((child) => child instanceof HTMLElement && child.dataset.atlasOverviewTarget === idOf(item)));
    const scale = state.scale;
    const forward = boxes[1].left > boxes[0].left ? 1 : -1;
    const span = boxes[from].width + (forward > 0 ? boxes[1].left - boxes[0].right : boxes[0].left - boxes[1].right);
    const low = Math.min(...boxes.map((box) => box.left)) - boxes[from].left;
    const high = Math.max(...boxes.map((box) => box.right)) - boxes[from].right;
    const center = (box) => box.left + box.width / 2;
    const styles = run.map((item) => ({
      translate: item.style.translate,
      transition: item.style.transition,
      zIndex: item.style.zIndex
    }));
    const shift = (index, x) => {
      run[index].style.translate = x ? `${x / scale}px 0` : styles[index].translate;
      if (buttons[index])
        buttons[index].style.translate = x ? `${x}px 0` : "";
    };
    let to = from;
    let active = false;
    const move = (moved) => {
      const x = Math.max(low, Math.min(high, moved.clientX - event.clientX));
      if (!active) {
        if (Math.abs(moved.clientX - event.clientX) < 4)
          return;
        active = true;
        dragged = true;
        button.dataset.atlasDragging = "";
        run[from].style.zIndex = "1";
        if (!reduced())
          run.forEach((item, index) => {
            if (index === from)
              return;
            item.style.transition = "translate 180ms ease";
            if (buttons[index])
              buttons[index].style.transition = "translate 180ms ease";
          });
      }
      const half = boxes[from].width / 2;
      const at = center(boxes[from]) + x;
      to = from + boxes.filter((box, index) => index > from && forward * (at - center(box)) + half > 0).length - boxes.filter((box, index) => index < from && forward * (center(box) - at) + half > 0).length;
      run.forEach((_, index) => {
        if (index === from)
          shift(index, x);
        else if (index > from && index <= to)
          shift(index, -forward * span);
        else if (index < from && index >= to)
          shift(index, forward * span);
        else
          shift(index, 0);
      });
    };
    const end = (commit) => {
      drag = null;
      button.removeEventListener("pointermove", move);
      button.removeEventListener("pointerup", up);
      button.removeEventListener("pointercancel", cancel);
      if (button.hasPointerCapture(event.pointerId))
        button.releasePointerCapture(event.pointerId);
      delete button.dataset.atlasDragging;
      run.forEach((item, index) => {
        Object.assign(item.style, styles[index]);
        if (buttons[index])
          buttons[index].style.translate = buttons[index].style.transition = "";
      });
      if (commit && active && to !== from)
        place(node, run, to);
      else
        schedule();
    };
    const up = () => end(true);
    const cancel = () => end(false);
    drag = cancel;
    button.setPointerCapture(event.pointerId);
    button.addEventListener("pointermove", move);
    button.addEventListener("pointerup", up);
    button.addEventListener("pointercancel", cancel);
  };
  const nudge = (event, node) => {
    if (!event.altKey || event.key !== "ArrowLeft" && event.key !== "ArrowRight")
      return;
    const run = runOf(node);
    const to = run.indexOf(node) + (event.key === "ArrowRight" ? 1 : -1) * (root.dir === "rtl" ? -1 : 1);
    if (to < 0 || to >= run.length)
      return;
    event.preventDefault();
    place(node, run, to);
  };
  const measure = () => {
    if (!state)
      return;
    if (drag)
      return;
    const config = options();
    const width = track.scrollWidth;
    const viewport = root.clientWidth;
    const maxScale = Math.min(Math.max(0, viewport - 32) / Math.max(1, width), Math.max(0, root.clientHeight - 176) / Math.max(1, track.clientHeight), 1);
    const scale = state.scale > 0 && state.scale <= maxScale && state.padding + width * state.scale <= viewport - 16 ? state.scale : maxScale;
    const padding = state.scale === scale ? state.padding : Math.max((viewport - width * scale) / 2, 16);
    track.style.transformOrigin = `${root.dir === "rtl" ? "right" : "left"} center`;
    track.style.transform = `translate3d(${root.dir === "rtl" ? -padding : padding}px, 0, 0) scale(${scale})`;
    const nodes = elements();
    state = {
      scale,
      padding,
      contentHeight: track.clientHeight * scale,
      regions: nodes.map((node) => {
        const id = idOf(node);
        return {
          id,
          movable: offers(node) || runOf(node).length > 1,
          width: node.offsetWidth * scale,
          label: typeof config === "object" ? config.regionLabel?.(id) ?? node.getAttribute("aria-label") ?? id : node.getAttribute("aria-label") ?? id
        };
      })
    };
    if (overlay) {
      const bounds = root.getBoundingClientRect();
      const focused = overlay.contains(document.activeElement) ? document.activeElement?.getAttribute("data-atlas-overview-target") : null;
      overlay.replaceChildren(...nodes.map((node, index) => {
        const box = node.getBoundingClientRect();
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.atlasOverviewTarget = idOf(node);
        button.setAttribute("aria-label", state.regions[index].label);
        button.style.cssText = `left:${box.left - bounds.left}px;top:${box.top - bounds.top}px;width:${box.width}px;height:${box.height}px`;
        button.textContent = state.regions[index].label;
        button.onclick = () => {
          if (dragged)
            dragged = false;
          else
            exit(idOf(node));
        };
        if (state.regions[index].movable) {
          button.dataset.atlasMovable = "";
          button.onpointerdown = (event) => press(event, node, button);
          if (!dropOptions())
            button.onkeydown = (event) => nudge(event, node);
        }
        return button;
      }));
      if (focused)
        [...overlay.querySelectorAll("button")].find((button) => button.dataset.atlasOverviewTarget === focused)?.focus({ preventScroll: true });
    }
    const before = landing;
    landing = null;
    before?.forEach((from, surface) => settle(surface, from));
    notify();
  };
  const schedule = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(measure);
  };
  const keydown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      if (drag)
        drag();
      else
        exit();
    }
  };
  const enter = () => {
    if (state || options() === false)
      return;
    controller.suspend();
    focus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    inert = track.inert;
    track.inert = true;
    transition = track.style.transition;
    origin = track.style.transformOrigin;
    track.style.transition = "none";
    track.style.transformOrigin = `${root.dir === "rtl" ? "right" : "left"} center`;
    state = { scale: 0, padding: 16, contentHeight: 0, regions: [] };
    root.dataset.atlasOverview = "";
    const config = options();
    if (typeof config !== "object" || config.renderOverlay !== false) {
      overlay = document.createElement("div");
      overlay.dataset.atlasOverviewOverlay = "";
      overlay.setAttribute("role", "group");
      overlay.setAttribute("aria-label", typeof config === "object" ? config.label ?? "Overview" : "Overview");
      root.append(overlay);
    }
    measure();
    observer = new ResizeObserver(schedule);
    observer.observe(root);
    elements().forEach((node) => observer.observe(node));
    mutation = new MutationObserver(() => {
      elements().forEach((node) => observer?.observe(node));
      schedule();
    });
    mutation.observe(track, { childList: true });
    root.ownerDocument.addEventListener("keydown", keydown, true);
    overlay?.querySelector("button")?.focus({ preventScroll: true });
  };
  const exit = (id) => {
    if (!state)
      return;
    drag?.();
    const target = id && controller.getOrder().includes(id) ? id : controller.getState().activeRegion;
    const selected = controller.getGeometry().selected;
    cancelAnimationFrame(frame);
    observer?.disconnect();
    mutation?.disconnect();
    root.ownerDocument.removeEventListener("keydown", keydown, true);
    overlay?.remove();
    overlay = null;
    delete root.dataset.atlasOverview;
    track.inert = inert;
    track.style.transition = transition;
    track.style.transformOrigin = origin;
    state = null;
    controller.resume(target ? undefined : selected);
    if (target && controller.getOrder().includes(target))
      controller.goTo(target, { instant: true });
    notify();
    if (focus?.isConnected && !focus.closest("[inert]"))
      focus.focus({ preventScroll: true });
  };
  const doubleClick = (event) => {
    if (options() === false || !(event.target instanceof Element))
      return;
    if (event.target.closest("button,a,input,textarea,select,[contenteditable=true],[role=button]"))
      return;
    const config = options();
    const target = typeof config === "object" ? config.footer : undefined;
    const footer = typeof target === "function" ? target() : target;
    const rect = root.getBoundingClientRect();
    const inset = Number.parseFloat(root.style.getPropertyValue("--atlas-inset-bottom")) || 0;
    const inBottom = event.clientX >= rect.left && event.clientX <= rect.right && event.clientY >= rect.bottom - inset && event.clientY <= rect.bottom;
    if (!footer?.contains(event.target) && !inBottom)
      return;
    event.preventDefault();
    state ? exit() : enter();
  };
  root.ownerDocument.addEventListener("dblclick", doubleClick);
  return {
    enabled: () => options() !== false,
    update() {
      if (options() === false)
        exit();
      else if (state)
        measure();
    },
    enter,
    exit,
    toggle() {
      state ? exit() : enter();
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      root.ownerDocument.removeEventListener("dblclick", doubleClick);
      exit();
      listeners.clear();
    }
  };
}

// src/pagination.ts
function paginationPages(geometry) {
  return geometry.groups.flatMap((group, snap) => {
    const regions = group.map((index) => geometry.regions[index]).filter((node) => {
      if (!node.hasAttribute("data-atlas-region") || node.hasAttribute("data-atlas-navigation") || node.getAttribute("data-atlas-collapsed") === "true")
        return false;
      const explicit = node.getAttribute("data-atlas-pagination");
      return explicit === "true" || explicit !== "false" && !node.hasAttribute("data-atlas-leading") && !node.hasAttribute("data-atlas-trailing");
    });
    return regions.length ? [{ snap, regions: regions.map((node) => node.dataset.atlasRegion) }] : [];
  });
}
function attachPagination(controller, options, onLayout = () => {}) {
  const nav = document.createElement("nav");
  nav.dataset.atlasPageDots = "";
  const wrapper = document.createElement("div");
  wrapper.dataset.atlasFooterNavigation = "";
  wrapper.append(nav);
  controller.root.append(wrapper);
  let signature = "";
  const render = () => {
    const config = options();
    if (config === false) {
      wrapper.remove();
      onLayout();
      return;
    }
    const target = typeof config === "object" ? config.container : undefined;
    const container = (typeof target === "function" ? target() : target) ?? controller.root;
    if (wrapper.parentElement !== container)
      container.append(wrapper);
    const geometry = controller.getGeometry();
    const pages = paginationPages(geometry);
    nav.hidden = pages.length <= 1;
    wrapper.hidden = nav.hidden;
    nav.setAttribute("aria-label", typeof config === "object" ? config.label ?? "Pages" : "Pages");
    const labels = pages.map((_, index) => typeof config === "object" ? config.pageLabel?.(index) ?? `Page ${index + 1}` : `Page ${index + 1}`);
    const next = JSON.stringify([pages, labels]);
    if (next !== signature) {
      signature = next;
      nav.replaceChildren(...pages.map((page, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.setAttribute("aria-label", labels[index]);
        button.append(document.createElement("span"));
        button.firstElementChild.setAttribute("aria-hidden", "true");
        button.onclick = () => controller.goToSnap(page.snap);
        button.onkeydown = (event) => {
          const rtl = controller.root.dir === "rtl";
          const target = event.key === "Home" ? 0 : event.key === "End" ? pages.length - 1 : event.key === (rtl ? "ArrowLeft" : "ArrowRight") ? Math.min(pages.length - 1, index + 1) : event.key === (rtl ? "ArrowRight" : "ArrowLeft") ? Math.max(0, index - 1) : null;
          if (target === null)
            return;
          event.preventDefault();
          event.stopPropagation();
          controller.goToSnap(pages[target].snap);
          nav.children[target].focus({
            preventScroll: true
          });
        };
        return button;
      }));
    }
    pages.forEach((page, index) => {
      const button = nav.children[index];
      if (page.snap === geometry.selected)
        button.setAttribute("aria-current", "page");
      else
        button.removeAttribute("aria-current");
    });
    onLayout();
  };
  const stop = controller.subscribe(render);
  controller.on("reInit", render);
  const observer = new MutationObserver(render);
  observer.observe(controller.track, {
    subtree: true,
    attributes: true,
    attributeFilter: ["data-atlas-pagination", "data-atlas-collapsed", "data-atlas-leading", "data-atlas-trailing"]
  });
  render();
  return {
    render,
    dispose() {
      stop();
      controller.off("reInit", render);
      observer.disconnect();
      wrapper.remove();
    }
  };
}

// src/dom.ts
function isViewportResize2(root, entries) {
  return entries.some((entry) => entry.target === root.querySelector("[data-atlas-track]"));
}
function createAtlas2(root, initial = {}) {
  const initialAtlas = root.getAttribute("data-atlas");
  root.setAttribute("data-atlas", "");
  const initialDirection = root.getAttribute("dir");
  const initialViewport = root.getAttribute("data-atlas-viewport");
  root.setAttribute("data-atlas-viewport", "");
  let options = {
    ...initial,
    direction: initial.direction ?? (getComputedStyle(root).direction === "rtl" ? "rtl" : "ltr")
  };
  root.dir = options.direction;
  const initialStyle = root.getAttribute("style");
  const initialPinned = root.getAttribute("data-atlas-navigation-pinned");
  const initialRail = root.getAttribute("data-atlas-reserve-leading-rail");
  const hasFooter = () => [...root.querySelectorAll("[data-atlas-footer], [data-atlas-footer-navigation]")].some((node) => node.closest("[data-atlas]") === root && !node.hidden && getComputedStyle(node).display !== "none");
  let layout = applyLayout2(root, options, hasFooter());
  const track = root.querySelector("[data-atlas-track]");
  if (!track)
    throw new Error("Atlas requires a data-atlas-track element");
  const readRegions = () => {
    const nodes = options.regions ? [...track.querySelectorAll(options.regions)] : [...track.children];
    const ids = nodes.flatMap((node) => node.dataset.atlasRegion ? [node.dataset.atlasRegion] : []);
    if (!ids.length || new Set(ids).size !== ids.length)
      throw new Error("Atlas region IDs must be nonempty and unique");
    return nodes;
  };
  let nodes = readRegions();
  let disposed = false;
  let suspended = false;
  let moving = false;
  let restoring = false;
  const listeners = new Set;
  const original = new Map;
  const api = EmblaCarousel(root, {
    container: track,
    axis: "x",
    direction: options.direction ?? "ltr",
    align: "start",
    slides: options.regions,
    containScroll: options.contain === false ? false : "keepSnaps",
    slidesToScroll: options.groupRegions === false ? 1 : "auto",
    watchResize: (_api, entries) => {
      if (suspended || options.watchResize === false)
        return false;
      if (typeof options.watchResize === "function") {
        options.watchResize(root, entries);
        return false;
      }
      return true;
    },
    watchSlides: () => !suspended && options.watchRegions !== false,
    watchDrag: false
  });
  const foreignAt = (x, y) => {
    const bounds = root.getBoundingClientRect();
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom)
      return false;
    const top = root.ownerDocument.elementFromPoint?.(x, y) ?? null;
    return top !== null && !root.contains(top);
  };
  let pointer = null;
  const follow = (event) => {
    pointer = { x: event.clientX, y: event.clientY };
  };
  const unfollow = (event) => {
    if (event.relatedTarget === null)
      pointer = null;
  };
  const covered = () => {
    const bounds = root.getBoundingClientRect();
    if (!foreignAt(bounds.left + bounds.width / 2, bounds.top + bounds.height / 2))
      return false;
    return pointer === null || pointer.x < bounds.left || pointer.x > bounds.right || pointer.y < bounds.top || pointer.y > bounds.bottom || foreignAt(pointer.x, pointer.y);
  };
  const halted = () => suspended || root.closest("[inert]") !== null || !!options.blocked?.();
  const blocked = () => halted() || covered();
  window.addEventListener("pointermove", follow, {
    capture: true,
    passive: true
  });
  window.addEventListener("pointerout", unfollow, true);
  let input = attachInput(api, blocked, options.flickMinIndex, options.panButton);
  const hover = attachHoverNavigation(root, api, () => options, halted, foreignAt, (peeking) => options.onNavigationChange?.(peeking));
  const idsAt = (index) => (api.internalEngine().slideRegistry[index] ?? []).flatMap((i) => nodes[i]?.dataset.atlasRegion ? [nodes[i].dataset.atlasRegion] : []);
  let state = {
    activeRegion: null,
    visibleRegions: [],
    moving: false
  };
  let requested = options.initialRegion ?? null;
  const publish = () => {
    if (disposed || restoring)
      return;
    const visibleRegions = idsAt(api.selectedScrollSnap());
    const activeRegion = requested && visibleRegions.includes(requested) ? requested : visibleRegions[0] ?? null;
    requested = activeRegion;
    for (const node of nodes) {
      if (options.manageInert === false || !node.dataset.atlasRegion)
        continue;
      if (!original.has(node))
        original.set(node, {
          inert: node.inert,
          hidden: node.getAttribute("aria-hidden")
        });
      const visible = visibleRegions.includes(node.dataset.atlasRegion);
      if (node.inert !== !visible)
        node.inert = !visible;
      const hidden = String(!visible);
      if (node.getAttribute("aria-hidden") !== hidden)
        node.setAttribute("aria-hidden", hidden);
    }
    if (state.activeRegion === activeRegion && state.moving === moving && state.visibleRegions.join("\x00") === visibleRegions.join("\x00"))
      return;
    state = Object.freeze({
      activeRegion,
      visibleRegions: Object.freeze(visibleRegions),
      moving
    });
    listeners.forEach((listener) => listener(state));
  };
  const snapFor = (id) => {
    const node = nodes.findIndex((node) => node.dataset.atlasRegion === id);
    if (node === -1)
      return -1;
    return api.internalEngine().slideRegistry.findIndex((group) => group.includes(node));
  };
  const goTo = (region, settings = {}) => {
    if (disposed)
      throw new Error("Atlas is destroyed");
    const snap = snapFor(region);
    if (snap < 0)
      throw new Error(`Unknown Atlas region: ${region}`);
    if (suspended)
      return;
    input.cancel();
    requested = region;
    const instant = settings.instant ?? root.ownerDocument.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches;
    moving = !instant && snap !== api.selectedScrollSnap();
    const wasRestoring = restoring;
    if (instant)
      restoring = true;
    api.scrollTo(snap, instant);
    restoring = wasRestoring;
    if (instant)
      moving = false;
    publish();
  };
  const select = () => publish();
  const scroll = () => {
    moving = true;
    publish();
  };
  const settle = () => {
    moving = false;
    publish();
  };
  const rebuild = () => {
    if (suspended)
      return;
    const previous = state.activeRegion;
    const previousIndex = nodes.findIndex((node) => node.dataset.atlasRegion === previous);
    nodes = readRegions();
    const replacement = previous && snapFor(previous) >= 0 ? previous : nodes.slice(Math.max(0, previousIndex)).find((node) => node.dataset.atlasRegion)?.dataset.atlasRegion ?? nodes.toReversed().find((node) => node.dataset.atlasRegion)?.dataset.atlasRegion;
    if (replacement) {
      requested = replacement;
      api.scrollTo(snapFor(replacement), true);
    }
    moving = false;
    publish();
  };
  api.on("select", select).on("scroll", scroll).on("settle", settle).on("reInit", rebuild);
  const keydown = (event) => {
    if (event.target !== root || blocked() || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key))
      return;
    event.preventDefault();
    input.cancel();
    const direction = options.direction === "rtl" ? -1 : 1;
    const next = event.key === "Home" ? 0 : event.key === "End" ? api.scrollSnapList().length - 1 : api.selectedScrollSnap() + (event.key === "ArrowRight" ? direction : -direction);
    const snap = Math.max(0, Math.min(next, api.scrollSnapList().length - 1));
    const region = idsAt(snap)[0];
    if (region)
      goTo(region);
  };
  root.addEventListener("keydown", keydown);
  const observer = new MutationObserver(() => {
    if (halted())
      input.cancel();
  });
  observer.observe(root.ownerDocument.body, {
    subtree: true,
    attributes: true,
    attributeFilter: ["inert"]
  });
  if (options.initialRegion)
    goTo(options.initialRegion, { instant: true });
  else
    publish();
  const controller = {
    get overview() {
      return overview;
    },
    getPagination() {
      return paginationPages(controller.getGeometry());
    },
    getOrder: () => readRegions().flatMap((node) => node.dataset.atlasRegion ? [node.dataset.atlasRegion] : []),
    move(region, index) {
      if (disposed)
        throw new Error("Atlas is destroyed");
      const regions = readRegions().filter((node) => node.dataset.atlasRegion);
      const node = regions.find((node) => node.dataset.atlasRegion === region);
      if (!node)
        throw new Error(`Unknown Atlas region: ${region}`);
      const rest = regions.filter((other) => other !== node);
      if (!Number.isInteger(index) || index < 0 || index > rest.length)
        throw new RangeError(`Atlas region index out of range: ${index}`);
      if (regions.indexOf(node) === index)
        return;
      if (index < rest.length)
        rest[index].before(node);
      else
        rest[index - 1].after(node);
      if (!suspended && options.watchRegions === false)
        api.reInit();
    },
    root,
    track,
    getGeometry() {
      const engine = api.internalEngine();
      return {
        selected: api.selectedScrollSnap(),
        groups: engine.slideRegistry.map((group) => [...group]),
        snaps: [...api.scrollSnapList()],
        offsets: engine.scrollSnaps.map((value) => value * (options.direction === "rtl" ? -1 : 1)),
        regions: [...api.slideNodes()],
        location: engine.location.get() * (options.direction === "rtl" ? -1 : 1),
        target: engine.target.get() * (options.direction === "rtl" ? -1 : 1),
        progress: api.scrollProgress()
      };
    },
    goToSnap(index, settings = {}) {
      const ids = idsAt(index);
      const region = requested && ids.includes(requested) ? requested : ids[0];
      if (!region)
        throw new Error(`Unknown Atlas snap: ${index}`);
      if (overview.getState())
        overview.exit(region);
      else
        goTo(region, settings);
    },
    on(event, listener) {
      api.on(event, listener);
      return controller;
    },
    off(event, listener) {
      api.off(event, listener);
      return controller;
    },
    cancelInput: () => input.cancel(),
    suspend() {
      if (disposed || suspended)
        return;
      input.cancel();
      suspended = true;
      const engine = api.internalEngine();
      engine.animation.stop();
      engine.target.set(engine.location.get());
      engine.translate.to(engine.location.get());
      moving = false;
      publish();
    },
    resume(index) {
      if (disposed)
        return;
      suspended = false;
      api.reInit();
      if (index !== undefined)
        controller.goToSnap(index, { instant: true });
    },
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    goTo(region, settings) {
      if (overview.getState())
        overview.exit(region);
      else
        goTo(region, settings);
    },
    update(next) {
      if (disposed)
        return;
      const old = options;
      options = {
        ...options,
        ...next,
        direction: next.direction ?? options.direction
      };
      root.dir = options.direction;
      const nextLayout = applyLayout2(root, options, hasFooter());
      const layoutChanged = JSON.stringify(layout) !== JSON.stringify(nextLayout);
      layout = nextLayout;
      hover.update();
      pagination?.render();
      if (old.direction !== options.direction || layoutChanged || options.overview === false)
        overview.update();
      if (old.trackpadEnabled && !options.trackpadEnabled || old.trackpadAvailable && !options.trackpadAvailable)
        input.cancel();
      if (old.flickMinIndex !== options.flickMinIndex || old.panButton !== options.panButton) {
        input.dispose();
        input = attachInput(api, blocked, options.flickMinIndex, options.panButton);
      }
      if (!suspended && (old.direction !== options.direction || layoutChanged)) {
        restoring = true;
        input.cancel();
        api.reInit({ direction: options.direction ?? "ltr" });
        restoring = false;
        rebuild();
      }
    },
    refresh(next = {}) {
      if (disposed || suspended)
        return;
      options = { ...options, ...next };
      root.dir = options.direction;
      api.reInit({ direction: options.direction });
    },
    gesture(event) {
      if (!disposed && options.trackpadEnabled && options.trackpadAvailable)
        input.gesture(event);
    },
    destroy() {
      if (disposed)
        return;
      overview.dispose();
      pagination?.dispose();
      disposed = true;
      observer.disconnect();
      footerObserver.disconnect();
      hover.dispose();
      window.removeEventListener("pointermove", follow, true);
      window.removeEventListener("pointerout", unfollow, true);
      root.removeEventListener("keydown", keydown);
      input.dispose();
      api.destroy();
      listeners.clear();
      if (initialDirection === null)
        root.removeAttribute("dir");
      else
        root.setAttribute("dir", initialDirection);
      if (initialStyle === null)
        root.removeAttribute("style");
      else
        root.setAttribute("style", initialStyle);
      for (const [key, value] of [
        ["data-atlas", initialAtlas],
        ["data-atlas-viewport", initialViewport],
        ["data-atlas-navigation-pinned", initialPinned],
        ["data-atlas-reserve-leading-rail", initialRail]
      ]) {
        if (value === null)
          root.removeAttribute(key);
        else
          root.setAttribute(key, value);
      }
      for (const [node, attributes] of original) {
        node.inert = attributes.inert;
        if (attributes.hidden === null)
          node.removeAttribute("aria-hidden");
        else
          node.setAttribute("aria-hidden", attributes.hidden);
      }
    }
  };
  const overview = createOverview(controller, () => options.overview ?? true);
  const syncFooter = () => {
    if (disposed)
      return;
    const bottom = options.insetBottom ?? (hasFooter() ? 32 : layout.gutter * 2);
    if (layout.insetBottom === bottom)
      return;
    layout.insetBottom = bottom;
    root.style.setProperty("--atlas-inset-bottom", `${bottom}px`);
    overview.update();
  };
  const footerSelector = "[data-atlas-footer], [data-atlas-footer-navigation]";
  const holdsFooter = (nodes) => [...nodes].some((node) => node instanceof Element && (node.matches(footerSelector) || node.querySelector(footerSelector) !== null));
  const footerObserver = new MutationObserver((records) => {
    if (records.some((record) => record.type === "childList" ? holdsFooter(record.addedNodes) || holdsFooter(record.removedNodes) : record.attributeName === "data-atlas-footer" || record.target instanceof Element && record.target.matches(footerSelector)))
      syncFooter();
  });
  footerObserver.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["hidden", "class", "style", "data-atlas-footer"]
  });
  const pagination = attachPagination(controller, () => options.pagination ?? true, syncFooter);
  syncFooter();
  return controller;
}
function observeTrackpad2(source, onAvailability, onError, intervalMs = 5000) {
  let disposed = false;
  let pending = false;
  const refresh = async () => {
    if (disposed || pending || document.hidden)
      return;
    pending = true;
    try {
      const available = await source.available();
      if (!disposed)
        onAvailability(available);
    } catch (error) {
      if (!disposed) {
        onAvailability(false);
        onError(error);
      }
    } finally {
      pending = false;
    }
  };
  const onFocus = () => void refresh();
  onFocus();
  window.addEventListener("focus", onFocus);
  document.addEventListener("visibilitychange", onFocus);
  const interval = window.setInterval(onFocus, intervalMs);
  return () => {
    disposed = true;
    window.clearInterval(interval);
    window.removeEventListener("focus", onFocus);
    document.removeEventListener("visibilitychange", onFocus);
  };
}
function connectTrackpad2(controller, source, onError, onAvailability) {
  let disposed = false;
  let unlisten;
  controller.update({ trackpadAvailable: false });
  const stop = observeTrackpad2(source, (available) => {
    controller.update({ trackpadAvailable: available });
    onAvailability?.(available);
  }, onError);
  Promise.resolve().then(() => source.subscribe((event) => {
    if (!disposed)
      controller.gesture(event);
  })).then((cleanup) => {
    if (disposed)
      cleanup();
    else
      unlisten = cleanup;
  }).catch((error) => {
    if (!disposed) {
      stop();
      controller.update({ trackpadAvailable: false });
      onError(error);
    }
  });
  return () => {
    disposed = true;
    stop();
    unlisten?.();
    controller.update({ trackpadAvailable: false });
  };
}

export { isViewportResize2, createAtlas2, observeTrackpad2, connectTrackpad2 };
