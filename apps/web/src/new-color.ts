// Starting swatch of the color picker (the brand orange).
export const DEFAULT_SWATCH = "#FF5A1F";

export const GENERIC_COLOR_MESSAGE =
	"No pudimos agregar el color. Probá de nuevo.";

// <input type="color"> gives lowercase #rrggbb; the catalog stores uppercase.
export const normalizeSwatch = (hex: string) => hex.toUpperCase();

export const colorNameError = (name: string) =>
	name.trim() ? undefined : "Escribí el nombre del color.";

export function addColorErrorMessage(
	status: number,
	error: string,
	name: string,
) {
	return status === 409 && error.startsWith("Color already exists")
		? `Ya existe el color ${name}.`
		: GENERIC_COLOR_MESSAGE;
}
