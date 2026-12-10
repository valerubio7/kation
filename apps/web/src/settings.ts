const INT_MAX = 2147483647;

export const SAVE_ERROR = "No pudimos guardar. Probá de nuevo.";
export const ADD_ERROR = "No pudimos agregar. Probá de nuevo.";

const dotted = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, ".");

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

export const formatCbu = (key: string) =>
	/^\d{22}$/.test(key) ? key.replace(/(\d{4})(?=\d)/g, "$1 ") : key;

// 400 and 409 carry a message written for the person; anything else is ours.
export const requestError = (
	status: number,
	data: { error?: string },
	fallback: string,
) => ((status === 400 || status === 409) && data.error ? data.error : fallback);
