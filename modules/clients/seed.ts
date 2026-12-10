// Example clientas for local development; run by `bun run db:seed` after the
// Ajustes seed (it needs the bank accounts and transports).
import { listBankAccounts, listTransports } from "../settings/settings";
import {
	type ClientPatch,
	createClient,
	creditMovement,
	listClients,
	type MovementInput,
	registerPayment,
	registerRefund,
	updateClient,
	voidMovement,
} from "./clients";

type Pay = {
	amount: number;
	date: string;
	// Cash has no account or number and is credited when loaded.
	cash?: true;
	bank?: 0 | 1;
	op?: string;
	// A transfer is left por acreditar unless set.
	credited?: true;
	void?: string;
};
type Example = {
	name: string;
	phone: string;
	tiktok: string;
	// Absent: her seña is still por cargar.
	deposit?: Pay;
	// Data of the alta; transport is a name from Ajustes.
	data?: Omit<ClientPatch, "transportId"> & { transport?: string };
	payments?: Pay[];
	refund?: Pay;
};

const full = (
	cuit: string,
	province: string,
	locality: string,
	postalCode: string,
) => ({
	cuit,
	ivaCondition: "final_consumer",
	province,
	locality,
	postalCode,
});

const examples: Example[] = [
	{
		name: "Camila Fernández",
		phone: "11 5234 7781",
		tiktok: "cami.fernandez",
		deposit: {
			amount: 50000,
			bank: 0,
			op: "MP-48210931",
			date: "2026-12-01",
			credited: true,
		},
		data: {
			...full(
				"27301122336",
				"Ciudad Autónoma de Buenos Aires",
				"Palermo",
				"1425",
			),
			delivery: "pickup",
		},
		payments: [
			{
				amount: 80000,
				bank: 0,
				op: "MP-48311002",
				date: "2026-12-04",
				credited: true,
			},
		],
	},
	{
		name: "Agustina Rossi",
		phone: "351 612 3345",
		tiktok: "agus.rossi",
		deposit: {
			amount: 50000,
			bank: 1,
			op: "TR-90233471",
			date: "2026-12-02",
			credited: true,
		},
		data: {
			...full("27274567894", "Córdoba", "Villa Carlos Paz", "5152"),
			ivaCondition: "monotributista",
			delivery: "shipping",
			transport: "Vía Cargo",
			shippingDestination: "Sucursal Vía Cargo Carlos Paz",
		},
		payments: [
			{ amount: 120000, bank: 1, op: "TR-90233999", date: "2026-12-05" },
		],
	},
	{
		name: "Julieta Benítez",
		phone: "341 558 9021",
		tiktok: "juli.benitez",
		deposit: {
			amount: 50000,
			bank: 0,
			op: "MP-48220112",
			date: "2026-12-02",
			credited: true,
		},
		data: {
			...full("27339876547", "Santa Fe", "Rosario", "2000"),
			delivery: "shipping",
			transport: "Correo Argentino",
			shippingDestination: "Sucursal Correo Argentino Rosario Centro",
		},
	},
	{
		// Only her seña, still por acreditar: Al día.
		name: "Martina Sosa",
		phone: "261 455 0912",
		tiktok: "marti.sosa",
		deposit: { amount: 50000, bank: 0, op: "MP-48230777", date: "2026-12-03" },
	},
	{
		name: "Lucía Gómez",
		phone: "11 6045 2290",
		tiktok: "lucigomez_",
		deposit: {
			amount: 50000,
			bank: 1,
			op: "TR-90244010",
			date: "2026-12-03",
			credited: true,
		},
		data: { cuit: "27351234569", delivery: "pickup" },
		payments: [
			{ amount: 30000, bank: 0, op: "MP-48240001", date: "2026-12-06" },
			{
				amount: 30000,
				bank: 0,
				op: "MP-48240002",
				date: "2026-12-06",
				void: "Se cargó dos veces el mismo comprobante",
			},
		],
	},
	{
		name: "Valentina Acosta",
		phone: "223 498 6677",
		tiktok: "vale.acosta",
		deposit: {
			amount: 50000,
			bank: 0,
			op: "MP-48250333",
			date: "2026-12-04",
			credited: true,
		},
		data: {
			...full("27298881115", "Buenos Aires", "Mar del Plata", "7600"),
			delivery: "pickup",
		},
		payments: [
			{
				amount: 60000,
				bank: 0,
				op: "MP-48250334",
				date: "2026-12-07",
				credited: true,
			},
		],
		// 110.000 a favor; she gets part back.
		refund: { amount: 20000, bank: 0, op: "MP-48250900", date: "2026-12-09" },
	},
	{
		name: "Florencia Díaz",
		phone: "299 533 1408",
		tiktok: "flor.diaz.ok",
		deposit: {
			amount: 50000,
			bank: 1,
			op: "TR-90255120",
			date: "2026-12-05",
			credited: true,
		},
		data: {
			...full("27315552228", "Neuquén", "Neuquén", "8300"),
			ivaCondition: "registered",
			delivery: "shipping",
			transport: "Andreani",
			shippingDestination: "Av. Argentina 1450, Neuquén",
		},
		payments: [
			{ amount: 45000, bank: 1, op: "TR-90255121", date: "2026-12-08" },
		],
	},
	{
		name: "Rocío Pereyra",
		phone: "381 477 2650",
		tiktok: "ro.pereyra",
		deposit: {
			amount: 50000,
			bank: 0,
			op: "MP-48260555",
			date: "2026-12-06",
			credited: true,
		},
		data: { province: "Tucumán", locality: "San Miguel de Tucumán" },
	},
	{
		// Seña por cargar: nothing loaded yet.
		name: "Antonella Ruiz",
		phone: "341 600 1188",
		tiktok: "anto.ruiz",
	},
	{
		// Seña por cargar, but she already paid something in cash.
		name: "Brenda Molina",
		phone: "11 4012 7765",
		tiktok: "brenda.molina",
		payments: [{ amount: 30000, date: "2026-12-08", cash: true }],
	},
	{
		// Seña and a payment, both in cash.
		name: "Sofía Herrera",
		phone: "223 540 3321",
		tiktok: "sofi.herrera",
		deposit: { amount: 50000, date: "2026-12-07", cash: true },
		data: { cuit: "27362109871", delivery: "pickup" },
		payments: [{ amount: 25000, date: "2026-12-09", cash: true }],
	},
];

// Skips a clienta already there (by her TikTok), so a second run adds nothing.
export async function seedClients() {
	const banks = await listBankAccounts();
	if (banks.length < 2) throw new Error("Seed Ajustes before the clientas.");
	const transports = new Map(
		(await listTransports()).map((t) => [t.name, t.id]),
	);
	const have = new Set((await listClients("", "all")).map((c) => c.tiktokUser));
	const move = (p: Pay): MovementInput => {
		if (p.cash) return { method: "cash", amount: p.amount, date: p.date };
		if (p.bank === undefined || !p.op)
			throw new Error("A transfer needs bank and op.");
		return {
			method: "transfer",
			amount: p.amount,
			bankAccountId: banks[p.bank].id,
			operationNumber: p.op,
			date: p.date,
		};
	};
	let created = 0;
	for (const e of examples) {
		if (have.has(e.tiktok)) continue;
		const c = await createClient({
			name: e.name,
			phone: e.phone,
			tiktokUser: e.tiktok,
		});
		created++;
		if (e.deposit) {
			const row = await registerPayment(c.id, move(e.deposit), "deposit");
			if (e.deposit.credited) await creditMovement(row.id);
		}
		if (e.data) {
			const { transport, ...rest } = e.data;
			const transportId = transport ? transports.get(transport) : undefined;
			await updateClient(c.id, {
				...rest,
				...(transportId ? { transportId } : {}),
			});
		}
		for (const p of e.payments ?? []) {
			const row = await registerPayment(c.id, move(p));
			if (p.void) await voidMovement(row.id, p.void);
			else if (p.credited) await creditMovement(row.id);
		}
		if (e.refund) await registerRefund(c.id, move(e.refund));
	}
	return created;
}
