import { expect, test } from "bun:test";
import {
	formatCbu,
	formatMoney,
	parseAmount,
	parsePrice,
	priceText,
	requestError,
	typedMoney,
} from "./settings";

test("money shows pesos with dots", () => {
	expect(formatMoney(70000)).toBe("$ 70.000");
	expect(formatMoney(250000)).toBe("$ 250.000");
	expect(formatMoney(999)).toBe("$ 999");
	expect(formatMoney(1234567)).toBe("$ 1.234.567");
});

test("typing keeps only digits, with dots and no leading zeros", () => {
	expect(typedMoney("$ 70.0000")).toBe("$ 700.000");
	expect(typedMoney("abc12x")).toBe("$ 12");
	expect(typedMoney("007")).toBe("$ 7");
	expect(typedMoney("")).toBe("$ ");
});

test("an amount must be a number above 0", () => {
	expect(parseAmount("$ 70.000")).toEqual({ amount: 70000 });
	expect(parseAmount("$ ")).toEqual({ error: "Escribí un monto." });
	expect(parseAmount("")).toEqual({ error: "Escribí un monto." });
	expect(parseAmount("$ 0")).toEqual({ error: "Tiene que ser mayor a 0." });
	expect(parseAmount("$ 99.999.999.999")).toEqual({
		error: "El monto es demasiado grande.",
	});
});

test("a CBU is shown in groups of four, an alias as it is", () => {
	expect(formatCbu("0170099220000067890123")).toBe(
		"0170 0992 2000 0067 8901 23",
	);
	expect(formatCbu("kation.ventas")).toBe("kation.ventas");
});

test("a rejected request shows the server's message, anything else the fallback", () => {
	const fallback = "No pudimos guardar. Probá de nuevo.";
	expect(
		requestError(400, { error: "Tiene que ser mayor a 0." }, fallback),
	).toBe("Tiene que ser mayor a 0.");
	expect(
		requestError(
			409,
			{ error: "Ya hay una cuenta con ese alias o CBU." },
			fallback,
		),
	).toBe("Ya hay una cuenta con ese alias o CBU.");
	expect(requestError(500, { error: "boom" }, fallback)).toBe(fallback);
	expect(requestError(0, {}, fallback)).toBe(fallback);
	expect(requestError(400, {}, fallback)).toBe(fallback);
});

test("a price is optional: empty means no price", () => {
	expect(parsePrice("")).toEqual({ price: null });
	expect(parsePrice("   ")).toEqual({ price: null });
});

test("a price takes whole pesos with dots, spaces or $", () => {
	expect(parsePrice("89900")).toEqual({ price: 89900 });
	expect(parsePrice("89.900")).toEqual({ price: 89900 });
	expect(parsePrice(" $ 1.234.567 ")).toEqual({ price: 1234567 });
});

test("a price with letters or signs is not a number", () => {
	for (const t of ["sesenta mil", "-5", "10,5", "12a", "1e3"])
		expect(parsePrice(t)).toEqual({
			error: "Escribí solo números, sin letras ni signos.",
		});
});

test("a price of 0 or past the limit is rejected", () => {
	expect(parsePrice("0")).toEqual({ error: "Tiene que ser mayor a 0." });
	expect(parsePrice("0.000")).toEqual({ error: "Tiene que ser mayor a 0." });
	expect(parsePrice("99.999.999.999")).toEqual({
		error: "El monto es demasiado grande.",
	});
});

test("a saved price is shown in the field with dots, none as empty", () => {
	expect(priceText(89900)).toBe("89.900");
	expect(priceText(null)).toBe("");
});
