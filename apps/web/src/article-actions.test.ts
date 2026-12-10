import { expect, test } from "bun:test";
import {
	actionErrorMessage,
	diffText,
	locationError,
	moveEffect,
	moveError,
	priceLabel,
	pricesDoneMessage,
	variantLabel,
} from "./article-actions";

test("the difference reads 'from → to', and a dash while the count is invalid", () => {
	expect(diffText(5, 4)).toBe("5 → 4");
	expect(diffText(5, undefined)).toBe("5 → —");
});

test("moving to the outlet takes 1 up to what the variant has", () => {
	expect(moveError("1", 2)).toBeUndefined();
	expect(moveError("2", 2)).toBeUndefined();
	expect(moveError("0", 2)).toBe("Poné una cantidad de 1 o más.");
	expect(moveError("", 2)).toBe("Poné una cantidad de 1 o más.");
	expect(moveError("3", 2)).toBe(
		"No hay suficientes en esta variante: quedan 2.",
	);
});

test("the effect of moving to the outlet on the variant and on the outlet", () => {
	expect(moveEffect("2", 5, 1)).toEqual({ variant: "5 → 3", other: "1 → 3" });
	expect(moveEffect("", 5, 1)).toEqual({ variant: "5 → —", other: "1 → —" });
});

test("a location must be picked and different from the current one", () => {
	expect(locationError("C-1", "B-3")).toBeUndefined();
	expect(locationError("B-3", "B-3")).toBe("Ya está en B-3.");
	expect(locationError(undefined, "B-3")).toBe(
		"Elegí una ubicación del catálogo o agregala.",
	);
});

test("server errors become Spanish messages", () => {
	expect(
		actionErrorMessage(409, "Not enough units in this variant: 2 left"),
	).toBe("No hay suficientes en esta variante: quedan 2.");
	expect(actionErrorMessage(500, "boom")).toBe(
		"No pudimos guardar. Probá de nuevo.",
	);
	expect(actionErrorMessage(0, "")).toBe("No pudimos guardar. Probá de nuevo.");
});

test("labels and toasts", () => {
	const v = { size: "M", color: "Rosa", description: "con flores" };
	expect(variantLabel(v)).toBe("M · Rosa · con flores");
	expect(variantLabel({ ...v, description: "" })).toBe("M · Rosa");
});

test("a price reads as pesos, a missing one as no price", () => {
	expect(priceLabel(89900)).toBe("$ 89.900");
	expect(priceLabel(null)).toBe("sin precio");
});

test("saving prices says what each one is now", () => {
	expect(pricesDoneMessage(89900, null)).toBe(
		"Precios guardados: lista $ 89.900 · outlet sin precio.",
	);
	expect(pricesDoneMessage(null, 62900)).toBe(
		"Precios guardados: lista sin precio · outlet $ 62.900.",
	);
});
