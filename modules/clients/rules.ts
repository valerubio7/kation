// Pure rules for a client's data. Errors carry the input they are about.

export class ClientsError extends Error {
	constructor(
		readonly status: 400 | 404 | 409,
		message: string,
		// Input the message is about, so the screen can mark it.
		readonly field?: string,
	) {
		super(message);
	}
}

const bad = (message: string, field: string) =>
	new ClientsError(400, message, field);

// Any way of writing an Argentine mobile number → `549` + 10 digits.
export function normalizePhone(raw: string) {
	if (!/^[\d\s().+-]*$/.test(raw) || !/\d/.test(raw))
		throw bad("Escribí el teléfono solo con números.", "phone");
	let d = raw.replace(/\D/g, "");
	if (d.length > 10 && d.startsWith("54")) d = d.slice(2);
	if (d.length > 10 && d.startsWith("9")) d = d.slice(1);
	// A 15 sits right after an area code of 2 to 4 digits.
	const with15 =
		d.length === 12 && [2, 3, 4].some((i) => d.slice(i, i + 2) === "15");
	if (d.startsWith("0") || with15)
		throw bad("Escribilo sin el 0 ni el 15", "phone");
	if (d.length !== 10)
		throw bad(
			"El teléfono tiene que tener 10 números con el código de área, por ejemplo 11 2345 6789.",
			"phone",
		);
	return `549${d}`;
}

export function normalizeTiktok(raw: string) {
	const user = raw.trim().replace(/^@/, "").toLowerCase();
	if (!user) throw bad("Escribí el usuario de TikTok.", "tiktokUser");
	if (!/^[a-z0-9._]{2,24}$/.test(user))
		throw bad(
			"El usuario de TikTok tiene de 2 a 24 letras, números, puntos o guiones bajos.",
			"tiktokUser",
		);
	return user;
}

export function normalizeName(raw: string) {
	const name = raw.trim().replace(/\s+/g, " ");
	if (!name) throw bad("Escribí el nombre.", "name");
	return name;
}

// 11 digits whose last one is the check digit of the first ten.
export function normalizeCuit(raw: string) {
	const cuit = raw.replace(/[\s-]/g, "");
	if (!/^[0-9]{11}$/.test(cuit))
		throw bad("El CUIL/CUIT tiene 11 números.", "cuit");
	const weights = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
	const sum = weights.reduce((t, w, i) => t + w * Number(cuit[i]), 0);
	const expected = 11 - (sum % 11);
	if (expected === 10 || Number(cuit[10]) !== expected % 11)
		throw bad(
			"El número de control del CUIL/CUIT no coincide. Revisalo.",
			"cuit",
		);
	return cuit;
}

// The DNI is the middle 8 digits of the CUIL/CUIT; it is never stored.
export const dniOf = (cuit: string | null) => cuit?.slice(2, 10) ?? null;

// Argentine postal code: 4 digits, or the older letter + 4 digits + 3 letters.
export function normalizePostalCode(raw: string) {
	const code = raw.replace(/\s+/g, "").toUpperCase();
	if (!/^([0-9]{4}|[A-Z][0-9]{4}[A-Z]{3})$/.test(code))
		throw bad(
			"El código postal no es válido, por ejemplo 5900 o X5900ABC.",
			"postalCode",
		);
	return code;
}

export type ClientData = {
	cuit: string | null;
	ivaCondition: string | null;
	province: string | null;
	locality: string | null;
	postalCode: string | null;
	delivery: string | null;
	transportId: string | null;
	shippingDestination: string | null;
};

// "Alta por completar" is computed, never stored (S43).
export function missingFields(c: ClientData) {
	const missing: (keyof ClientData)[] = [];
	for (const k of [
		"cuit",
		"ivaCondition",
		"province",
		"locality",
		"postalCode",
		"delivery",
	] as const)
		if (c[k] === null) missing.push(k);
	if (c.delivery === "shipping")
		for (const k of ["transportId", "shippingDestination"] as const)
			if (c[k] === null) missing.push(k);
	return missing;
}

// Money, as the messages show it: 50000 → "$50.000".
export const pesos = (n: number) =>
	`$${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
