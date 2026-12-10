import { expect, test } from "bun:test";
import {
	clampQuantity,
	classifiedMessage,
	classifyErrorMessage,
	defaultClassifyMode,
	equivalentsText,
	existingError,
	formatDate,
	groupVariants,
	PHOTO_TYPE_MESSAGE,
	photoFileError,
	photoStatus,
	pickedVariant,
	quantityError,
	scaledSize,
	shownGroup,
	stepQuantity,
	uploadErrorMessage,
} from "./article";

const v = (
	id: string,
	size: string,
	color: string,
	description: string,
	quantity: number,
	photo: string | null = null,
) => ({
	id,
	size,
	sizeEquivalents: [],
	colorId: color,
	color,
	description,
	quantity,
	photo,
});

test("variants group by color + description, sizes in catalog order", () => {
	const groups = groupVariants(
		[
			v("1", "L", "Rosa", "", 3),
			v("2", "M", "Rosa", "con flores", 2, "/p.jpg"),
			v("3", "M", "Rosa", "", 5),
			v("4", "S", "Negro", "", 1),
		],
		["S", "M", "L"],
	);
	expect(groups.map((x) => x.id)).toEqual([
		"Negro|",
		"Rosa|",
		"Rosa|con flores",
	]);
	expect(groups[1].variants.map((x) => x.size)).toEqual(["M", "L"]);
	expect(groups[1].total).toBe(8);
	expect(groups[2].photo).toBe("/p.jpg");
	expect(groups[0].photo).toBe(null);
});

test("descriptions that differ only in case or spaces are one group", () => {
	const groups = groupVariants(
		[
			v("1", "M", "Rosa", "Con  Flores", 1),
			v("2", "L", "Rosa", " con flores ", 1),
		],
		["M", "L"],
	);
	expect(groups).toHaveLength(1);
	expect(groups[0].description).toBe("Con  Flores");
});

test("no variants, no groups", () => {
	expect(groupVariants([], [])).toEqual([]);
});

test("equivalents are shown after the size", () => {
	expect(equivalentsText(["38", "2", "95"])).toBe(" · 38 · 2 · 95");
	expect(equivalentsText([])).toBe("");
});

test("the stepper stays between its bounds", () => {
	expect(stepQuantity("1", 1, 1, 4)).toBe(2);
	expect(stepQuantity(4, 1, 1, 4)).toBe(4);
	expect(stepQuantity(1, -1, 1, 4)).toBe(1);
	expect(stepQuantity("", 1, 1, 4)).toBe(1);
	expect(clampQuantity(Number.NaN, 1, 4)).toBe(1);
	expect(clampQuantity(9, 1, 4)).toBe(4);
});

test("quantity errors name the bounds", () => {
	expect(quantityError("3", 1, 4)).toBe(undefined);
	expect(quantityError("0", 1, 4)).toBe("Poné una cantidad de 1 o más.");
	expect(quantityError("", 1, 4)).toBe("Poné una cantidad de 1 o más.");
	expect(quantityError("1.5", 1, 4)).toBe("Poné una cantidad de 1 o más.");
	expect(quantityError("5", 1, 4)).toBe(
		"No podés clasificar más de lo que hay sin clasificar (4).",
	);
	expect(quantityError("5", 1, Number.POSITIVE_INFINITY)).toBe(undefined);
});

test("photos are scaled down to 1600 on the long side, never up", () => {
	expect(scaledSize(4000, 3000)).toEqual({ width: 1600, height: 1200 });
	expect(scaledSize(3000, 4000)).toEqual({ width: 1200, height: 1600 });
	expect(scaledSize(1600, 900)).toEqual({ width: 1600, height: 900 });
	expect(scaledSize(800, 600)).toEqual({ width: 800, height: 600 });
	expect(scaledSize(10000, 1)).toEqual({ width: 1600, height: 1 });
});

test("only JPG, PNG and WebP files are accepted", () => {
	for (const t of ["image/jpeg", "image/png", "image/webp"])
		expect(photoFileError(t)).toBe(undefined);
	expect(photoFileError("image/gif")).toBe(PHOTO_TYPE_MESSAGE);
	expect(PHOTO_TYPE_MESSAGE).toBe("La foto tiene que ser JPG, PNG o WebP.");
});

test("upload errors are in Spanish", () => {
	expect(
		uploadErrorMessage(400, "Photo must be a JPG, PNG or WebP image"),
	).toBe("La foto tiene que ser JPG, PNG o WebP.");
	expect(uploadErrorMessage(413, "Photo is larger than 10 MB")).toBe(
		"La foto pesa más de 10 MB.",
	);
	expect(uploadErrorMessage(500, "")).toBe(
		"No pudimos subir la foto. Probá de nuevo.",
	);
});

test("classify errors are in Spanish", () => {
	expect(classifyErrorMessage(409, "Not enough unsorted units: 3 left")).toBe(
		"No hay suficientes sin clasificar: quedan 3.",
	);
	expect(classifyErrorMessage(409, "Not enough unsorted units: 0 left")).toBe(
		"No hay suficientes sin clasificar: quedan 0.",
	);
	for (const [s, e] of [
		[400, "size: Required"],
		[500, ""],
	] as const)
		expect(classifyErrorMessage(s, e)).toBe(
			"No pudimos clasificar. Probá de nuevo.",
		);
});

test("toasts after classifying", () => {
	expect(classifiedMessage({ outlet: true, quantity: 4 })).toBe(
		"Pasaste 4 al outlet.",
	);
	expect(
		classifiedMessage({
			quantity: 5,
			size: "M",
			color: "Rosa",
			description: "",
		}),
	).toBe("Clasificaste 5 · M · Rosa.");
	expect(
		classifiedMessage({
			quantity: 1,
			size: "M",
			color: "Rosa",
			description: "con flores",
		}),
	).toBe("Clasificaste 1 · M · Rosa · con flores.");
});

test("dates read dd/mm/aaaa", () => {
	expect(formatDate("2026-11-25")).toBe("25/11/2026");
});

test("classify opens in Existente when the article has variants, else in Nueva", () => {
	expect(defaultClassifyMode(1)).toBe("existing");
	expect(defaultClassifyMode(0)).toBe("normal");
});

test("existing mode needs a chosen variant", () => {
	expect(existingError("")).toBe("Elegí una variante.");
	expect(existingError("abc")).toBeUndefined();
});

test("a picked variant only counts in Existente: Outlet and Nueva ignore it", () => {
	const variants = [v("1", "M", "Negro", "", 4)];
	expect(pickedVariant("existing", variants, "1")?.id).toBe("1");
	expect(pickedVariant("outlet", variants, "1")).toBeUndefined();
	expect(pickedVariant("normal", variants, "1")).toBeUndefined();
	expect(pickedVariant("existing", variants, "")).toBeUndefined();
});

const sample = () =>
	groupVariants(
		[
			v("1", "S", "Rosa", "", 3),
			v("2", "M", "Rosa", "", 0),
			v("3", "M", "Negro", "", 2, "/n.jpg"),
		],
		["S", "M"],
	);

test("with nothing selected the first group shows its photo", () => {
	const groups = sample();
	expect(shownGroup(groups, undefined)?.id).toBe("Negro|");
});

test("a selection shows its group; an unknown group falls back to the first", () => {
	const groups = sample();
	expect(shownGroup(groups, { groupId: "Rosa|" })?.id).toBe("Rosa|");
	expect(shownGroup(groups, { groupId: "Azul|" })?.id).toBe("Negro|");
	expect(shownGroup([], { groupId: "Rosa|" })).toBeUndefined();
});

test("the photo is per color: its caption never names a size", () => {
	const [negro, rosa] = sample();
	expect(photoStatus(negro)).toBe("Con foto");
	expect(photoStatus(rosa)).toBe("Sin foto");
	expect(photoStatus({ ...rosa, description: "manga larga" })).toBe(
		"“manga larga”",
	);
	// @ts-expect-error a photo belongs to a color, not to a size
	photoStatus(rosa, rosa.variants[1]);
});
