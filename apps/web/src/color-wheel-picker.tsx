import { useEffect, useId, useRef } from "react";
import type { Color } from "./article";
import { isLightSwatch, stepIndex, textColorFor } from "./color-wheel";

const ROW = 56;

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

// Wheel whose whole background is tinted with the centered color. The centered
// row is the selection: it follows the scroll, and keys/clicks scroll to a row.
export function ColorWheel({
	colors,
	value,
	labelledBy,
	invalid,
	onChange,
}: {
	colors: Color[];
	value: string;
	labelledBy: string;
	invalid: boolean;
	onChange: (id: string) => void;
}) {
	const id = useId();
	const list = useRef<HTMLDivElement>(null);
	const target = useRef<number | null>(null);
	const current = Math.max(
		0,
		colors.findIndex((c) => c.id === value),
	);
	const swatch = colors[current].swatch;
	const light = isLightSwatch(swatch);

	// Dim and shrink rows by distance to the center; runs per scroll frame, not per render.
	const sync = () => {
		const ul = list.current;
		if (!ul) return;
		const f = ul.scrollTop / ROW;
		for (const [j, li] of [...ul.children].entries()) {
			const d = Math.abs(j - f);
			(li as HTMLElement).style.opacity = String(
				Math.max(0.3, Math.min(1, 1 - d * 0.28)),
			);
			(li as HTMLElement).style.transform =
				`scale(${Math.max(0.85, Math.min(1, 1 - d * 0.05))})`;
		}
		const n = Math.max(0, Math.min(colors.length - 1, Math.round(f)));
		if (target.current === n) target.current = null;
		if (colors[n].id !== value) onChange(colors[n].id);
	};

	const go = (n: number) => {
		target.current = n;
		list.current?.scrollTo({
			top: n * ROW,
			behavior: reduced() ? "auto" : "smooth",
		});
		if (reduced()) sync();
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: styles only need the first paint
	useEffect(() => {
		if (list.current) list.current.scrollTop = current * ROW;
		sync();
	}, []);

	return (
		<div
			className={`k-whl${light ? " k-whl--lt" : ""}`}
			style={
				{
					"--bg": swatch,
					"--fg": `var(--${textColorFor(swatch)})`,
				} as React.CSSProperties
			}
		>
			<div
				ref={list}
				className="k-whl__list"
				role="listbox"
				tabIndex={0}
				aria-labelledby={labelledBy}
				aria-invalid={invalid}
				aria-activedescendant={`${id}-${current}`}
				onScroll={sync}
				onWheel={() => {
					target.current = null;
				}}
				onPointerDown={() => {
					target.current = null;
				}}
				onKeyDown={(e) => {
					const n = stepIndex(e.key, target.current ?? current, colors.length);
					if (n === null) return;
					e.preventDefault();
					go(n);
				}}
			>
				{colors.map((c, j) => (
					// biome-ignore lint/a11y/useKeyWithClickEvents: keys are handled on the listbox (aria-activedescendant)
					<div
						key={c.id}
						id={`${id}-${j}`}
						tabIndex={-1}
						role="option"
						aria-selected={j === current}
						onClick={() => {
							go(j);
							list.current?.focus({ preventScroll: true });
						}}
					>
						<span>{c.name}</span>
					</div>
				))}
			</div>
		</div>
	);
}
