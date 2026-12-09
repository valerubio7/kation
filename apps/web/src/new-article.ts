// Pure rules of the "Nuevo artículo" form; the server stays the authority.
export const CODE_MESSAGE =
	"El código solo puede tener letras, números y guiones.";
export const GENERIC_MESSAGE = "No pudimos crear el artículo. Probá de nuevo.";

// Same rule as the server: A-Z 0-9, single hyphens inside, 1 to 20.
const CODE_FORMAT = /^[A-Z0-9]+(-[A-Z0-9]+)*$/;
const CODE_CHARS = /^[A-Z0-9-]*$/;

export const SIZE_FORMATS = [
	{ value: "letters", label: "Letras" },
	{ value: "numbers", label: "Números" },
	{ value: "numbered", label: "Numerados" },
	{ value: "asian", label: "Asiático" },
	{ value: "single", label: "Único" },
] as const;
export type SizeType = (typeof SIZE_FORMATS)[number]["value"];

// What a size-format chip shows on hover: its sizes, from GET /api/stock/sizes.
export const sizesOf = (
	sizes: { name: string; type: string }[],
	type: SizeType,
) =>
	sizes
		.filter((s) => s.type === type)
		.map((s) => s.name)
		.join(" · ");

export const normalizeCode = (raw: string) => raw.toUpperCase();

// `typing`: only forbidden characters count, so "VES-" is fine until you stop.
export function codeError(code: string, typing = false): string | undefined {
	if (typing) return CODE_CHARS.test(code) ? undefined : CODE_MESSAGE;
	if (!code) return "Ingresá un código.";
	return code.length <= 20 && CODE_FORMAT.test(code) ? undefined : CODE_MESSAGE;
}

export type CreateError = { field: "code" | "name" | "form"; message: string };

export function createErrorMessage(
	status: number,
	error: string,
	code: string,
): CreateError {
	if (status === 409 && error.startsWith("Article code already exists"))
		return {
			field: "code",
			message: `Ya existe un artículo con el código ${code}.`,
		};
	if (status === 409 && error.startsWith("Article name already exists"))
		return { field: "name", message: "Ya existe un artículo con ese nombre." };
	if (status === 400 && error.startsWith("Code must"))
		return { field: "code", message: CODE_MESSAGE };
	return { field: "form", message: GENERIC_MESSAGE };
}
