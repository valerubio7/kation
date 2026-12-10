// Pure rules of the article actions (correct, move to outlet, outlet, location); the server stays the authority.
export const NO_CHANGE = "No cambia nada.";
export const SAVE_ERROR = "No pudimos guardar. Probá de nuevo.";

const count = (raw: string) => {
	const n = Number(raw);
	return raw.trim() !== "" && Number.isInteger(n) ? n : undefined;
};

export const diffText = (from: number, to: number | undefined) =>
	`${from} → ${to ?? "—"}`;

export function correctionError(raw: string, current: number) {
	const n = count(raw);
	if (n === undefined || n < 0) return "Poné la cantidad contada: 0 o más.";
	if (n === current) return NO_CHANGE;
}

export function moveError(raw: string, available: number) {
	const n = count(raw);
	if (n === undefined || n < 1) return "Poné una cantidad de 1 o más.";
	if (n > available)
		return `No hay suficientes en esta variante: quedan ${available}.`;
}

// What the open form would change: the variant and one other number (stock or outlet).
export function fixEffect(raw: string, quantity: number, stock: number) {
	const n = count(raw);
	return {
		variant: diffText(quantity, n),
		other: diffText(stock, n === undefined ? n : stock - quantity + n),
	};
}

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

export function actionErrorMessage(status: number, error: string) {
	const left = /^Not enough units in this variant: (\d+) left/.exec(error)?.[1];
	if (status === 409 && left)
		return `No hay suficientes en esta variante: quedan ${left}.`;
	return SAVE_ERROR;
}

type Labeled = { size: string; color: string; description: string };
export const variantLabel = (v: Labeled) =>
	`${v.size} · ${v.color}${v.description ? ` · ${v.description}` : ""}`;

export const fixDoneMessage = (v: Labeled, quantity: number) =>
	`Corregiste ${variantLabel(v)}: ahora hay ${quantity}.`;
export const moveDoneMessage = (v: Labeled, quantity: number) =>
	`Pasaste ${quantity} de ${variantLabel(v)} al outlet.`;
export const outletDoneMessage = (quantity: number) =>
	`Outlet corregido: ahora hay ${quantity}.`;
export const locationDoneMessage = (name: string) =>
	`Ubicación cambiada a ${name}.`;
