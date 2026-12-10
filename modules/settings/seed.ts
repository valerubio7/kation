// Example Ajustes for local development; run by `bun run db:seed` only while
// there are no bank accounts, so the amounts someone set are never overwritten.
import {
	activateBankAccount,
	createBankAccount,
	createTransport,
	updateSettings,
} from "./settings";

export async function seedSettings() {
	await updateSettings({
		minimumOrder: 70000,
		freeShippingFrom: 250000,
		deposit: 50000,
	});
	const accounts: [alias: string, holder: string][] = [
		["kyp.moda.mp", "Katia Mora"],
		["0170099220000012345678", "Katia Mora"],
		["kyp.moda.brubank", "Katia Mora"],
	];
	// One at a time: the clientas seed picks accounts by creation order.
	for (const [alias, holder] of accounts) {
		const account = await createBankAccount(alias, holder);
		if (alias === accounts[0][0]) await activateBankAccount(account.id);
	}
	for (const name of ["Vía Cargo", "Correo Argentino", "Andreani"])
		await createTransport(name);
}
