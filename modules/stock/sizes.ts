// Sizes and their equivalences are fixed in code: nobody adds or edits them at
// runtime. This is the single source of truth; the database check is built from it.

// Order is the column order of the equivalence table.
export const SIZE_TYPES = [
	"letters",
	"numbers",
	"numbered",
	"asian",
	"single",
] as const;
export type SizeType = (typeof SIZE_TYPES)[number];

export const SINGLE_SIZE = "ÚNICO";

// One row per group of equivalent sizes: letters, numbers, numbered, asian.
const ROWS: (string | null)[][] = [
	["XS", "34", null, "85"],
	["S", "36", "1", "90"],
	["M", "38", "2", "95"],
	["L", "40", "3", "100"],
	["XL", "42", "4", "105"],
	["2XL", "44", "5", "110"],
	["3XL", "46", "6", null],
];

export type Size = { name: string; type: SizeType; equivalents: string[] };

// Ordered by format, then by table row.
export const SIZES: Size[] = [
	...SIZE_TYPES.slice(0, 4).flatMap((type, col) =>
		ROWS.flatMap((row) => {
			const name = row[col];
			if (!name) return [];
			const equivalents = row.filter((n): n is string => !!n && n !== name);
			return [{ name, type, equivalents }];
		}),
	),
	{ name: SINGLE_SIZE, type: "single", equivalents: [] },
];

// Case-insensitive lookup by name; names are unique across formats.
export const findSize = (input: string) =>
	SIZES.find((s) => s.name === input.trim().toUpperCase());
