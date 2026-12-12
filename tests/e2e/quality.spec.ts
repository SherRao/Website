import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { panelIds } from "../../src/content/schema";

/** The snap points: every .snap marker the layout renders, as a scroll position. */
const snapPoints = (page: Page) =>
    page.$$eval(".snap", (els) =>
        els
            .filter((el) => el.getClientRects().length)
            .map((el) => Math.round(el.getBoundingClientRect().top + scrollY)),
    );

/** Waits for the page to come to rest on `y` (within 2px), then checks it stays there. */
const expectRestingOn = async (page: Page, y: number) => {
    const at = () => page.evaluate(() => Math.round(scrollY));
    await expect.poll(async () => Math.abs((await at()) - y), { timeout: 4000 }).toBeLessThanOrEqual(2);
    await page.waitForTimeout(400);
    expect(Math.abs((await at()) - y)).toBeLessThanOrEqual(2);
};

/** Counts the idle waits SmoothScroll arms (its 120ms timeouts), from page load. */
const countIdleWaits = (page: Page) =>
    page.addInitScript(() => {
        const w = window as Window & { idleWaits?: number };
        w.idleWaits = 0;
        const set = window.setTimeout;
        window.setTimeout = ((fn: TimerHandler, ms?: number, ...args: unknown[]) => {
            if (ms === 120) w.idleWaits!++;
            return set(fn, ms, ...args);
        }) as typeof window.setTimeout;
    });
const idleWaits = (page: Page) =>
    page.evaluate(() => {
        const w = window as Window & { idleWaits?: number };
        const n = w.idleWaits!;
        w.idleWaits = 0;
        return n;
    });

test("a settle arms no idle wait of its own once it lands", async ({ page }) => {
    await countIdleWaits(page);
    await page.goto("/");
    await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
    const points = await snapPoints(page);
    await page.mouse.move(720, 450);
    await idleWaits(page);
    await page.mouse.wheel(0, 100);
    await expectRestingOn(page, points[1]);
    expect(await idleWaits(page)).toBe(1);
});

test.describe("phone idle waits", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("the wheel arms no idle wait where there are no panels", async ({ page }) => {
        await countIdleWaits(page);
        await page.goto("/");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        await page.mouse.move(195, 400);
        await idleWaits(page);
        await page.mouse.wheel(0, 300);
        await page.waitForTimeout(1000);
        expect(await idleWaits(page)).toBe(0);
    });
});

test.describe("panel snapping", () => {
    let points: number[];
    test.beforeEach(async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        points = await snapPoints(page);
        // One before the cover, one after it, and one after each chapter panel.
        expect(points).toHaveLength(panelIds.length + 2);
        await page.mouse.move(720, 450);
    });

    test("one wheel notch lands on the next panel", async ({ page }) => {
        await page.mouse.wheel(0, 100);
        await expectRestingOn(page, points[1]);
        await page.mouse.wheel(0, -100);
        await expectRestingOn(page, points[0]);
    });

    test("a hard spin or a long trackpad-style burst moves exactly one panel", async ({ page }) => {
        await page.mouse.wheel(0, 3000);
        await expectRestingOn(page, points[1]);
        // A trackpad fling is a steady stream of small deltas; sent from the page so test load can't split it.
        await page.evaluate(async () => {
            for (let i = 0; i < 60; i++) {
                window.dispatchEvent(
                    new WheelEvent("wheel", { deltaY: 60, clientX: 720, clientY: 450, cancelable: true }),
                );
                await new Promise((r) => setTimeout(r, 16));
            }
        });
        await expectRestingOn(page, points[2]);
    });

    test("a diagonal trackpad fling moves exactly one panel", async ({ page }) => {
        await page.evaluate(async () => {
            for (let i = 0; i < 40; i++) {
                window.dispatchEvent(
                    new WheelEvent("wheel", { deltaX: 120, deltaY: 100, clientX: 720, clientY: 450, cancelable: true }),
                );
                await new Promise((r) => setTimeout(r, 16));
            }
        });
        await expectRestingOn(page, points[1]);
    });

    test("a touch during a settle takes over instead of being blocked", async ({ page }) => {
        await page.mouse.wheel(0, 100);
        await page.waitForTimeout(250);
        const blocked = await page.evaluate(() => {
            const touch = (y: number) => [
                new Touch({ identifier: 1, target: document.body, clientX: 720, clientY: y }),
            ];
            const start = new TouchEvent("touchstart", {
                touches: touch(500),
                targetTouches: touch(500),
                cancelable: true,
                bubbles: true,
            });
            const move = new TouchEvent("touchmove", {
                touches: touch(400),
                targetTouches: touch(400),
                cancelable: true,
                bubbles: true,
            });
            document.body.dispatchEvent(start);
            document.body.dispatchEvent(move);
            return move.defaultPrevented;
        });
        expect(blocked).toBe(false);
    });

    test("a scrollbar drag that pauses waits for the thumb to be let go", async ({ page }) => {
        const y = Math.round(points[1] + (points[2] - points[1]) * 0.3);
        // Headless Chromium draws no scrollbar, so press where one would be and scroll the way a drag does.
        const press = (type: string) =>
            page.evaluate((type) => {
                const x = document.documentElement.clientWidth;
                document.documentElement.dispatchEvent(new PointerEvent(type, { clientX: x, bubbles: true }));
            }, type);
        await press("pointerdown");
        await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
        await page.waitForTimeout(600);
        expect(await page.evaluate(() => Math.round(scrollY))).toBe(y);
        await press("pointerup");
        await expectRestingOn(page, points[1]);
    });

    test("Page Down lands on the next panel", async ({ page }) => {
        await page.keyboard.press("PageDown");
        await expectRestingOn(page, points[1]);
    });

    test("a small scroll the browser makes on its own (focus, find, scrollIntoView) settles back in place", async ({
        page,
    }) => {
        await page.mouse.wheel(0, 100);
        await expectRestingOn(page, points[1]);
        await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), points[1] + 40);
        await expectRestingOn(page, points[1]);
    });

    test("a scrollbar-style jump settles on the nearest panel", async ({ page }) => {
        const y = Math.round(points[3] + (points[4] - points[3]) * 0.3);
        await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
        await expectRestingOn(page, points[3]);
    });
});

test("page has exactly one h1", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
});

test("followspots are hidden from assistive technology and never take focus", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveAccessibleName("nausher rao");
    const spots = await page.$$eval(".followspot", (els) =>
        els.map((el) => [el.getAttribute("aria-hidden"), el.getAttribute("focusable"), el.hasAttribute("tabindex")]),
    );
    expect(spots).toEqual([
        ["true", "false", false],
        ["true", "false", false],
        ["true", "false", false],
        ["true", "false", false],
    ]);
});

test("a missing page is a 404 with the blown followspot and a way back", async ({ page }) => {
    const res = await page.goto("/no-such-page");
    expect(res!.status()).toBe(404);
    await expect(page).toHaveTitle("Page not found: Nausher Rao");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("the lamp blew.");
    const spot = page.locator(".lost-spot");
    await expect(spot).toHaveAttribute("data-mood", "out");
    await expect(spot).toHaveAttribute("aria-hidden", "true");
    await page.getByRole("link", { name: "back to the top" }).click();
    await expect(page).toHaveURL("/");
});

test("every image has alt text", async ({ page }) => {
    await page.goto("/");
    const missing = await page.$$eval("img", (imgs) =>
        imgs.filter((img) => !img.hasAttribute("alt")).map((img) => img.src),
    );
    expect(missing).toEqual([]);
    // Images that carry content (not decorative) need real text.
    const empty = await page.$$eval<string[], HTMLImageElement>(".mosaic img", (imgs) =>
        imgs.filter((img) => !img.alt.trim()).map((img) => img.src),
    );
    expect(empty).toEqual([]);
});

test("keyboard focus moves through the page in reading order and reaches the email link", async ({ page }) => {
    await page.goto("/");
    const handles = [];
    for (let i = 0; i < 80; i++) {
        await page.keyboard.press("Tab");
        const handle = await page.evaluateHandle(() => document.activeElement!);
        if (await handle.evaluate((el) => el === document.body)) break;
        expect(await handle.evaluate((el) => !!el.closest(".followspot"))).toBe(false);
        handles.push(handle);
        if (await handle.evaluate((el) => el.classList.contains("door-mail"))) break;
    }
    expect(handles.length).toBeGreaterThan(5);
    expect(await handles.at(-1)!.evaluate((el) => el.classList.contains("door-mail"))).toBe(true);
    for (let i = 1; i < handles.length; i++) {
        const forward = await page.evaluate(
            ([a, b]) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING),
            [handles[i - 1], handles[i]],
        );
        expect(forward, `focus step ${i} went backwards`).toBe(true);
    }
    // Nothing focusable hides inside the decorative lit copy of the name.
    expect(await page.locator("[aria-hidden='true'] a, [aria-hidden='true'] button").count()).toBe(0);
});

test("layout shift stays under 0.1 while loading", async ({ page }) => {
    await page.goto("/");
    const cls = await page.evaluate(
        () =>
            new Promise<number>((resolve) => {
                let total = 0;
                new PerformanceObserver((list) => {
                    for (const entry of list.getEntries() as (PerformanceEntry & {
                        value: number;
                        hadRecentInput: boolean;
                    })[]) {
                        if (!entry.hadRecentInput) total += entry.value;
                    }
                }).observe({ type: "layout-shift", buffered: true });
                setTimeout(() => resolve(total), 2500);
            }),
    );
    expect(cls).toBeLessThan(0.1);
});

for (const reducedMotion of ["no-preference", "reduce"] as const) {
    test(`no console errors scrolling the whole page (${reducedMotion})`, async ({ page }) => {
        await page.emulateMedia({ reducedMotion });
        const errors: string[] = [];
        page.on("console", (msg) => msg.type() === "error" && errors.push(msg.text()));
        page.on("pageerror", (err) => errors.push(err.message));
        await page.goto("/");
        const height = await page.evaluate(() => document.documentElement.scrollHeight);
        for (let y = 0; y <= height; y += 450) {
            await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
            await page.waitForTimeout(150);
        }
        await page.waitForTimeout(500);
        expect(errors).toEqual([]);
    });
}

test.describe("accessibility", () => {
    // Reduced motion, so reveals and title lighting are in their final state when axe checks contrast.
    test.use({ reducedMotion: "reduce" });

    test("the home page has no axe violations", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".hero")).toHaveClass(/is-rm/);
        const { violations } = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
            .analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });

    test.describe("phone", () => {
        test.use({ viewport: { width: 390, height: 844 } });

        test("the open section menu has no axe violations", async ({ page }) => {
            await page.goto("/");
            await page.locator(".nav-menu").click();
            await expect(page.locator(".nav-sheet")).toBeVisible();
            const { violations } = await new AxeBuilder({ page })
                .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
                .analyze();
            expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
        });
    });

    test("the 404 page has no axe violations", async ({ page }) => {
        await page.goto("/no-such-page");
        const { violations } = await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"])
            .analyze();
        expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    });

    test("the new artworks are labelled images", async ({ page }) => {
        await page.goto("/#engineer");
        for (const label of [/^Kabo scoring/, /^Two listeners/, /^This page in miniature/]) {
            const art = page.getByRole("img", { name: label });
            await expect(art).toBeVisible();
            await expect(art.locator("svg, .kabo").first()).toHaveAttribute("aria-hidden", "true");
        }
    });
});
