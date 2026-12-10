// Pure rules of the article screen; the server stays the authority.
export type Variant = {
	id: string;
	size: string;
	sizeEquivalents: string[];
	colorId: string;
	color: string;
	description: string;
	quantity: number;
	photo: string | null;
};

export type Group = {
	id: string;
	color: string;
	description: string;
	photo: string | null;
	total: number;
	variants: Variant[];
};

// Same rule as the server: descriptions match ignoring case and extra spaces.
const norm = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
export const groupId = (color: string, description: string) =>
	`${color}|${norm(description)}`;

// One group per color + description; sizes follow the catalog order.
export function groupVariants(
	variants: Variant[],
	sizeOrder: string[],
): Group[] {
	const groups = new Map<string, Group>();
	for (const v of variants) {
		const id = groupId(v.color, v.description);
		const g = groups.get(id) ?? {
			id,
			color: v.color,
			description: v.description,
			photo: v.photo,
			total: 0,
			variants: [],
		};
		g.variants.push(v);
		g.total += v.quantity;
		groups.set(id, g);
	}
	const at = (s: string) => sizeOrder.indexOf(s);
	for (const g of groups.values())
		g.variants.sort((a, b) => at(a.size) - at(b.size));
	return [...groups.values()].sort((a, b) => a.id.localeCompare(b.id));
}

// What the user tapped: a color group (photo only) or one variant line inside it.
// A photo belongs to a color (and description), never to a size.
export type Selection = { groupId: string };

// Nothing selected (or a group that is gone): the first group's photo shows.
export const shownGroup = (groups: Group[], selection?: Selection) =>
	groups.find((g) => g.id === selection?.groupId) ?? groups[0];

export const photoStatus = (g: Group) =>
	g.description ? `“${g.description}”` : g.photo ? "Con foto" : "Sin foto";

export const equivalentsText = (equivalents: string[]) =>
	equivalents.map((e) => ` · ${e}`).join("");

export const groupLabel = (g: { color: string; description: string }) =>
	g.description ? `${g.color} · ${g.description}` : g.color;

export const formatDate = (iso: string) => iso.split("-").reverse().join("/");

// Quantity stepper.
export const clampQuantity = (n: number, min: number, max: number) =>
	Number.isNaN(n) ? min : Math.min(max, Math.max(min, n));

export const stepQuantity = (
	current: string | number,
	delta: number,
	min: number,
	max: number,
) => clampQuantity(Math.trunc(Number(current)) + delta, min, max);

export function quantityError(
	raw: string,
	min: number,
	max: number,
): string | undefined {
	const n = Number(raw);
	if (raw.trim() === "" || !Number.isInteger(n) || n < min)
		return `Poné una cantidad de ${min} o más.`;
	if (n > max)
		return `No podés clasificar más de lo que hay sin clasificar (${max}).`;
}

// Photos: the browser downsizes before uploading (decision L34).
export const MAX_PHOTO_SIDE = 1600;
export const PHOTO_TYPE_MESSAGE = "La foto tiene que ser JPG, PNG o WebP.";
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function scaledSize(width: number, height: number) {
	const k = Math.min(1, MAX_PHOTO_SIDE / Math.max(width, height));
	return {
		width: Math.max(1, Math.round(width * k)),
		height: Math.max(1, Math.round(height * k)),
	};
}

export const photoFileError = (type: string) =>
	PHOTO_TYPES.includes(type) ? undefined : PHOTO_TYPE_MESSAGE;

export function uploadErrorMessage(status: number, error: string) {
	if (status === 400 && error.startsWith("Photo must be"))
		return PHOTO_TYPE_MESSAGE;
	if (status === 413) return "La foto pesa más de 10 MB.";
	return "No pudimos subir la foto. Probá de nuevo.";
}

export function classifyErrorMessage(status: number, error: string) {
	const left = /^Not enough unsorted units: (\d+) left/.exec(error)?.[1];
	if (status === 409 && left)
		return `No hay suficientes sin clasificar: quedan ${left}.`;
	return "No pudimos clasificar. Probá de nuevo.";
}

export type ClassifyMode = "existing" | "normal" | "outlet";

export const defaultClassifyMode = (variantCount: number): ClassifyMode =>
	variantCount > 0 ? "existing" : "normal";

export const existingError = (variantId: string) =>
	variantId ? undefined : "Elegí una variante.";

// A card picked in Existente stays in state when the mode changes: only
// Existente may use it, or Outlet/Nueva would classify into that variant.
export const pickedVariant = <V extends { id: string }>(
	mode: ClassifyMode,
	variants: V[],
	variantId: string,
) =>
	mode === "existing" ? variants.find((x) => x.id === variantId) : undefined;

export const ENTRY_ERROR = "No pudimos cargar el ingreso. Probá de nuevo.";

export const classifiedMessage = (r: Classified) =>
	"outlet" in r
		? `Pasaste ${r.quantity} al outlet.`
		: `Clasificaste ${r.quantity} · ${r.size} · ${groupLabel(r)}.`;

export type Size = { name: string; type: string; equivalents: string[] };
export type Color = { id: string; name: string; swatch: string };

export type ArticleDetail = {
	id: string;
	code: string;
	name: string;
	location: string;
	enteredOn: string;
	sizeType: string;
	unsortedQuantity: number;
	outletQuantity: number;
	listPrice: number | null;
	outletPrice: number | null;
	stock: number;
	variants: Variant[];
};

export type Classified =
	| { outlet: true; quantity: number }
	| { quantity: number; size: string; color: string; description: string };
