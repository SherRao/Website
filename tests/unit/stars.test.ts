import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OffHours, Stars } from "@/components/OffHours";
import { fixtures } from "@/content/seed";

const render = (rating: number) => renderToStaticMarkup(createElement(Stars, { rating }));

describe("film stars", () => {
    it("reads a rating out as a whole image", () => {
        const html = render(3.5);
        expect(html).toContain('role="img"');
        expect(html).toContain('aria-label="3.5 out of 5 stars"');
        expect(html).toContain("★★★½");
    });

    it("says nothing about an unrated film", () => {
        expect(render(0)).toBe("");
    });
});

describe("film release year", () => {
    const row = (year: number) => {
        const film = { title: "heat", year, watched: "may 2", rating: 5 };
        return renderToStaticMarkup(createElement(OffHours, { films: [film], offHours: fixtures.panels.offHours }));
    };

    it("is shortened to two digits", () => {
        expect(row(2005)).toContain("<small>’05</small>");
    });

    it("is left out when the feed has none", () => {
        expect(row(NaN)).not.toContain("<small>");
    });
});
