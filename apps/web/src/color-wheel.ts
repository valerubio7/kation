const INK = "#14213D";
const SURFACE = "#FFF1D6";

// Light swatches (luminance above this) get a border so they don't vanish on the dialog.
export const LIGHT_LUMINANCE = 0.5;

// Relative luminance (WCAG) of a #RRGGBB color.
export function luminance(hex: string): number {
	const [r, g, b] = [1, 3, 5].map((k) => {
		const x = Number.parseInt(hex.slice(k, k + 2), 16) / 255;
		return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const isLightSwatch = (hex: string) => luminance(hex) > LIGHT_LUMINANCE;

// The text token (ink or surface) with more contrast over the swatch.
export function textColorFor(hex: string): "ink" | "surface" {
	const l = luminance(hex);
	const contrast = (o: string) => {
		const m = luminance(o);
		return (Math.max(l, m) + 0.05) / (Math.min(l, m) + 0.05);
	};
	return contrast(INK) >= contrast(SURFACE) ? "ink" : "surface";
}

export const clampIndex = (n: number, count: number) =>
	Math.max(0, Math.min(Math.max(count - 1, 0), n));

const PAGE = 4;

// Row a key moves to, or null when the key isn't a navigation key.
export function stepIndex(
	key: string,
	current: number,
	count: number,
): number | null {
	const to: Record<string, number> = {
		ArrowDown: current + 1,
		ArrowUp: current - 1,
		Home: 0,
		End: count - 1,
		PageDown: current + PAGE,
		PageUp: current - PAGE,
	};
	return key in to ? clampIndex(to[key], count) : null;
}
