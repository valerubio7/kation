// Placeholder colors for articles without a photo (maiz, rosa, verde, brand, beige, blue).
export const TINTS = [
	"#FFC93C",
	"#FF9EC4",
	"#2AA39D",
	"#FF5A1F",
	"#D9C2A0",
	"#8FB8DE",
];

// Deterministic: a code keeps its color on every render and device.
export function tintFor(code: string): string {
	let h = 0;
	for (const ch of code) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
	return TINTS[h % TINTS.length];
}
