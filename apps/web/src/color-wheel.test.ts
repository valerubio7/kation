import { expect, test } from "bun:test";
import {
	clampIndex,
	isLightSwatch,
	stepIndex,
	textColorFor,
} from "./color-wheel";

test("text is ink on light swatches and surface on dark ones", () => {
	expect(textColorFor("#FFFFFF")).toBe("ink");
	expect(textColorFor("#F3E6C8")).toBe("ink");
	expect(textColorFor("#1F1F24")).toBe("surface");
	expect(textColorFor("#1B2A5C")).toBe("surface");
});

test("a swatch is light above 0.5 luminance", () => {
	expect(isLightSwatch("#FFFFFF")).toBe(true);
	expect(isLightSwatch("#F3E6C8")).toBe(true);
	expect(isLightSwatch("#8EC5E8")).toBe(true);
	expect(isLightSwatch("#C26A4A")).toBe(false);
	expect(isLightSwatch("#1F1F24")).toBe(false);
});

test("an index is clamped into the list", () => {
	expect(clampIndex(-3, 5)).toBe(0);
	expect(clampIndex(2, 5)).toBe(2);
	expect(clampIndex(9, 5)).toBe(4);
	expect(clampIndex(3, 0)).toBe(0);
});

test("keys map to the next row, clamped", () => {
	expect(stepIndex("ArrowDown", 0, 11)).toBe(1);
	expect(stepIndex("ArrowUp", 0, 11)).toBe(0);
	expect(stepIndex("Home", 6, 11)).toBe(0);
	expect(stepIndex("End", 6, 11)).toBe(10);
	expect(stepIndex("PageDown", 8, 11)).toBe(10);
	expect(stepIndex("PageDown", 2, 11)).toBe(6);
	expect(stepIndex("PageUp", 2, 11)).toBe(0);
	expect(stepIndex("a", 2, 11)).toBeNull();
});
