import { expect, test, type Page } from "@playwright/test";
import { panelIds } from "../../src/content/schema";
import { fixtures } from "@/content/seed";

const panelTop = (id: string) =>
    `(() => { const s = document.getElementById("${id}"); s.style.position = "relative"; const y = s.getBoundingClientRect().top + scrollY; s.style.position = ""; return Math.round(y); })()`;

/** How many of the boxes the cover's followspot must stay clear of its lamp and stand overlap: each line of the
 * name's text, the headline, the intro and the glance. Its beam is left out, because it's meant to fall on the name. */
const followspotOverlaps = (page: Page) =>
    page.evaluate(() => {
        const parts = [...document.querySelectorAll(".name-spot :is(path, circle, rect):not(.fs-beam)")].map((el) =>
            el.getBoundingClientRect(),
        );
        const spot = new DOMRect(
            Math.min(...parts.map((p) => p.left)),
            Math.min(...parts.map((p) => p.top)),
            Math.max(...parts.map((p) => p.right)) - Math.min(...parts.map((p) => p.left)),
            Math.max(...parts.map((p) => p.bottom)) - Math.min(...parts.map((p) => p.top)),
        );
        const text = [...document.querySelectorAll(".name--base > span")].map((s) => {
            const r = document.createRange();
            r.selectNodeContents(s);
            return r.getBoundingClientRect();
        });
        const others = [".headline", ".intro", ".glance"].map((s) =>
            document.querySelector(s)!.getBoundingClientRect(),
        );
        const hit = (a: DOMRect, b: DOMRect) =>
            a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
        return [...text, ...others].filter((b) => hit(spot, b)).length;
    });

test.describe("large screen panels", () => {
    test("panels pin and the next one slides over", async ({ page }) => {
        await page.goto("/");
        const engineerTop = await page.evaluate<number>(panelTop("engineer"));
        await page.evaluate((y: number) => window.scrollTo({ top: y + 200, behavior: "instant" }), engineerTop);
        // The engineer panel is pinned at the top while we're past its start.
        await expect.poll(async () => Math.round((await page.locator("#engineer").boundingBox())!.y)).toBe(0);
        expect(Math.round((await page.locator("#engineer").boundingBox())!.height)).toBe(900);
        expect(await page.locator("#engineer").evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
    });

    for (const size of [
        { width: 1440, height: 900 },
        { width: 1280, height: 720 },
    ]) {
        test(`every panel fits one screen at ${size.width}x${size.height}`, async ({ page }) => {
            await page.setViewportSize(size);
            await page.goto("/");
            const overflow = await page.$$eval(".panel-in", (els) =>
                els.map((el) => el.scrollHeight - el.clientHeight),
            );
            expect(
                overflow.every((o) => o <= 1),
                JSON.stringify(overflow),
            ).toBe(true);
            const hero = await page.$eval(".hero", (el) => el.scrollHeight - el.clientHeight);
            expect(hero).toBeLessThanOrEqual(1);
        });

        test(`cover's followspot stands in the name's notch without covering anything at ${size.width}x${size.height}`, async ({
            page,
        }) => {
            await page.setViewportSize(size);
            await page.goto("/");
            await page.evaluate(() => document.fonts.ready);
            await expect(page.locator(".name-spot")).toBeInViewport({ ratio: 1 });
            expect(await followspotOverlaps(page)).toBe(0);
        });
    }

    test("cover shows name, headline, intro and all five glance items without scrolling", async ({ page }) => {
        await page.goto("/");
        for (const sel of ["h1", ".headline", ".intro"]) await expect(page.locator(sel)).toBeInViewport();
        await expect(page.locator(".glance > *")).toHaveCount(5);
        for (const item of await page.locator(".glance > *").all()) await expect(item).toBeInViewport({ ratio: 1 });
    });

    test("the panels come in order: day job, engineer, stage, founder, off hours", async ({ page }) => {
        await page.goto("/");
        // The order itself is pinned in content.test.ts; this checks the page and the nav follow it.
        await expect(page.locator(".nav nav a")).toHaveText([
            ...panelIds.map((id) => fixtures.panels.panels[id].title),
            "say hi",
            "resume",
        ]);
        const ids = await page.$$eval(".panel.chapter", (els) => els.map((el) => el.id));
        expect(ids).toEqual(panelIds);
        // The phone menu lists the same sections; on the large layout its button is hidden.
        await expect(page.locator(".nav-menu")).toBeHidden();
        await expect(page.locator(".chapter-head .label-s")).toHaveText(
            panelIds.map((id) => `${fixtures.panels.panels[id].n}.`),
        );
        // Say hi carries on the count after the chapters.
        await expect(page.locator(".door-n")).toHaveText("vi.");
    });

    test("day job lists shown jobs newest first, freelancing from 2011, shopify once with both stints", async ({
        page,
    }) => {
        await page.goto("/#dayjob");
        const jobs = page.locator("#dayjob .names > li");
        const shown = fixtures.jobs.jobs.filter((j) => j.show);
        await expect(jobs).toHaveCount(shown.length);
        await expect(jobs.first().locator(".org")).toHaveText("mappedin");
        const freelance = jobs.last();
        await expect(freelance.locator(".org")).toHaveText("freelance");
        await expect(freelance.locator(".when")).toHaveText("2011 to 2022");
        const shopify = jobs.filter({ hasText: "shopify" });
        await expect(shopify).toHaveCount(1);
        await expect(shopify.locator(".when > span")).toHaveText(["may to aug 2022", "jan to apr 2023"]);
        for (const hidden of fixtures.jobs.jobs.filter((j) => !j.show)) {
            await expect(page.locator("#dayjob")).not.toContainText(hidden.org);
        }
        await expect(jobs.filter({ hasText: "konfer" }).locator(".more")).toHaveAttribute("href", "#founder");
        await expect(jobs.filter({ hasText: "konfer" }).locator(".when")).toHaveText("2024 to now");
    });

    test("day job reads as text: each job's org, dates, role and line in reading order, with the lamp hidden", async ({
        page,
    }) => {
        await page.goto("/#dayjob");
        const items = await page.locator("#dayjob .names > li").all();
        expect(items.length).toBe(fixtures.jobs.jobs.filter((j) => j.show).length);
        for (const item of items) {
            const order = await item.evaluate((li) =>
                [".org", ".when", ".title", ".line"].map((sel) => {
                    const el = li.querySelector(sel)!;
                    return { text: el.textContent!.trim(), at: [...li.querySelectorAll("*")].indexOf(el) };
                }),
            );
            for (const { text } of order) expect(text).not.toBe("");
            expect(order.map((o) => o.at)).toEqual([...order.map((o) => o.at)].sort((a, b) => a - b));
            // Just the role and the line, and the link when there is one: no project names.
            expect(await item.locator(".inline-story > :not(.more)").count()).toBe(2);
        }
        await expect(page.locator("#dayjob .booth .followspot")).toHaveAttribute("aria-hidden", "true");
    });

    test("day job: the lamp stands level with the middle of the names", async ({ page }) => {
        for (const size of [
            { width: 1440, height: 900 },
            { width: 1366, height: 720 },
        ]) {
            await page.setViewportSize(size);
            await page.goto("/#dayjob");
            await page.evaluate(() => document.fonts.ready);
            const [spot, list] = await Promise.all(
                ["#dayjob .sheet-spot", "#dayjob .names"].map(async (sel) => (await page.locator(sel).boundingBox())!),
            );
            expect(
                Math.abs(spot.y + spot.height / 2 - (list.y + list.height / 2)),
                `${size.width}x${size.height}`,
            ).toBeLessThan(2);
        }
    });

    test("day job: the light walks the names, holds while hovered, and a hovered name takes it", async ({ page }) => {
        await page.goto("/#dayjob");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        const sheet = page.locator("#dayjob .cue-sheet");
        const lit = sheet.locator(".names button[aria-pressed='true'] .org");
        const card = sheet.locator(".story");
        const spot = sheet.locator(".sheet-spot");
        await expect(lit).toHaveText("mappedin");
        await expect(spot).toHaveAttribute("data-mood", "cue");
        await expect(sheet.locator(".names .is-lit .cue")).toHaveCount(1);
        // Walks on by itself, after a few seconds.
        await expect(lit).toHaveText("spur innovation center", { timeout: 8000 });
        await expect(card.locator(".org")).toHaveText("spur innovation center");

        // Hovering a name lights it, aims the lamp at it and holds the walk.
        const aim = () => spot.evaluate((el) => parseFloat(el.style.getPropertyValue("--aim")));
        const before = await aim();
        await sheet.locator(".names button", { hasText: "freelance" }).hover();
        await expect(lit).toHaveText("freelance");
        await expect(card.locator(".org")).toHaveText("freelance");
        await expect(card).toHaveAttribute("aria-live", "polite");
        await expect(spot).toHaveAttribute("data-mood", "hi");
        await expect(sheet.locator(".cue[data-held]")).toHaveCount(1);
        await expect.poll(aim).toBeGreaterThan(before);
        await page.waitForTimeout(6000);
        await expect(lit).toHaveText("freelance");
    });

    test("day job: the keyboard reaches each job's link right after its name", async ({ page }) => {
        await page.goto("/#dayjob");
        const konfer = page.locator("#dayjob .names > li", { hasText: "konfer" });
        await konfer.locator("button").focus();
        await page.keyboard.press("Tab");
        const link = konfer.locator(".inline-story .more");
        await expect(link).toBeFocused();
        await expect(link).toHaveAttribute("href", "#founder");
        expect((await link.boundingBox())!.width).toBeGreaterThan(20);
        await expect(page.locator("#dayjob .names button[aria-pressed='true']")).toHaveText(/konfer/);
    });

    test("engineer panel features side projects only, tab first, linking to github", async ({ page }) => {
        await page.goto("/");
        const works = page.locator("#engineer .cell");
        await expect(works.locator(".title")).toHaveText([
            "tab, 2026",
            "kabo, 2021",
            "muspace, 2021",
            "this website, 2026",
        ]);
        const tab = works.first();
        await expect(tab.locator(".role")).toHaveText("side project");
        await expect(tab.locator("a")).toHaveAttribute("href", "https://github.com/SherRao/Tab");
        const others = fixtures.products.filter((p) => !p.featured);
        await expect(page.locator("#engineer .also-chips:not(.also-wrote) > :not(.label-s)")).toHaveCount(
            others.length,
        );
        for (const work of [
            "blue dot",
            "shopify",
            "rfq dashboard",
            "seahorse",
            "investor platform",
            "spurhacks platform",
        ]) {
            await expect(page.locator("#engineer")).not.toContainText(work);
        }
    });

    test("engineer panel tags the hackathon win and lists the papers", async ({ page }) => {
        await page.goto("/");
        const homestock = page.locator("#engineer .also-chips a", { hasText: "homestock" });
        await expect(homestock.locator(".tag")).toHaveText("winner, openhacks 2020");
        const kabo = page.locator("#engineer .cell", { hasText: "kabo" });
        await expect(kabo.locator(".role")).toHaveText("hackathon project, hack the north 2020++");
        const papers = page.locator("#engineer .also-wrote > :not(.label-s)");
        await expect(papers).toHaveCount(fixtures.panels.writing.length);
        for (const [i, paper] of fixtures.panels.writing.entries()) {
            await expect(papers.nth(i)).toHaveAttribute("title", paper.title);
            await expect(papers.nth(i).locator(".sr-only")).toHaveText(`: ${paper.title}`);
            if (paper.url) {
                await expect(papers.nth(i)).toHaveAttribute("href", paper.url);
                // Label in name: the visible short title starts the accessible name.
                await expect(papers.nth(i)).toHaveAccessibleName(`${paper.short}: ${paper.title}`);
            }
        }
    });

    test("the 'built' glance item counts the side projects and links to the engineer panel", async ({ page }) => {
        await page.goto("/");
        const built = page.locator(".glance > *").filter({ hasText: "built" });
        const shown =
            (await page.locator("#engineer .cell").count()) +
            (await page.locator("#engineer .also-chips:not(.also-wrote) > :not(.label-s)").count());
        await expect(built.locator("b")).toHaveText(`${shown} side projects`);
        await expect(built).toHaveAttribute("href", "#engineer");
    });

    test("stage mosaic shows captions on hover and keyboard focus", async ({ page }) => {
        await page.goto("/#stage");
        // While the loader covers the page, Playwright retries the hover by scrolling the tile into view, which moves
        // the page off the panel; the snap rule then puts it back, out from under the pointer.
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        const tiles = page.locator(".mosaic .tile");
        expect(await tiles.count()).toBeGreaterThanOrEqual(8);
        const caption = tiles.nth(1).locator("figcaption");
        await tiles.nth(1).hover();
        await expect(caption).toHaveCSS("opacity", "1");
        await page.mouse.move(0, 0);
        await tiles.nth(2).focus();
        await expect(tiles.nth(2).locator("figcaption")).toHaveCSS("opacity", "1");
        await expect(page.locator(".shows-line a")).toHaveCount(4);
    });

    test("founder panel shows the organizations started, and the ones led as compact items", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("#founder .cell .title")).toHaveText([
            "untitled, 2026",
            "konfer, 2024 to now",
            "spurhacks, 2025 to now",
            "hawkhacks, 2021 to 2025",
        ]);
        const hawkhacks = page.locator("#founder .cell").filter({ hasText: "hawkhacks" });
        await expect(hawkhacks.locator(".role")).toHaveText("founder & president");
        await expect(page.locator("#founder .also-chips > :not(.label-s)")).toHaveText([
            /computing councils of canada\s*co-founder & director of systems administration, oct 2020 to mar 2023/,
            /laurier computing society\s*president, 2020 to 2024/,
            /brainstorm academy\s*program coordinator, 2022 to 2023/,
        ]);
        await expect(page.locator("#founder")).not.toContainText("spur innovation center");
        await expect(page.locator("#founder")).not.toContainText("seahorse");
    });

    test("stealth company shows only as untitled, in stealth", async ({ page }) => {
        await page.goto("/");
        const stealth = page.locator("#founder .cell").filter({ hasText: "untitled" });
        await expect(stealth).toContainText("a new company, in stealth.");
        await expect(stealth.locator("a")).toHaveCount(0);
        await expect(page.locator(".glance > div")).toHaveText(/a new company\s*in stealth/);
    });

    for (const viewport of [
        { width: 1440, height: 900 },
        { width: 390, height: 844 },
    ]) {
        test(`each film takes one line and keeps its year at ${viewport.width}px`, async ({ page }) => {
            await page.setViewportSize(viewport);
            await page.goto("/");
            const rows = page.locator("#off .films li");
            await rows
                .first()
                .locator(".film-title")
                .evaluate((el) => (el.textContent = "a very long title ".repeat(10)));
            const heights = await rows.evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height));
            expect(new Set(heights.map(Math.round)).size).toBe(1);
            expect(heights[0]).toBeLessThan(40);
            const card = (await page.locator("#off .films").boundingBox())!;
            const year = (await rows.first().locator("small").boundingBox())!;
            expect(year.x + year.width).toBeLessThanOrEqual(card.x + card.width);
        });
    }

    test("off hours shows its five cards with placeholders and films", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator("#off .card")).toHaveCount(5);
        await expect(page.locator("#off .needed")).toHaveCount(3);
        // The live feed fills all eight rows; the stored fallback list has four.
        const films = await page.locator("#off .films li").count();
        expect(films).toBeGreaterThanOrEqual(4);
        expect(films).toBeLessThanOrEqual(8);
        await expect(page.locator('#off a.card[href="https://letterboxd.com/SherRao"]')).toHaveCount(1);
    });

    test("say hi links to email, socials and resume", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".door-mail")).toHaveAttribute("href", "mailto:nausher@sherrao.tech");
        await expect(page.locator(".door nav a")).toHaveText([
            "instagram",
            "github",
            "linkedin",
            "letterboxd",
            "resume",
        ]);
    });

    test("say hi shows the followspot rising huge from the bottom edge, its lamp clear of the copy", async ({
        page,
    }) => {
        await page.goto("/#hi");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        const spot = page.locator(".door-spot");
        await expect(spot).toHaveAttribute("data-mood", "hi");
        const box = (await spot.boundingBox())!;
        // Huge, and about half of it below the screen's bottom edge.
        expect(box.height).toBeGreaterThan(900 * 0.5);
        expect(box.y).toBeLessThan(900);
        expect(box.y + box.height).toBeGreaterThan(900 + box.height * 0.3);
        // The lamp's face shows, and stays clear of the copy; only its beam falls on it.
        const lamp = (await spot.locator(".fs-lamp .fs-body").boundingBox())!;
        expect(lamp.y).toBeLessThan(900);
        for (const sel of ["#hi-title", ".door-mail", ".door nav", ".door .fine"]) {
            await expect(page.locator(sel)).toBeInViewport({ ratio: 1 });
            const text = (await page.locator(sel).boundingBox())!;
            const hit =
                lamp.x < text.x + text.width &&
                text.x < lamp.x + lamp.width &&
                lamp.y < text.y + text.height &&
                text.y < lamp.y + lamp.height;
            expect(hit, sel).toBe(false);
        }
    });

    test("resume links open the pdf in a new tab", async ({ page, request }) => {
        await page.goto("/");
        for (const link of [
            page.locator(".nav a", { hasText: "resume" }),
            page.locator(".door nav a", { hasText: "resume" }),
        ]) {
            await expect(link).toHaveAttribute("target", "_blank");
            await expect(link).toHaveAttribute("href", "/resume");
            const res = await request.get("/resume");
            expect(res.ok()).toBe(true);
            expect(res.headers()["content-type"]).toBe("application/pdf");
        }
    });

    test("/resume and /resume.pdf redirect (temporarily) to the configured resume", async ({ request }) => {
        for (const path of ["/resume", "/resume.pdf"]) {
            const res = await request.get(path, { maxRedirects: 0 });
            expect(res.status(), path).toBe(307);
            expect(res.headers().location, path).toBe(fixtures.profile.resume.url);
        }
    });

    test("clicking 'say hi' lands the last panel fully in place", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        await page.locator(".nav a", { hasText: "say hi" }).click();
        await expect.poll(async () => Math.round((await page.locator("#hi").boundingBox())!.y)).toBe(0);
        await page.waitForTimeout(400);
        const box = (await page.locator("#hi").boundingBox())!;
        expect(Math.round(box.y)).toBe(0);
        expect(Math.round(box.height)).toBe(900);
    });

    test("following a nav link from the keyboard moves focus to its section", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        const changed = page.evaluate(() => new Promise((r) => addEventListener("hashchange", r, { once: true })));
        await page.locator(".nav a", { hasText: "say hi" }).focus();
        await page.keyboard.press("Enter");
        await changed;
        await expect(page.locator("#hi")).toBeFocused();
        await page.keyboard.press("Tab");
        expect(await page.evaluate(() => !!document.activeElement?.closest("#hi"))).toBe(true);
    });

    test("a link to something inside a panel lands on that panel", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        // No link targets the inside of a panel yet, so add one.
        await page.evaluate(() => {
            const inner = document.createElement("span");
            inner.id = "inner";
            document.querySelector("#founder .cell")!.append(inner);
            const link = document.createElement("a");
            link.href = "#inner";
            link.textContent = "inner";
            document.querySelector(".nav")!.append(link);
        });
        const founder = await page
            .locator("#founder")
            .evaluate((el) => (el.previousElementSibling as HTMLElement).getBoundingClientRect().top + scrollY);
        await page.locator(".nav a", { hasText: "inner" }).click();
        const y = () => page.evaluate(() => Math.round(scrollY));
        await expect.poll(async () => Math.abs((await y()) - founder), { timeout: 4000 }).toBeLessThanOrEqual(2);
        await page.waitForTimeout(400);
        expect(Math.abs((await y()) - founder)).toBeLessThanOrEqual(2);
    });

    test("following the same link twice adds one history entry", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        const before = await page.evaluate(() => history.length);
        const hi = page.locator(".nav a", { hasText: "say hi" });
        await hi.click();
        await hi.click();
        expect(await page.evaluate(() => history.length)).toBe(before + 1);
    });

    test("a link whose hash isn't valid percent-encoding still eases to its target", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        await page.evaluate(() => {
            document.querySelector("#hi")!.id = "50%off";
            const link = document.createElement("a");
            link.href = "#50%off";
            link.textContent = "off";
            document.querySelector(".nav")!.append(link);
        });
        await page.locator(".nav a", { hasText: /^off$/ }).click();
        // Only the eased link focuses its target; the browser's own jump wouldn't.
        await expect(page.locator('[id="50%off"]')).toBeFocused();
        await expect.poll(async () => Math.round((await page.locator('[id="50%off"]').boundingBox())!.y)).toBe(0);
    });

    test("after the window grows taller, 'say hi' still lands the last panel fully in place", async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 800 });
        await page.goto("/");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        await page.setViewportSize({ width: 1440, height: 900 });
        await page.waitForTimeout(600);
        await page.locator(".nav a", { hasText: "say hi" }).click();
        await expect.poll(async () => Math.round((await page.locator("#hi").boundingBox())!.y)).toBe(0);
        await page.waitForTimeout(400);
        expect(Math.round((await page.locator("#hi").boundingBox())!.y)).toBe(0);
    });
});

test.describe("short desktop window", () => {
    test.use({ viewport: { width: 1440, height: 600 } });

    test("the wheel can rest partway through a panel", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        await page.mouse.move(720, 300);
        await page.mouse.wheel(0, 300);
        const y = () => page.evaluate(() => Math.round(scrollY));
        // It glides there rather than jumping, then stays.
        await expect.poll(y).toBeGreaterThan(0);
        expect(await y()).toBeLessThan(290);
        await expect.poll(y, { timeout: 4000 }).toBeGreaterThanOrEqual(290);
        await page.waitForTimeout(600);
        expect(Math.abs((await y()) - 300)).toBeLessThanOrEqual(10);
    });

    test("snapping starts without a reload once the window is tall enough", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".loader")).toBeHidden({ timeout: 5000 });
        await page.setViewportSize({ width: 1440, height: 900 });
        const next = await page
            .locator(".snap")
            .nth(1)
            .evaluate((el) => el.getBoundingClientRect().top + scrollY);
        await page.mouse.move(720, 450);
        await page.mouse.wheel(0, 100);
        const y = () => page.evaluate(() => Math.round(scrollY));
        await expect.poll(async () => Math.abs((await y()) - next), { timeout: 4000 }).toBeLessThanOrEqual(2);
    });

    test("photos load at the small layout's size, so none are blurry", async ({ page }) => {
        await page.goto("/");
        const photos = page.locator("#founder img, #stage img");
        for (const img of await photos.all()) {
            await img.scrollIntoViewIfNeeded();
            await expect
                .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth - el.getBoundingClientRect().width))
                .toBeGreaterThanOrEqual(0);
        }
    });
});

// The small layout also applies to short windows, however wide they are.
for (const size of [
    { width: 390, height: 844 },
    { width: 1321, height: 504 },
]) {
    test(`day job text never overlaps at ${size.width}x${size.height}`, async ({ page }) => {
        await page.setViewportSize(size);
        await page.goto("/");
        await page.evaluate(() => document.fonts.ready);
        const jobs = await page.locator("#dayjob .names > li").evaluateAll((items) =>
            items.map((el) => {
                // The text itself, since text squeezed out of a narrow column spills past its element's box.
                const ink = (sel: string) => {
                    const range = document.createRange();
                    range.selectNodeContents(el.querySelector(sel)!);
                    const { left, right, top, bottom } = range.getBoundingClientRect();
                    return { left, right, top, bottom };
                };
                return { org: ink(".org"), title: ink(".title"), line: ink(".line"), id: el.textContent };
            }),
        );
        expect(jobs.length).toBeGreaterThan(0);
        for (const { org, title, line, id } of jobs) {
            const sideBySide = org.right <= title.left;
            const stacked = org.bottom <= title.top;
            expect(sideBySide || stacked, `org and title overlap: ${id}`).toBe(true);
            expect(line.top, `line overlaps: ${id}`).toBeGreaterThanOrEqual(Math.max(org.bottom, title.bottom) - 1);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(size.width);
    });
}

test.describe("phone", () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test("the menu lists the sections, and picking one closes it and goes there", async ({ page }) => {
        await page.goto("/");
        const menu = page.locator(".nav-menu");
        const sheet = page.locator(".nav-sheet");
        await expect(page.locator(".nav nav")).toBeHidden();
        await expect(menu).toHaveText("menu");
        await expect(sheet).toBeHidden();
        await menu.click();
        await expect(sheet).toBeVisible();
        await expect(menu).toHaveText("close");
        await expect(sheet.locator("a")).toHaveText([
            ...panelIds.map((id) => `${fixtures.panels.panels[id].n}.${fixtures.panels.panels[id].title}`),
            "vi.say hi",
            "vii.resume",
        ]);
        await sheet.locator("a", { hasText: fixtures.panels.panels.stage.title }).click();
        await expect(sheet).toBeHidden();
        await expect(menu).toHaveText("menu");
        await expect(page.locator("#stage-title")).toBeInViewport();
    });

    test("the menu closes with Escape and gives focus back to its button", async ({ page }) => {
        await page.goto("/");
        await page.locator(".nav-menu").focus();
        await page.keyboard.press("Enter");
        await expect(page.locator(".nav-sheet")).toBeVisible();
        await page.keyboard.press("Tab");
        await expect(page.locator(".nav-sheet a").first()).toBeFocused();
        await page.keyboard.press("Escape");
        await expect(page.locator(".nav-sheet")).toBeHidden();
        await expect(page.locator(".nav-menu")).toBeFocused();
    });

    test("cover's followspot stands left of 'rao' without covering anything", async ({ page }) => {
        await page.goto("/");
        await page.evaluate(() => document.fonts.ready);
        await expect(page.locator(".name-spot")).toBeInViewport({ ratio: 1 });
        expect(await followspotOverlaps(page)).toBe(0);
        const spot = (await page.locator(".name-spot").boundingBox())!;
        const rao = (await page.locator(".name--base > span").last().boundingBox())!;
        expect(spot.x + spot.width).toBeLessThanOrEqual(rao.x);
    });

    test("a scroll stopped partway through a panel stays where it is", async ({ page }) => {
        await page.goto("/");
        await page.evaluate(() => window.scrollTo({ top: 1234, behavior: "instant" }));
        await page.waitForTimeout(800);
        expect(await page.evaluate(() => Math.round(scrollY))).toBe(1234);
    });

    test("scrolls normally with no pinning or sideways scroll", async ({ page }) => {
        await page.goto("/");
        expect(await page.locator("#engineer").evaluate((el) => getComputedStyle(el).position)).toBe("relative");
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
        await page.locator(".door-mail").scrollIntoViewIfNeeded();
        await expect(page.locator(".door-mail")).toBeInViewport();
    });

    test("cover fits one screen: full-width name, headline, intro and a one-column credits list", async ({ page }) => {
        await page.goto("/");
        for (const sel of ["h1", ".headline", ".intro"]) await expect(page.locator(sel)).toBeInViewport({ ratio: 1 });
        for (const item of await page.locator(".glance > *").all()) await expect(item).toBeInViewport({ ratio: 1 });
        const { name, rao, left } = await page.evaluate(() => {
            const [first, last] = [...document.querySelectorAll(".name--base > span")].map((s) =>
                s.getBoundingClientRect(),
            );
            const cols = new Set(
                [...document.querySelectorAll(".glance > *")].map((el) => el.getBoundingClientRect().left),
            );
            return { name: first.width, rao: last.right - first.right, left: cols.size };
        });
        // "nausher" fills the width inside the padding, and "rao" ends where it does.
        expect(name).toBeGreaterThan(390 - 2 * 20 - 16);
        expect(Math.abs(rao)).toBeLessThanOrEqual(2);
        expect(left).toBe(1);
    });

    test("nav name stays hidden over the cover and fades in once it scrolls away", async ({ page }) => {
        await page.goto("/");
        await expect(page.locator(".nav > a")).toHaveCSS("opacity", "0");
        await page.evaluate(() => window.scrollTo({ top: 900, behavior: "instant" }));
        await expect(page.locator(".nav > a")).toHaveCSS("opacity", "1");
    });

    test("day job stacks each job with no sideways scroll, lamp or card", async ({ page }) => {
        await page.goto("/");
        const job = page.locator("#dayjob .names > li").first();
        await job.scrollIntoViewIfNeeded();
        for (const hidden of [".sheet-spot", ".story", ".hint"])
            await expect(page.locator(`#dayjob ${hidden}`)).toBeHidden();
        await expect(job.locator(".inline-story .more")).toBeVisible();
        const { org, title, line } = await job.evaluate((el) => {
            const top = (sel: string) => el.querySelector(sel)!.getBoundingClientRect().top;
            return { org: top(".org"), title: top(".title"), line: top(".line") };
        });
        expect(org).toBeLessThan(title);
        expect(title).toBeLessThan(line);
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    });

    for (const sel of ["#engineer .row", "#founder .row", ".mosaic"]) {
        test(`${sel} swipes sideways, with the next item peeking in already lit`, async ({ page }) => {
            await page.goto("/");
            const strip = page.locator(sel);
            await strip.scrollIntoViewIfNeeded();
            const { overflow, snap } = await strip.evaluate((el) => ({
                overflow: el.scrollWidth - el.clientWidth,
                snap: getComputedStyle(el).scrollSnapType,
            }));
            expect(overflow).toBeGreaterThan(100);
            expect(snap).toBe("x mandatory");
            // The first item that starts on screen but runs past its right edge is the one peeking in.
            const i = await strip.evaluate((el) =>
                [...el.querySelectorAll(".rv")].findIndex((rv) => {
                    const r = rv.getBoundingClientRect();
                    return r.left < innerWidth && r.right > innerWidth;
                }),
            );
            expect(i).toBeGreaterThanOrEqual(0);
            const peek = strip.locator(".rv").nth(i);
            await expect(peek).toHaveClass(/is-in/);
        });
    }
});
