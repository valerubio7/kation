import { expect, test } from "bun:test";
import {
	actionErrorMessage,
	correctionError,
	diffText,
	fixEffect,
	locationError,
	moveEffect,
	moveError,
	outletDoneMessage,
	variantLabel,
} from "./article-actions";

test("the difference reads 'from → to', and a dash while the count is invalid", () => {
	expect(diffText(5, 4)).toBe("5 → 4");
	expect(diffText(5, undefined)).toBe("5 → —");
});

test("a correction takes 0 or more and must change something", () => {
	expect(correctionError("4", 5)).toBeUndefined();
	expect(correctionError("0", 5)).toBeUndefined();
	expect(correctionError("5", 5)).toBe("No cambia nada.");
	expect(correctionError("-1", 5)).toBe("Poné la cantidad contada: 0 o más.");
	expect(correctionError("", 5)).toBe("Poné la cantidad contada: 0 o más.");
	expect(correctionError("1.5", 5)).toBe("Poné la cantidad contada: 0 o más.");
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

test("the effect of a correction on the variant and on the stock", () => {
	expect(fixEffect("4", 5, 12)).toEqual({ variant: "5 → 4", other: "12 → 11" });
	expect(fixEffect("x", 5, 12)).toEqual({ variant: "5 → —", other: "12 → —" });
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
	expect(outletDoneMessage(3)).toBe("Outlet corregido: ahora hay 3.");
});
