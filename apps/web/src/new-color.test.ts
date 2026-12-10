import { expect, test } from "bun:test";
import {
	addColorErrorMessage,
	colorNameError,
	DEFAULT_SWATCH,
	normalizeSwatch,
} from "./new-color";

test("the swatch is uppercased #RRGGBB", () => {
	expect(normalizeSwatch("#c26a4a")).toBe("#C26A4A");
	expect(normalizeSwatch("#C26A4A")).toBe("#C26A4A");
});

test("the default swatch is a valid one", () => {
	expect(DEFAULT_SWATCH).toMatch(/^#[0-9A-F]{6}$/);
});

test("an empty or blank name asks for one", () => {
	expect(colorNameError("")).toBe("Escribí el nombre del color.");
	expect(colorNameError("   ")).toBe("Escribí el nombre del color.");
	expect(colorNameError(" Rojo ")).toBe(undefined);
});

test("a duplicate names the color", () => {
	expect(addColorErrorMessage(409, "Color already exists: Rojo", "Rojo")).toBe(
		"Ya existe el color Rojo.",
	);
});

test("any other failure gets the generic message", () => {
	const generic = "No pudimos agregar el color. Probá de nuevo.";
	expect(addColorErrorMessage(400, "Swatch must be #RRGGBB", "Rojo")).toBe(
		generic,
	);
	expect(addColorErrorMessage(500, "", "Rojo")).toBe(generic);
	expect(addColorErrorMessage(0, "", "Rojo")).toBe(generic);
	expect(addColorErrorMessage(409, "Something else", "Rojo")).toBe(generic);
});
