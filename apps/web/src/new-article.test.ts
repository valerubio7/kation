import { expect, test } from "bun:test";
import {
	CODE_MESSAGE,
	codeError,
	createErrorMessage,
	GENERIC_MESSAGE,
	normalizeCode,
	sizesOf,
} from "./new-article";

test("the code is uppercased as you type", () => {
	expect(normalizeCode("ves-001")).toBe("VES-001");
});

test("valid codes have no error", () => {
	for (const c of ["A", "VES-001", "A-B-C", "1", "A".repeat(20)])
		expect(codeError(c)).toBe(undefined);
});

test("invalid codes get the server rule message", () => {
	for (const c of ["VES 001", "VES_1", "-A", "A-", "A--B", "Ñ", "A".repeat(21)])
		expect(codeError(c)).toBe(CODE_MESSAGE);
	expect(CODE_MESSAGE).toBe(
		"El código solo puede tener letras, números y guiones.",
	);
});

test("an empty code asks for one", () => {
	expect(codeError("")).toBe("Ingresá un código.");
});

test("while typing only forbidden characters are an error", () => {
	expect(codeError("VES-", true)).toBe(undefined);
	expect(codeError("", true)).toBe(undefined);
	expect(codeError("VES_", true)).toBe(CODE_MESSAGE);
});

test("server errors map to the right field in Spanish", () => {
	expect(
		createErrorMessage(409, "Article code already exists: VES-002", "VES-002"),
	).toEqual({
		field: "code",
		message: "Ya existe un artículo con el código VES-002.",
	});
	expect(
		createErrorMessage(409, "Article name already exists: Vestido", "VES-002"),
	).toEqual({
		field: "name",
		message: "Ya existe un artículo con ese nombre.",
	});
	expect(
		createErrorMessage(400, "Code must be 1 to 20 letters", "A--B"),
	).toEqual({ field: "code", message: CODE_MESSAGE });
});

test("any other error is generic", () => {
	for (const [status, error] of [
		[404, "Location not found"],
		[400, "name: Too small"],
		[500, ""],
	] as const)
		expect(createErrorMessage(status, error, "X")).toEqual({
			field: "form",
			message: GENERIC_MESSAGE,
		});
	expect(GENERIC_MESSAGE).toBe("No pudimos crear el artículo. Probá de nuevo.");
});

test("sizesOf lists the sizes of one format, in catalog order", () => {
	const sizes = [
		{ name: "XS", type: "letters" },
		{ name: "S", type: "letters" },
		{ name: "34", type: "numbers" },
		{ name: "M", type: "letters" },
		{ name: "ÚNICO", type: "single" },
	];
	expect(sizesOf(sizes, "letters")).toBe("XS · S · M");
	expect(sizesOf(sizes, "single")).toBe("ÚNICO");
	expect(sizesOf(sizes, "asian")).toBe("");
});
