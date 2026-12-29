import { expect, type Page, test } from "@playwright/test"

import type { AtlasController, AtlasDrop } from "../src/dom"

declare global {
  interface Window {
    atlas: AtlasController
    drops: AtlasDrop[]
  }
}

// Entering the overview animates the footer inset, and the thumbnails are laid out again on every frame of it.
async function settled(page: Page) {
  await page.evaluate(async () => {
    const frame = () => new Promise((resolve) => requestAnimationFrame(resolve))
    const read = () => JSON.stringify(window.atlas.root.getBoundingClientRect()) + window.atlas.track.clientHeight
    for (let still = 0, last = ""; still < 6; await frame()) {
      const next = read()
      still = next === last ? still + 1 : 0
      last = next
    }
  })
}

async function open(page: Page, direction: "ltr" | "rtl") {
  await page.goto("/")
  await expect(page.locator("html")).toHaveAttribute("data-ready", "dom")
  await page.evaluate((direction) => {
    const { track } = window.atlas
    for (const id of ["workspace", "second", "third"]) {
      const region =
        track.querySelector<HTMLElement>(`[data-atlas-region="${id}"]`) ??
        track.appendChild(document.createElement("section"))
      region.dataset.atlasRegion = id
      const surface = document.createElement("div")
      surface.dataset.atlasSurface = ""
      surface.textContent = id
      region.replaceChildren(surface)
    }
    window.drops = []
    window.atlas.update({
      direction,
      overview: {
        drop: {
          // The workspace can be joined on either side; the others only trade places; "third" takes nothing from "second".
          zones: (from, to) =>
            [from, to].some((id) => id === "leading" || id === "navigation")
              ? []
              : to === "workspace"
                ? ["start", "end", "swap"]
                : from === "second" && to === "third"
                  ? []
                  : ["swap"],
          onDrop: (drop) => window.drops.push(drop),
          label: (zone) => `drop ${zone}`
        }
      }
    })
    window.atlas.refresh()
    window.atlas.goTo("workspace", { instant: true })
    window.atlas.overview.enter()
  }, direction)
  await expect(page.locator("[data-atlas-overview-overlay] button")).toHaveCount(5)
  await settled(page)
}

const tile = (page: Page, id: string) => page.locator(`[data-atlas-overview-target="${id}"]`)

async function carry(page: Page, id: string, onto: string, along: number) {
  await settled(page)
  const from = (await tile(page, id).boundingBox())!
  const to = (await tile(page, onto).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  await page.mouse.move(to.x + to.width * along, to.y + to.height / 2, { steps: 6 })
}

for (const direction of ["ltr", "rtl"] as const) {
  test(`a carried thumbnail shows what each tile offers and drops on a zone ${direction}`, async ({ page }) => {
    await open(page, direction)
    expect(
      await page.evaluate(() => window.atlas.overview.getState()!.regions.map((region) => region.movable))
    ).toEqual([false, false, true, true, true])
    await carry(page, "second", "workspace", 0.1)
    await expect(page.locator("[data-atlas-overview-overlay]")).toHaveAttribute("data-atlas-drag-from", "second")
    await expect(tile(page, "second")).toHaveAttribute("data-atlas-destination", "source")
    await expect(tile(page, "leading")).toHaveAttribute("data-atlas-destination", "none")
    await expect(tile(page, "third")).toHaveAttribute("data-atlas-destination", "none")
    await expect(tile(page, "workspace")).toHaveAttribute("data-atlas-destination", "start end swap")
    // The side follows the layout direction: the left edge is the start only left to right.
    const side = direction === "ltr" ? "start" : "end"
    await expect(tile(page, "workspace")).toHaveAttribute("data-atlas-drop-zone", side)
    await expect(tile(page, "workspace")).toHaveAttribute("data-atlas-drop-label", `drop ${side}`)
    // The live surface is carried in the top layer; its region keeps its place.
    const lifted = page.locator('[data-atlas-region="second"] > [data-atlas-surface]')
    await expect(lifted).toHaveAttribute("data-atlas-lifted", "")
    expect(await lifted.evaluate((node) => node.matches(":popover-open"))).toBe(true)
    const workspace = (await tile(page, "workspace").boundingBox())!
    await page.mouse.move(workspace.x + workspace.width / 2, workspace.y + workspace.height / 2)
    await expect(tile(page, "workspace")).toHaveAttribute("data-atlas-drop-zone", "swap")
    await page.mouse.move(workspace.x + workspace.width * 0.9, workspace.y + workspace.height / 2)
    await page.mouse.up()
    expect(await page.evaluate(() => window.drops)).toEqual([
      { from: "second", to: "workspace", zone: direction === "ltr" ? "end" : "start" }
    ])
    // Nothing of the drag is left behind, and ending it does not leave the overview.
    await expect(
      page.locator("[data-atlas-lifted], [data-atlas-destination], [data-atlas-drop-zone], [popover]")
    ).toHaveCount(0)
    await expect(page.locator("[data-atlas-overview-overlay]")).not.toHaveAttribute("data-atlas-drag-from")
    expect(await page.evaluate(() => window.atlas.overview.getState() !== null)).toBe(true)
  })
}

test("a tile that offers nothing, Escape and a release outside drop nothing", async ({ page }) => {
  await open(page, "ltr")
  await carry(page, "second", "third", 0.5)
  await expect(tile(page, "third")).not.toHaveAttribute("data-atlas-drop-zone")
  await page.mouse.up()
  await carry(page, "third", "workspace", 0.5)
  await expect(tile(page, "workspace")).toHaveAttribute("data-atlas-drop-zone", "swap")
  await page.keyboard.press("Escape")
  await page.mouse.up()
  await carry(page, "third", "workspace", 0.5)
  await page.mouse.move(5, 5)
  await page.mouse.up()
  expect(await page.evaluate(() => window.drops)).toEqual([])
  await expect(page.locator("[data-atlas-lifted], [data-atlas-destination], [popover]")).toHaveCount(0)
  expect(await page.evaluate(() => window.atlas.overview.getState() !== null)).toBe(true)
  // A fixed screen cannot be picked up, and a plain click still opens a region.
  await carry(page, "leading", "workspace", 0.5)
  await expect(page.locator("[data-atlas-overview-overlay]")).not.toHaveAttribute("data-atlas-drag-from")
  await page.mouse.up()
  await page.evaluate(() => window.atlas.overview.enter())
  await tile(page, "third").click()
  expect(await page.evaluate(() => window.atlas.getState().activeRegion)).toBe("third")
})

test("a host that swaps on drop sees its surfaces animate to where they land", async ({ page }) => {
  await open(page, "ltr")
  await page.evaluate(() => {
    window.atlas.update({
      overview: {
        drop: {
          zones: (from, to) => (to === "leading" || to === "navigation" || from === "leading" ? [] : ["swap"]),
          onDrop: ({ from, to }) => {
            const order = window.atlas.getOrder()
            const a = order.indexOf(from)
            const b = order.indexOf(to)
            window.atlas.move(from, b)
            window.atlas.move(to, a)
          }
        }
      }
    })
  })
  await carry(page, "workspace", "third", 0.5)
  await page.mouse.up()
  expect(await page.evaluate(() => window.atlas.getOrder())).toEqual(["leading", "third", "second", "workspace"])
  await expect
    .poll(() => page.evaluate(() => document.querySelector("[data-atlas-surface]")!.getAnimations().length))
    .toBeGreaterThan(0)
})

test("reorder and drop cannot both be set", async ({ page }) => {
  await open(page, "ltr")
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await page.evaluate(() => {
    window.atlas.overview.exit()
    window.atlas.update({ overview: { reorder: true, drop: { zones: () => ["swap"], onDrop: () => {} } } })
    try {
      window.atlas.overview.enter()
    } catch (error) {
      window.drops.push({ from: (error as Error).message, to: "", zone: "swap" })
    }
  })
  expect(await page.evaluate(() => window.drops[0]?.from)).toBe("Atlas overview takes either reorder or drop")
})
