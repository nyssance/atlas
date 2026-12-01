import { expect, test } from "@playwright/test";

for (const direction of ["ltr", "rtl"] as const) {
  test(`region geometry and overview transform ownership ${direction}`, async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "dom");
    const result = await page.evaluate(async (direction) => {
      window.atlas.update({ direction });
      window.atlas.goTo("workspace", { instant: true });
      const before = window.atlas.getGeometry();
      const transform = new DOMMatrix(
        getComputedStyle(window.atlas.track).transform,
      ).m41;
      window.atlas.suspend();
      window.atlas.track.style.transform = "translateX(18px) scale(0.4)";
      window.atlas.update({ gutter: 6 });
      window.atlas.refresh();
      await new Promise((resolve) => requestAnimationFrame(resolve));
      const overview = window.atlas.track.style.transform;
      window.atlas.resume(before.selected);
      const after = window.atlas.getGeometry();
      return {
        transform,
        target: before.target,
        offset: before.offsets[before.selected],
        overview,
        resumed: new DOMMatrix(getComputedStyle(window.atlas.track).transform)
          .m41,
        resumedOffset: after.offsets[after.selected],
        region: window.atlas.getState().activeRegion,
      };
    }, direction);
    expect(result.transform).toBeCloseTo(result.offset);
    expect(result.target).toBeCloseTo(result.offset);
    expect(result.overview).toBe("translateX(18px) scale(0.4)");
    expect(result.resumed).toBeCloseTo(result.resumedOffset);
    expect(result.region).toBe("workspace");
  });

  test(`navigation without a leading region and portaled menu retention ${direction}`, async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "dom");
    await page.evaluate((direction) => {
      document.querySelector("[data-atlas-leading]")!.remove();
      window.atlas.update({ direction, navigationPinned: false });
    }, direction);
    const root = page.locator("[data-atlas]");
    const box = (await root.boundingBox())!;
    await page.mouse.move(
      direction === "ltr" ? box.x + 2 : box.x + box.width - 2,
      box.y + 100,
    );
    await expect(root).toHaveAttribute("data-atlas-navigation-peeking", "");
    const surface = page.locator("[data-atlas-navigation-surface]");
    await expect(surface).not.toHaveAttribute("inert", "");
    await surface.evaluate((node) => node.setAttribute("data-popup-open", ""));
    await page.mouse.move(box.x + box.width / 2, box.y + 100);
    await page.keyboard.press("Escape");
    await expect(root).toHaveAttribute("data-atlas-navigation-peeking", "");
    await surface.evaluate((node) => node.removeAttribute("data-popup-open"));
    await expect(root).not.toHaveAttribute("data-atlas-navigation-peeking", "");
    await expect(root).toHaveAttribute("data-atlas-navigation-pinned", "false");

    // A control that discloses a popup holds the navigation; a tooltip's open trigger does not.
    const edge = direction === "ltr" ? box.x + 2 : box.x + box.width - 2;
    const control = (attributes: Record<string, string>) =>
      surface.evaluate((node, attributes) => {
        node.querySelector("#control")?.remove();
        const button = document.createElement("button");
        button.id = "control";
        for (const [name, value] of Object.entries(attributes))
          button.setAttribute(name, value);
        node.append(button);
      }, attributes);
    await page.mouse.move(edge, box.y + 100);
    await expect(root).toHaveAttribute("data-atlas-navigation-peeking", "");
    await control({ "aria-haspopup": "menu", "aria-expanded": "true" });
    await page.mouse.move(box.x + box.width / 2, box.y + 100);
    await page.waitForTimeout(200);
    await expect(root).toHaveAttribute("data-atlas-navigation-peeking", "");
    await control({ "data-popup-open": "" });
    await expect(root).not.toHaveAttribute("data-atlas-navigation-peeking", "");
    await page.mouse.move(edge, box.y + 100);
    await expect(root).toHaveAttribute("data-atlas-navigation-peeking", "");
    await page.mouse.move(box.x + box.width / 2, box.y + 100);
    await expect(root).not.toHaveAttribute("data-atlas-navigation-peeking", "");
  });

  test(`a layer on top keeps a revealed navigation and withholds hover ${direction}`, async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-ready", "dom");
    await page.evaluate((direction) => {
      document.querySelector("[data-atlas-leading]")!.remove();
      window.atlas.update({ direction, navigationPinned: false });
    }, direction);
    const root = page.locator("[data-atlas]");
    const box = (await root.boundingBox())!;
    const at = (inset: number) =>
      direction === "ltr" ? box.x + inset : box.x + box.width - inset;
    const y = box.y + 100;
    const edge = () => page.mouse.move(at(2), y);
    const inside = () => page.mouse.move(at(100), y);
    const center = () => page.mouse.move(box.x + box.width / 2, y);
    const content = () => page.mouse.move(at(box.width * 0.75), y);
    const peeking = () =>
      expect(root).toHaveAttribute("data-atlas-navigation-peeking", "");
    const hidden = () =>
      expect(root).not.toHaveAttribute("data-atlas-navigation-peeking", "");
    const layer = (id: string, style: string) =>
      page.evaluate(
        ([id, style]) => {
          const node = document.createElement("div");
          node.id = id;
          node.setAttribute("role", "dialog");
          node.setAttribute("data-open", "");
          node.style.cssText = `position:fixed;z-index:1000;${style}`;
          node.innerHTML = "<button>Inner</button>";
          document.body.append(node);
        },
        [id, style],
      );
    const remove = (id: string) =>
      page.evaluate((id) => document.querySelector(`#${id}`)!.remove(), id);

    // A popup that does not take the background over: opening it changes nothing, the pointer on it
    // keeps the navigation, and the pointer back on the content closes it as before.
    await edge();
    await peeking();
    await layer(
      "popup",
      `left:${box.x + box.width / 2 - 100}px;top:${y - 40}px;width:200px;height:120px`,
    );
    await inside();
    await page.waitForTimeout(200);
    await peeking();
    await center();
    await page.waitForTimeout(200);
    await peeking();
    await content();
    await hidden();
    await remove("popup");

    // A layer over the whole viewport: movement, presses, Escape and leaving the window are its own.
    await edge();
    await peeking();
    await layer("cover", "inset:0");
    await center();
    await page.mouse.down();
    await page.mouse.up();
    await page.locator("#cover button").focus();
    await page.keyboard.press("Escape");
    await page.evaluate(() => window.dispatchEvent(new Event("blur")));
    await page.waitForTimeout(200);
    await peeking();
    await expect(root).toHaveAttribute("data-atlas-navigation-pinned", "false");

    // The event that removes the layer does not also close the navigation.
    await inside();
    await page.evaluate(() => {
      document.addEventListener(
        "keydown",
        () => document.querySelector("#cover")!.remove(),
        { once: true },
      );
    });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(200);
    await peeking();
    await page.keyboard.press("Escape");
    await hidden();

    // Nothing is revealed under the layer; without it the same pointer position reveals.
    await content();
    await layer("cover", "inset:0");
    await edge();
    await page.waitForTimeout(300);
    await hidden();
    await remove("cover");
    await page.mouse.move(at(3), y);
    await peeking();
    await expect(root).toHaveAttribute("data-atlas-navigation-pinned", "false");
  });
}

test("a layer over the viewport withholds navigation input; a small one does not", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "dom");
  const root = page.locator("[data-atlas]");
  const frame = (await root.boundingBox())!;
  const y = frame.y + 200;
  const state = (region: string) =>
    expect
      .poll(() => page.evaluate(() => window.atlas.getState()))
      .toMatchObject({ activeRegion: region, moving: false });
  const layer = (style: string) =>
    page.evaluate((style) => {
      const node = document.createElement("div");
      node.id = "layer";
      node.style.cssText = `position:fixed;z-index:1000;${style}`;
      document.body.append(node);
    }, style);
  const remove = () =>
    page.evaluate(() => document.querySelector("#layer")!.remove());
  const drag = async (interrupt?: () => Promise<void>) => {
    await page.mouse.move(frame.x + frame.width * 0.3, y);
    await page.mouse.down({ button: "middle" });
    await page.mouse.move(frame.x + frame.width * 0.6, y, { steps: 10 });
    await interrupt?.();
    await page.mouse.move(frame.x + frame.width * 0.9, y, { steps: 10 });
    await page.mouse.up({ button: "middle" });
  };
  const swipe = () =>
    page.evaluate(() => {
      const track = document.querySelector<HTMLElement>("[data-atlas-track]")!;
      const gesture = (phase: "began" | "changed" | "cancelled", totalDx: number) =>
        window.atlas.gesture({
          fingers: 3,
          phase,
          dx: 0,
          dy: 0,
          totalDx,
          totalDy: 0,
          ts: performance.now(),
        });
      const initial = track.getBoundingClientRect().left;
      gesture("began", 0.01);
      gesture("changed", 0.1);
      const moved = track.getBoundingClientRect().left - initial;
      gesture("cancelled", 0);
      return moved;
    });
  await page.evaluate(() => {
    window.atlas.update({ trackpadEnabled: true, trackpadAvailable: true });
    window.atlas.goTo("workspace", { instant: true });
  });
  await state("workspace");

  // Covering the viewport in the middle of a drag returns to the snap it started from.
  await drag(() => layer("inset:0"));
  await state("workspace");
  await drag();
  await state("workspace");
  await root.focus();
  await page.keyboard.press("ArrowLeft");
  await state("workspace");
  expect(await swipe()).toBe(0);
  await remove();

  // A small layer in the pointer's path owns neither the drag nor the canvas.
  await layer(
    `left:${frame.x + frame.width * 0.6 - 30}px;top:${y - 30}px;width:60px;height:60px`,
  );
  await page.mouse.move(frame.x + frame.width * 0.6, y);
  expect(await swipe()).toBeGreaterThan(0);
  await state("workspace");
  await drag();
  await state("leading");
  await remove();
  await root.focus();
  await page.keyboard.press("ArrowRight");
  await state("workspace");
});

test("animation does not repeatedly invalidate region accessibility attributes", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("data-ready", "dom");
  const result = await page.evaluate(async () => {
    window.atlas.goTo("workspace", { instant: true });
    const regions = window.atlas.getGeometry().regions.filter(node => node.dataset.atlasRegion);
    const records: MutationRecord[] = [];
    const observer = new MutationObserver(batch => records.push(...batch));
    for (const node of regions)
      observer.observe(node, { attributes: true, attributeFilter: ["inert", "aria-hidden"] });
    window.atlas.goTo("leading");
    await new Promise<void>(resolve => {
      const poll = () => window.atlas.getState().moving ? requestAnimationFrame(poll) : resolve();
      requestAnimationFrame(poll);
    });
    records.push(...observer.takeRecords());
    observer.disconnect();
    return {
      mutations: records.length,
      regionCount: regions.length,
      active: window.atlas.getState().activeRegion,
      accessibilityMatches: regions.every(node =>
        node.inert === !window.atlas.getState().visibleRegions.includes(node.dataset.atlasRegion!) &&
        node.getAttribute("aria-hidden") === String(node.inert)),
    };
  });
  expect(result.active).toBe("leading");
  expect(result.accessibilityMatches).toBe(true);
  expect(result.mutations).toBeLessThanOrEqual(result.regionCount * 2);
});
