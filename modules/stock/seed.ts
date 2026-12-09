// Example data for local development: `bun run db:seed`.
import { nonLocalHost } from "../../shared/db/local";
import * as s from "./stock";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
const host = nonLocalHost(url);
if (host) {
	console.error(`Refusing to seed a non-local database (${host}).`);
	process.exit(1);
}

import type { SizeType } from "./sizes";

type Row = [
	size: string,
	color: string,
	quantity: number,
	description?: string,
];

const colors: [name: string, swatch: string][] = [
	["Negro", "#1F1F24"],
	["Blanco", "#FFFFFF"],
	["Crema", "#F3E6C8"],
	["Rosa", "#F4A6C0"],
	["Rosa viejo", "#D9A5A8"],
	["Azul marino", "#1B2A5C"],
	["Celeste", "#8EC5E8"],
	["Verde oliva", "#6B7A3A"],
	["Terracota", "#C26A4A"],
	["Beige", "#D8C3A0"],
	["Gris melange", "#B5B5B8"],
];
const locations = ["A-1", "A-2", "B-1", "B-2", "B-3", "C-1", "C-2"];
const articles: {
	code: string;
	name: string;
	sizeType: SizeType;
	location: string;
	supplierCode: string;
	outlet?: boolean;
	entry: number;
	rows: Row[];
}[] = [
	{
		code: "VES-001",
		name: "VESTIDO HIBISCO",
		sizeType: "letters",
		location: "B-3",
		supplierCode: "LIU-883",
		entry: 14,
		rows: [
			["M", "Rosa", 5],
			["M", "Rosa", 2, "con flores blancas"],
			["L", "Negro", 3],
		],
	},
	{
		code: "REM-001",
		name: "REMERA BÁSICA ALGODÓN",
		sizeType: "letters",
		location: "A-1",
		supplierCode: "TEX-210",
		entry: 60,
		rows: [
			["S", "Blanco", 8],
			["M", "Blanco", 12],
			["L", "Blanco", 10],
			["M", "Negro", 9],
			["L", "Negro", 7],
			["XL", "Gris melange", 6],
		],
	},
	{
		code: "JEA-001",
		name: "JEAN MOM TIRO ALTO",
		sizeType: "numbers",
		location: "C-1",
		supplierCode: "DNM-045",
		entry: 36,
		rows: [
			["38", "Celeste", 6],
			["40", "Celeste", 8],
			["42", "Celeste", 5],
			["40", "Azul marino", 4],
		],
	},
	{
		code: "BLU-001",
		name: "BLUSA LINO MANGA 3/4",
		sizeType: "letters",
		location: "A-2",
		supplierCode: "LIU-912",
		entry: 24,
		rows: [
			["S", "Crema", 4],
			["M", "Crema", 6],
			["M", "Terracota", 5],
			["L", "Beige", 3],
		],
	},
	{
		code: "PAN-001",
		name: "PAÑUELO SEDA ESTAMPADO",
		sizeType: "single",
		location: "B-1",
		supplierCode: "ACC-007",
		entry: 30,
		rows: [
			["ÚNICO", "Rosa viejo", 6, "estampado floral"],
			["ÚNICO", "Azul marino", 5, "rayas blancas"],
			["ÚNICO", "Verde oliva", 4, "animal print"],
		],
	},
	{
		code: "BUZ-001",
		name: "BUZO OVERSIZE FRISA",
		sizeType: "letters",
		location: "C-2",
		supplierCode: "TEX-330",
		entry: 20,
		rows: [],
	},
	{
		code: "CAL-001",
		name: "CALZA DEPORTIVA",
		sizeType: "letters",
		location: "B-2",
		supplierCode: "SPT-118",
		outlet: true,
		entry: 18,
		rows: [
			["M", "Negro", 7],
			["L", "Negro", 5],
			["XL", "Negro", 2],
			["2XL", "Negro", 1],
		],
	},
	{
		code: "CAM-001",
		name: "CAMPERA DE JEAN",
		sizeType: "letters",
		location: "C-1",
		supplierCode: "DNM-061",
		entry: 12,
		rows: [
			["M", "Celeste", 4],
			["L", "Celeste", 3],
			["L", "Celeste", 1, "con tachas"],
		],
	},
];

const byName = <T extends { name: string }>(rows: T[]) =>
	new Map(rows.map((r) => [r.name.toLowerCase(), r]));

const idOf = (m: Map<string, { id: string }>, name: string) => {
	const row = m.get(name.toLowerCase());
	if (!row) throw new Error(`Missing ${name}`);
	return row.id;
};

if ((await s.listArticles()).some((a) => a.name === articles[0].name)) {
	console.log("Example data already loaded.");
	process.exit(0);
}

const haveColors = byName(await s.listColors());
for (const [name, swatch] of colors)
	if (!haveColors.has(name.toLowerCase())) await s.createColor(name, swatch);
const haveLocations = byName(await s.listLocations());
for (const name of locations)
	if (!haveLocations.has(name.toLowerCase())) await s.createLocation(name);

const colorIds = byName(await s.listColors());
const locationIds = byName(await s.listLocations());

for (const a of articles) {
	const item = await s.createArticle({
		code: a.code,
		name: a.name,
		sizeType: a.sizeType,
		locationId: idOf(locationIds, a.location),
		supplierCode: a.supplierCode,
		outlet: a.outlet,
	});
	await s.addEntry(item.id, a.entry);
	for (const [size, color, quantity, description = ""] of a.rows)
		await s.classify(item.id, {
			size,
			colorId: idOf(colorIds, color),
			description,
			quantity,
		});
}
console.log(`Loaded ${articles.length} example articles.`);
process.exit(0);
