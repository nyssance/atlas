import { expect, test } from "@playwright/test"

test("default pagination excludes auxiliary regions and follows selection", async ({ page }) => {
  await page.goto("/")
  await expect(page.locator("html")).toHaveAttribute("data-ready", "dom")
  await page.evaluate(() => {
    window.atlas.update({ groupRegions: false, contain: false })
    const extra = document.createElement("section")
    extra.dataset.atlasRegion = "second"
    window.atlas.track.insertBefore(extra, window.atlas.track.querySelector("[data-atlas-trailing]"))
    window.atlas.refresh()
  })
  const dots = page.locator("[data-atlas-page-dots] button")
  await expect(dots).toHaveCount(2)
  await dots.nth(1).click()
  await expect(dots.nth(1)).toHaveAttribute("aria-current", "page")
  await dots.nth(1).press("Home")
  await expect(dots.nth(0)).toBeFocused()
  await expect(dots.nth(0)).toHaveAttribute("aria-current", "page")
  await page.evaluate(() => window.atlas.goTo("leading", { instant: true }))
  await expect(page.locator("[data-atlas-page-dots] [aria-current]")).toHaveCount(0)
  await page.evaluate(() => {
    window.atlas.track.querySelector("[data-atlas-leading]")!.setAttribute("data-atlas-pagination", "true")
  })
  await expect(dots).toHaveCount(3)
  // A collapsed region beside the leading screen does not give it a page.
  await page.evaluate(() => {
    window.atlas.track.querySelector("[data-atlas-leading]")!.removeAttribute("data-atlas-pagination")
    window.atlas.track.querySelector('[data-atlas-region="second"]')!.setAttribute("data-atlas-collapsed", "true")
  })
  await expect(dots).toHaveCount(1)
  await expect(page.locator("[data-atlas-page-dots]")).toBeHidden()
  await page.evaluate(() => window.atlas.update({ pagination: false }))
  await expect(page.locator("[data-atlas-footer-navigation]")).toHaveCount(0)
  await page.evaluate(() => window.atlas.destroy())
  await expect(page.locator("[data-atlas-page-dots]")).toHaveCount(0)
})

for (const split of [false, true]) {
  test(`returning to a ${split ? "split" : "single"} workspace highlights its page when navigation is first`, async ({
    page
  }) => {
    await page.goto("/")
    await expect(page.locator("html")).toHaveAttribute("data-ready", "dom")
    await page.evaluate((split) => {
      const { track } = window.atlas
      track.querySelector<HTMLElement>("[data-atlas-leading]")!.style.flexBasis = "100%"
      const nav = track.querySelector<HTMLElement>("[data-atlas-navigation]")!
      nav.dataset.atlasRegion = "navigation"
      nav.style.flexBasis = "20%"
      const workspace = track.querySelector<HTMLElement>('[data-atlas-region="workspace"]')!
      workspace.style.flexBasis = split ? "40%" : "80%"
      if (split) {
        const preview = document.createElement("section")
        preview.dataset.atlasRegion = "preview"
        preview.style.flexBasis = "40%"
        track.append(preview)
      }
      const second = document.createElement("section")
      second.dataset.atlasRegion = "second"
      second.style.flexBasis = "100%"
      track.append(second)
      window.atlas.refresh()
    }, split)
    const dots = page.locator("[data-atlas-page-dots] button")
    await expect(dots).toHaveCount(2)
    await dots.nth(1).click()
    await expect(dots.nth(1)).toHaveAttribute("aria-current", "page")
    await dots.first().click()
    await expect.poll(() => page.evaluate(() => window.atlas.getState().activeRegion)).toBe("navigation")
    await expect(dots.first()).toHaveAttribute("aria-current", "page")
    await expect(dots.nth(1)).not.toHaveAttribute("aria-current", "page")
  })
}
