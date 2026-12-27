import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, expectTypeOf, it } from "vitest";
import {
    CONTRACT_VERSION,
    type LayoutField,
    type Manifest,
    parseSecrets,
    sign,
    SIGNATURE_HEADER,
    SIGNATURE_WINDOW,
    signingString,
    TIMESTAMP_HEADER,
    verify,
    type SectionSaveResult,
} from "@/lib/admin-contract";

const SECRET = "known-answer-secret";
const NOW = 1_767_225_600; // 2026-01-01T00:00:00Z
const BASE = "https://sherrao.tech/api/admin/v1";

/** Signs a request, then checks it as the site would, with whatever the test changes on the way. */
const roundTrip = ({
    method = "PUT",
    url = `${BASE}/sections/profile`,
    body = '{"data":{},"version":"1"}',
    signedWith = SECRET,
    secrets = [SECRET],
    signedAt = NOW,
    checkedAt = NOW,
    received = {},
}: {
    method?: string;
    url?: string;
    body?: string;
    signedWith?: string;
    secrets?: string[];
    signedAt?: number;
    checkedAt?: number;
    received?: { method?: string; url?: string; body?: string };
} = {}) => {
    const headers = sign({ secret: signedWith, method, url, body, now: signedAt });
    return verify({
        secrets,
        method: received.method ?? method,
        url: received.url ?? url,
        body: received.body ?? body,
        timestamp: headers[TIMESTAMP_HEADER],
        signature: headers[SIGNATURE_HEADER],
        now: checkedAt,
    });
};

describe("the admin contract", () => {
    it("is version 1", () => {
        expect(CONTRACT_VERSION).toBe(1);
    });

    describe("signatures", () => {
        // A fixed vector, computed independently (with openssl). The admin app's copy of the contract checks the
        // same one, so the two can't drift apart unnoticed.
        it("match the known-answer vector", () => {
            const body = '{"data":{"headline":"hi"},"version":"3"}';
            expect(
                signingString({ method: "put", target: "/api/admin/v1/sections/profile?dry=1", timestamp: NOW, body }),
            ).toBe(
                "PUT\n/api/admin/v1/sections/profile?dry=1\n1767225600\n" +
                    "f95fd528276715b216e8df8cc9b6d818ffe51b2d457845924935ae222f2014e4",
            );
            expect(
                sign({ secret: SECRET, method: "PUT", url: `${BASE}/sections/profile?dry=1`, body, now: NOW }),
            ).toEqual({
                [TIMESTAMP_HEADER]: "1767225600",
                [SIGNATURE_HEADER]: "fb57b2040334a2c0cc45ef90cd290ded44bcdf4329c7a09fbe70ea7ac695a62d",
            });
            expect(sign({ secret: SECRET, method: "GET", url: `${BASE}/manifest`, now: NOW })).toEqual({
                [TIMESTAMP_HEADER]: "1767225600",
                [SIGNATURE_HEADER]: "ef2a800a928f52853a3826deaa83eafe75ea6da02ff5ab55f8cf7e0718a4e512",
            });
        });

        it("accept a request exactly as signed", () => {
            expect(roundTrip()).toBe(true);
            expect(roundTrip({ method: "GET", url: `${BASE}/manifest`, body: "" })).toBe(true);
        });

        it("sign binary bodies, like a multipart upload", () => {
            const bytes = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x00, 0xff]);
            const headers = sign({ secret: SECRET, method: "POST", url: `${BASE}/uploads`, body: bytes, now: NOW });
            const check = (body: Uint8Array) =>
                verify({
                    secrets: [SECRET],
                    method: "POST",
                    url: `${BASE}/uploads`,
                    body,
                    timestamp: headers[TIMESTAMP_HEADER],
                    signature: headers[SIGNATURE_HEADER],
                    now: NOW,
                });
            expect(check(bytes)).toBe(true);
            expect(check(new Uint8Array([...bytes.slice(0, -1), 0xfe]))).toBe(false);
        });

        it("reject a body changed after signing", () => {
            expect(roundTrip({ received: { body: '{"data":{"evil":true},"version":"1"}' } })).toBe(false);
        });

        it("reject a different path", () => {
            expect(roundTrip({ received: { url: `${BASE}/sections/events` } })).toBe(false);
        });

        it("reject a different query", () => {
            const url = `${BASE}/sections/profile/revisions?limit=20&offset=0`;
            expect(roundTrip({ method: "GET", url, body: "" })).toBe(true);
            expect(roundTrip({ method: "GET", url, body: "", received: { url: `${url}0` } })).toBe(false);
            expect(
                roundTrip({ method: "GET", url, body: "", received: { url: `${BASE}/sections/profile/revisions` } }),
            ).toBe(false);
        });

        it("reject a different method", () => {
            expect(roundTrip({ received: { method: "POST" } })).toBe(false);
        });

        it("accept a timestamp up to five minutes off, and reject an expired or future-dated one", () => {
            expect(roundTrip({ checkedAt: NOW + SIGNATURE_WINDOW })).toBe(true);
            expect(roundTrip({ checkedAt: NOW - SIGNATURE_WINDOW })).toBe(true);
            expect(roundTrip({ checkedAt: NOW + SIGNATURE_WINDOW + 1 })).toBe(false);
            expect(roundTrip({ checkedAt: NOW - SIGNATURE_WINDOW - 1 })).toBe(false);
        });

        it("accept either secret while one is being rotated, and no other", () => {
            const secrets = parseSecrets(" old-secret , new-secret ,");
            expect(secrets).toEqual(["old-secret", "new-secret"]);
            expect(roundTrip({ secrets, signedWith: "old-secret" })).toBe(true);
            expect(roundTrip({ secrets, signedWith: "new-secret" })).toBe(true);
            expect(roundTrip({ secrets, signedWith: SECRET })).toBe(false);
            expect(roundTrip({ secrets: ["new-secret"], signedWith: "old-secret" })).toBe(false);
        });

        it("reject everything when no secret is configured", () => {
            expect(parseSecrets(undefined)).toEqual([]);
            expect(parseSecrets(" , ")).toEqual([]);
            expect(roundTrip({ secrets: [] })).toBe(false);
        });

        it("reject missing or malformed headers", () => {
            const { [TIMESTAMP_HEADER]: timestamp, [SIGNATURE_HEADER]: signature } = sign({
                secret: SECRET,
                method: "GET",
                url: `${BASE}/manifest`,
                now: NOW,
            });
            const check = (t: string | null, s: string | null) =>
                verify({
                    secrets: [SECRET],
                    method: "GET",
                    url: `${BASE}/manifest`,
                    timestamp: t,
                    signature: s,
                    now: NOW,
                });
            expect(check(timestamp, signature)).toBe(true);
            expect(check(null, signature)).toBe(false);
            expect(check(timestamp, null)).toBe(false);
            expect(check(`0${timestamp}`, signature)).toBe(false);
            expect(check(`${timestamp}.0`, signature)).toBe(false);
            expect(check(timestamp, signature.toUpperCase())).toBe(false);
            expect(check(timestamp, signature.slice(2))).toBe(false);
        });
    });

    describe("wire shapes", () => {
        /** What travels: plain JSON, so a value read back on the other side is exactly the one sent. */
        const overTheWire = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

        const tags: LayoutField = {
            kind: "multiselect",
            key: "levels",
            label: "Levels",
            hint: "Untagged lines show at every level.",
            options: [
                { value: "richness:healthy", label: "Richness: Healthy" },
                { value: "richness:fat-ass", label: "Richness: Fat-ass" },
            ],
        };
        const focus: LayoutField = {
            kind: "point",
            key: "focus",
            label: "Focal point",
            image: "src",
            hint: "click the part of the photo that has to stay in view; blank: centre",
        };

        it("carry a multiselect and a point field in a section's layout", () => {
            const manifest: Manifest = {
                contract: CONTRACT_VERSION,
                project: { name: "recipes", origin: "https://recipes.example" },
                sections: [
                    {
                        key: "recipes",
                        title: "Recipes",
                        description: "Every recipe.",
                        fields: [
                            {
                                kind: "list",
                                key: "",
                                label: "Recipes",
                                item: "recipe",
                                summary: "name",
                                empty: { levels: [] },
                                fields: [
                                    tags,
                                    {
                                        kind: "group",
                                        key: "photo",
                                        label: "Photo",
                                        fields: [
                                            { kind: "upload", key: "src", label: "Photo", upload: "photo" },
                                            focus,
                                        ],
                                    },
                                ],
                            },
                        ],
                    },
                ],
                uploads: {},
                flags: [],
                saving: { enabled: true },
                uploadMode: "local",
            };
            expect(overTheWire(manifest)).toEqual(manifest);
            expect(overTheWire(tags)).toEqual({
                kind: "multiselect",
                key: "levels",
                label: "Levels",
                hint: "Untagged lines show at every level.",
                options: [
                    { value: "richness:healthy", label: "Richness: Healthy" },
                    { value: "richness:fat-ass", label: "Richness: Fat-ass" },
                ],
            });
            expect(overTheWire(focus)).toEqual({
                kind: "point",
                key: "focus",
                label: "Focal point",
                image: "src",
                hint: "click the part of the photo that has to stay in view; blank: centre",
            });
            // Multiselect values are strings only, unlike a select's.
            expectTypeOf<
                Extract<LayoutField, { kind: "multiselect" }>["options"][number]["value"]
            >().toEqualTypeOf<string>();
            expectTypeOf<Extract<LayoutField, { kind: "point" }>["image"]>().toEqualTypeOf<string>();
        });

        it("let a successful save carry warnings, and leave them out", () => {
            const warned: SectionSaveResult = {
                ok: true,
                version: "7",
                warnings: [{ path: "recipes.0.photo.focus", message: "Too close to another spot." }],
            };
            const plain: SectionSaveResult = { ok: true, version: "8" };
            expect(overTheWire(warned)).toEqual(warned);
            expect(overTheWire(plain)).toEqual({ ok: true, version: "8" });
            expectTypeOf<Extract<SectionSaveResult, { ok: true }>["warnings"]>().toEqualTypeOf<
                { path: string; message: string }[] | undefined
            >();
            // A refusal has field errors, never warnings.
            expectTypeOf<Extract<SectionSaveResult, { ok: false }>>().not.toHaveProperty("warnings");
        });
    });
});

// SherRao/admin owns the contract; every repo keeps a byte-for-byte copy, so the whole file's hash is pinned here.
const CONTRACT_SHA256 = "c7f46426bde8e6e1f72a52c03edaad384732db9b5f571e6e9bbc1562ee576088";

describe("contract file", () => {
    it("is byte-for-byte the copy owned by SherRao/admin", () => {
        const file = readFileSync(new URL("../../src/lib/admin-contract.ts", import.meta.url));
        const hash = createHash("sha256").update(file).digest("hex");
        expect(
            hash,
            "src/lib/admin-contract.ts differs from the pinned copy. SherRao/admin owns the contract: make the change " +
                "there, then copy the whole file from SherRao/admin and update CONTRACT_SHA256 here.",
        ).toBe(CONTRACT_SHA256);
    });
});
