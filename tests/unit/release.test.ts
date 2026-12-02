import { describe, expect, it } from "vitest";
import pkg from "../../package.json";
import { release } from "@/lib/release";

describe("release", () => {
    it("names the tag release-please cuts and links to its GitHub release", () => {
        expect(release.tag).toBe(`v${pkg.version}`);
        expect(release.url).toBe(`https://github.com/SherRao/Website/releases/tag/v${pkg.version}`);
    });
});
