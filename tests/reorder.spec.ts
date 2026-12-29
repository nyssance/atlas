import { expect, type Page, test } from "@playwright/test"

import type { AtlasController, AtlasReorder } from "../src/dom"

declare global {
  interface Window {
    atlas: AtlasController
    moves: AtlasReorder[]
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

async function open(page: Page, direction: "ltr" | "rtl", host = false) {
  await page.goto("/")
  await expect(page.locator("html")).toHaveAttribute("data-ready", "dom")
  await page.evaluate(
    ({ direction, host }) => {
      const { track } = window.atlas
      for (const id of ["second", "third"]) {
        const region = document.createElement("section")
        region.dataset.atlasRegion = id
        track.append(region)
      }
      window.moves = []
      window.atlas.update({
        direction,
        overview: { reorder: host ? (move) => window.moves.push(move) : true }
      })
      window.atlas.refresh()
      window.atlas.goTo("workspace", { instant: true })
      window.atlas.overview.enter()
    },
    { direction, host }
  )
  await expect(page.locator("[data-atlas-overview-overlay] button")).toHaveCount(5)
  await settled(page)
}

const thumbnail = (page: Page, id: string) => page.locator(`[data-atlas-overview-target="${id}"]`)

async function drag(page: Page, id: string, onto: string, release = true) {
  // The thumbnails are laid out again a frame after a move.
  await settled(page)
  const from = (await thumbnail(page, id).boundingBox())!
  const to = (await thumbnail(page, onto).boundingBox())!
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
  await page.mouse.down()
  const edge = to.x > from.x ? to.x + to.width - 4 : to.x + 4
  await page.mouse.move(edge, to.y + to.height / 2, { steps: 8 })
  if (release) await page.mouse.up()
}

const order = (page: Page) => page.evaluate(() => window.atlas.getOrder())

for (const direction of ["ltr", "rtl"] as const) {
  test(`dragging a thumbnail moves its region ${direction}`, async ({ page }) => {
    await open(page, direction)
    expect(
      await page.evaluate(() => window.atlas.overview.getState()!.regions.map((region) => region.movable))
    ).toEqual([false, false, true, true, true])
    await drag(page, "workspace", "third")
    expect(await order(page)).toEqual(["leading", "second", "third", "workspace"])
    // The thumbnails follow the new order and the click that ends a drag does not leave the overview.
    await expect
      .poll(() =>
        page.evaluate(() =>
          [...document.querySelectorAll<HTMLElement>("[data-atlas-overview-target]")].map(
            (button) => button.dataset.atlasOverviewTarget
          )
        )
      )
      .toEqual(["leading", "navigation", "second", "third", "workspace"])
    expect(await page.evaluate(() => window.atlas.overview.getState() !== null)).toBe(true)
    expect(await page.evaluate(() => window.atlas.track.querySelector("[style*=translate]"))).toBeNull()
    await drag(page, "third", "second")
    expect(await order(page)).toEqual(["leading", "third", "second", "workspace"])
    // A fixed screen is not a place to drop on, and it cannot be picked up.
    await drag(page, "third", "leading")
    await drag(page, "leading", "workspace")
    expect(await order(page)).toEqual(["leading", "third", "second", "workspace"])
    await page.keyboard.press("Escape")
    expect(await page.evaluate(() => window.atlas.getState().activeRegion)).toBe("workspace")
    await page.evaluate(() => window.atlas.overview.enter())
    await thumbnail(page, "second").click()
    expect(await page.evaluate(() => window.atlas.getState().activeRegion)).toBe("second")
  })
}

test("Escape and a short press leave the order alone", async ({ page }) => {
  await open(page, "ltr")
  await drag(page, "workspace", "third", false)
  await expect(thumbnail(page, "workspace")).toHaveAttribute("data-atlas-dragging", "")
  await page.keyboard.press("Escape")
  await page.mouse.up()
  expect(await order(page)).toEqual(["leading", "workspace", "second", "third"])
  expect(await page.evaluate(() => window.atlas.overview.getState() !== null)).toBe(true)
  await thumbnail(page, "second").click()
  expect(await page.evaluate(() => window.atlas.overview.getState())).toBeNull()
  expect(await page.evaluate(() => window.atlas.getState().activeRegion)).toBe("second")
})

test("the keyboard moves a focused thumbnail and keeps focus on it", async ({ page }) => {
  await open(page, "ltr")
  await thumbnail(page, "workspace").focus()
  await page.keyboard.press("Alt+ArrowRight")
  await expect.poll(() => order(page)).toEqual(["leading", "second", "workspace", "third"])
  await expect(thumbnail(page, "workspace")).toBeFocused()
  await page.keyboard.press("Alt+ArrowLeft")
  await page.keyboard.press("Alt+ArrowLeft")
  expect(await order(page)).toEqual(["leading", "workspace", "second", "third"])
})

test("a host that renders the regions receives the move and Atlas leaves the elements alone", async ({ page }) => {
  await open(page, "ltr", true)
  await drag(page, "third", "workspace")
  expect(await page.evaluate(() => window.moves)).toEqual([
    { id: "third", index: 1, order: ["leading", "third", "workspace", "second"] }
  ])
  expect(await order(page)).toEqual(["leading", "workspace", "second", "third"])
})

test("move places a region outside the overview and rejects what it cannot place", async ({ page }) => {
  await open(page, "ltr")
  await page.keyboard.press("Escape")
  await page.evaluate(() => window.atlas.move("third", 1))
  expect(await order(page)).toEqual(["leading", "third", "workspace", "second"])
  await expect.poll(() => page.evaluate(() => window.atlas.getState().activeRegion)).toBe("workspace")
  await page.evaluate(() => window.atlas.move("third", 3))
  expect(await order(page)).toEqual(["leading", "workspace", "second", "third"])
  expect(
    await page.evaluate(() => {
      try {
        window.atlas.move("third", 9)
      } catch (error) {
        return (error as Error).name
      }
    })
  ).toBe("RangeError")
})
