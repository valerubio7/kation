import { formatMoney } from "./settings";

// Pure rules of the article actions (move to outlet, location); the server stays the authority.
export const NO_CHANGE = "No cambia nada.";
export const SAVE_ERROR = "No pudimos guardar. Probá de nuevo.";

const count = (raw: string) => {
	const n = Number(raw);
	return raw.trim() !== "" && Number.isInteger(n) ? n : undefined;
};

export const diffText = (from: number, to: number | undefined) =>
	`${from} → ${to ?? "—"}`;

export function moveError(raw: string, available: number) {
	const n = count(raw);
	if (n === undefined || n < 1) return "Poné una cantidad de 1 o más.";
	if (n > available)
		return `No hay suficientes en esta variante: quedan ${available}.`;
}

// What the open form would change: the variant and the outlet.
export function moveEffect(raw: string, quantity: number, outlet: number) {
	const n = count(raw);
	return {
		variant: diffText(quantity, n === undefined ? n : quantity - n),
		other: diffText(outlet, n === undefined ? n : outlet + n),
	};
}

export function locationError(selected: string | undefined, current: string) {
	if (!selected) return "Elegí una ubicación del catálogo o agregala.";
	if (selected === current) return `Ya está en ${current}.`;
}

export const priceLabel = (price: number | null) =>
	price === null ? "sin precio" : formatMoney(price);

export const pricesDoneMessage = (list: number | null, outlet: number | null) =>
	`Precios guardados: lista ${priceLabel(list)} · outlet ${priceLabel(outlet)}.`;

export function actionErrorMessage(status: number, error: string) {
	const left = /^Not enough units in this variant: (\d+) left/.exec(error)?.[1];
	if (status === 409 && left)
		return `No hay suficientes en esta variante: quedan ${left}.`;
	return SAVE_ERROR;
}

type Labeled = { size: string; color: string; description: string };
export const variantLabel = (v: Labeled) =>
	`${v.size} · ${v.color}${v.description ? ` · ${v.description}` : ""}`;

export const moveDoneMessage = (v: Labeled, quantity: number) =>
	`Pasaste ${quantity} de ${variantLabel(v)} al outlet.`;
export const locationDoneMessage = (name: string) =>
	`Ubicación cambiada a ${name}.`;
