import { expect, test } from "bun:test";
import { TINTS, tintFor } from "./tint";

test("the same code always gets the same tint from the palette", () => {
	expect(tintFor("VES-001")).toBe(tintFor("VES-001"));
	expect(TINTS).toContain(tintFor("VES-001"));
});

test("different codes spread over the palette", () => {
	const codes = Array.from({ length: 60 }, (_, i) => `ART-${i}`);
	expect(new Set(codes.map(tintFor)).size).toBe(TINTS.length);
});
