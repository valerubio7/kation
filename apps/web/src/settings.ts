const INT_MAX = 2147483647;

// null: nobody has set that amount yet.
export type Amounts = {
	minimumOrder: number | null;
	freeShippingFrom: number | null;
	deposit: number | null;
};
export type Account = {
	id: string;
	alias: string;
	holder: string;
	active: boolean;
};
export type Transport = { id: string; name: string };

export const SAVE_ERROR = "No pudimos guardar. Probá de nuevo.";
export const ADD_ERROR = "No pudimos agregar. Probá de nuevo.";

export const dotted = (digits: string) =>
	digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export const formatMoney = (n: number) => `$ ${dotted(String(n))}`;

// What the amount field shows while typing: digits only, as money.
export const typedMoney = (text: string) =>
	`$ ${dotted(text.replace(/\D/g, "").replace(/^0+(?=\d)/, ""))}`;

// Same messages the server answers with, so a bad amount needs no request.
export function parseAmount(
	text: string,
): { amount: number } | { error: string } {
	const digits = text.replace(/\D/g, "");
	if (!digits) return { error: "Escribí un monto." };
	const amount = Number(digits);
	if (amount === 0) return { error: "Tiene que ser mayor a 0." };
	if (amount > INT_MAX) return { error: "El monto es demasiado grande." };
	return { amount };
}

// An optional price: empty is "no price", otherwise the amount rules apply.
export function parsePrice(
	text: string,
): { price: number | null } | { error: string } {
	if (!text.trim()) return { price: null };
	if (!/^[\d.\s$]+$/.test(text))
		return { error: "Escribí solo números, sin letras ni signos." };
	const r = parseAmount(text);
	return "error" in r ? r : { price: r.amount };
}

// What a price field shows for a saved price.
export const priceText = (price: number | null) =>
	price === null ? "" : dotted(String(price));

export const formatCbu = (key: string) =>
	/^\d{22}$/.test(key) ? key.replace(/(\d{4})(?=\d)/g, "$1 ") : key;

// 400 and 409 carry a message written for the person; anything else is ours.
export const requestError = (
	status: number,
	data: { error?: string },
	fallback: string,
) => ((status === 400 || status === 409) && data.error ? data.error : fallback);
