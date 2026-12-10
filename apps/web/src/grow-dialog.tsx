import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

const box = (r: DOMRect, radius: number) => {
	const w = document.documentElement.clientWidth;
	const h = document.documentElement.clientHeight;
	return `inset(${r.top}px ${w - r.right}px ${h - r.bottom}px ${r.left}px round ${radius}px)`;
};

// A dialog card that grows from the button that opened it (clip-path morph).
// `children` gets the guarded close: it does nothing while `busy` is set.
export function GrowDialog({
	open,
	opener,
	fallback,
	small,
	from = "var(--brand)",
	busy,
	dirty,
	onClose,
	children,
}: {
	open: boolean;
	opener: HTMLElement | null;
	// Where focus goes back to when the opener is gone.
	fallback: string;
	small?: boolean;
	// Surface color the card grows from.
	from?: string;
	busy: { current: boolean };
	dirty: { current: boolean };
	onClose: () => void;
	children: (close: () => void) => React.ReactNode;
}) {
	// Stays mounted until the closing animation ends.
	const [shown, setShown] = useState(false);
	if (open && !shown) setShown(true);
	const root = useRef<HTMLDivElement>(null);
	const card = useRef<HTMLDivElement>(null);
	const morph = useRef<HTMLDivElement>(null);

	// Everything behind the dialog is inert while it is open.
	// A layout effect, so the opener is focusable again when focus returns to it.
	useLayoutEffect(() => {
		const app = document.getElementById("root");
		if (!app || !open) return;
		app.inert = true;
		return () => {
			app.inert = false;
		};
	}, [open]);

	useLayoutEffect(() => {
		const r = root.current;
		const c = card.current;
		const m = morph.current;
		if (!shown || !r || !c || !m) return;
		const button = opener?.isConnected
			? opener
			: document.querySelector<HTMLElement>(fallback);
		if (open)
			r.querySelector<HTMLElement>("input,select,textarea")?.focus({
				preventScroll: true,
			});
		else button?.focus({ preventScroll: true });
		let anim: Animation;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
			anim = c.animate([{ opacity: open ? 0 : 1 }, { opacity: open ? 1 : 0 }], {
				duration: 160,
				easing: "linear",
				fill: "forwards",
			});
		} else {
			const start = {
				clipPath: box((button ?? c).getBoundingClientRect(), 24),
				backgroundColor: from,
			};
			const to = {
				clipPath: box(c.getBoundingClientRect(), 32),
				backgroundColor: "var(--surface)",
			};
			r.dataset.morphing = "true";
			anim = m.animate(open ? [start, to] : [to, start], {
				duration: open ? 320 : 240,
				easing: open ? "cubic-bezier(.22,1,.36,1)" : "cubic-bezier(.4,0,1,1)",
				fill: "forwards",
			});
		}
		anim.onfinish = () => {
			delete r.dataset.morphing;
			if (!open) setShown(false);
		};
		return () => {
			anim.onfinish = null;
			anim.cancel();
		};
	}, [open, shown, opener, fallback, from]);

	if (!shown) return null;

	// No closing while something is being sent.
	const close = () => {
		if (!busy.current) onClose();
	};
	return createPortal(
		// biome-ignore lint/a11y/noStaticElementInteractions: handles Esc and the Tab trap for the dialog it wraps
		<div
			ref={root}
			className={`k-dlg${small ? " k-dlg--sm" : ""}`}
			data-state={open ? "open" : "closed"}
			onKeyDown={(e) => {
				if (e.code === "Escape") {
					e.preventDefault();
					close();
				} else if (e.code === "Tab") {
					const f = [
						...e.currentTarget.querySelectorAll<HTMLElement>(
							"button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])",
						),
					];
					const a = f[0];
					const z = f[f.length - 1];
					if (e.shiftKey && document.activeElement === a) {
						e.preventDefault();
						z.focus();
					} else if (!e.shiftKey && document.activeElement === z) {
						e.preventDefault();
						a.focus();
					}
				}
			}}
		>
			{/* biome-ignore lint/a11y/noStaticElementInteractions: a backdrop click; Esc is the keyboard way to close */}
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: Esc is the keyboard way to close */}
			<div
				className="k-dlg__scrim"
				onClick={() => {
					if (!dirty.current) close();
				}}
			/>
			<div className="k-dlg__mw" aria-hidden="true">
				<div ref={morph} className="k-dlg__morph" />
			</div>
			<div className="k-dlg__cw">
				<div
					ref={card}
					className="k-dlg__card"
					role="dialog"
					aria-modal="true"
					aria-labelledby="k-dlg-title"
				>
					{children(close)}
				</div>
			</div>
		</div>,
		document.body,
	);
}
