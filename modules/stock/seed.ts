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

type SizeType = "letters" | "numbers" | "single";
type Row = [
	size: string,
	color: string,
	quantity: number,
	description?: string,
];

const sizes: [string, SizeType][] = [
	...["XS", "S", "M", "L", "XL", "2XL", "3XL"].map(
		(n) => [n, "letters"] as [string, SizeType],
	),
	...["36", "38", "40", "42", "44", "46"].map(
		(n) => [n, "numbers"] as [string, SizeType],
	),
	["ÚNICO", "single"],
];
const colors = [
	"Negro",
	"Blanco",
	"Crema",
	"Rosa",
	"Rosa viejo",
	"Azul marino",
	"Celeste",
	"Verde oliva",
	"Terracota",
	"Beige",
	"Gris melange",
];
const locations = ["A-1", "A-2", "B-1", "B-2", "B-3", "C-1", "C-2"];
const articles: {
	name: string;
	sizeType: SizeType;
	location: string;
	supplierCode: string;
	outlet?: boolean;
	entry: number;
	rows: Row[];
}[] = [
	{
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
		name: "BUZO OVERSIZE FRISA",
		sizeType: "letters",
		location: "C-2",
		supplierCode: "TEX-330",
		entry: 20,
		rows: [],
	},
	{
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

if ((await s.listArticles()).some((a) => a.name === articles[0].name)) {
	console.log("Example data already loaded.");
	process.exit(0);
}

const haveSizes = byName(await s.listSizes());
for (const [name, type] of sizes)
	if (!haveSizes.has(name.toLowerCase())) await s.createSize({ name, type });
const haveColors = byName(await s.listColors());
for (const name of colors)
	if (!haveColors.has(name.toLowerCase())) await s.createColor(name);
const haveLocations = byName(await s.listLocations());
for (const name of locations)
	if (!haveLocations.has(name.toLowerCase())) await s.createLocation(name);

const sizeIds = byName(await s.listSizes());
const colorIds = byName(await s.listColors());
const locationIds = byName(await s.listLocations());
const idOf = (m: Map<string, { id: string }>, name: string) => {
	const row = m.get(name.toLowerCase());
	if (!row) throw new Error(`Missing ${name}`);
	return row.id;
};

for (const a of articles) {
	const item = await s.createArticle({
		name: a.name,
		sizeType: a.sizeType,
		locationId: idOf(locationIds, a.location),
		supplierCode: a.supplierCode,
		outlet: a.outlet,
	});
	await s.addEntry(item.id, a.entry);
	for (const [size, color, quantity, description = ""] of a.rows)
		await s.classify(item.id, {
			sizeId: idOf(sizeIds, size),
			colorId: idOf(colorIds, color),
			description,
			quantity,
		});
}
console.log(`Loaded ${articles.length} example articles.`);
process.exit(0);
