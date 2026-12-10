import { useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState } from "react";
import type { Color } from "./article";
import { ColorWheel } from "./color-wheel-picker";
import { FieldError, post } from "./form";
import { Icon } from "./icon";
import {
	addColorErrorMessage,
	colorNameError,
	DEFAULT_SWATCH,
	GENERIC_COLOR_MESSAGE,
	normalizeSwatch,
} from "./new-color";

// The wheel plus an "Agregar color" button under it (the wheel itself is untouched).
// The mini form is not a <form>: it lives inside the Clasificar form.
export function ColorField({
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
	const queryClient = useQueryClient();
	const [adding, setAdding] = useState(false);
	const [name, setName] = useState("");
	const [swatch, setSwatch] = useState(DEFAULT_SWATCH);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const opener = useRef<HTMLButtonElement>(null);
	const wheel = useRef<HTMLDivElement>(null);
	const empty = colors.length === 0;

	const back = () => {
		setAdding(false);
		setError("");
		setName("");
		setSwatch(DEFAULT_SWATCH);
		requestAnimationFrame(() => opener.current?.focus());
	};

	async function submit() {
		if (busy) return;
		const found = colorNameError(name);
		if (found) return setError(found);
		const clean = name.trim();
		setBusy(true);
		setError("");
		const r = await post<Color & { error?: string }>("/api/stock/colors", {
			name: clean,
			swatch: normalizeSwatch(swatch),
		}).catch(() => ({ ok: false, status: 0, data: { error: "" } }));
		if (!r.ok) {
			setBusy(false);
			return setError(
				addColorErrorMessage(r.status, r.data.error ?? "", clean) ||
					GENERIC_COLOR_MESSAGE,
			);
		}
		// The wheel remounts on the new color once the catalog has it.
		await queryClient.invalidateQueries({ queryKey: ["colors"] });
		setBusy(false);
		onChange((r.data as Color).id);
		setAdding(false);
		setName("");
		setSwatch(DEFAULT_SWATCH);
		requestAnimationFrame(() =>
			wheel.current?.querySelector<HTMLElement>("[role=listbox]")?.focus(),
		);
	}

	if (adding || empty)
		return (
			// biome-ignore lint/a11y/noStaticElementInteractions: Enter submits and Esc closes the mini form, not the dialog or the Clasificar form
			<div
				className="k-nc"
				onKeyDown={(e) => {
					if (
						e.code === "Enter" &&
						!(e.target as HTMLElement).closest("button[data-back]")
					) {
						e.preventDefault();
						e.stopPropagation();
						void submit();
					} else if (e.code === "Escape" && !empty) {
						e.preventDefault();
						e.stopPropagation();
						back();
					}
				}}
			>
				{empty && (
					<p className="k-hint">
						Todavía no hay colores en el catálogo. Agregá el primero.
					</p>
				)}
				<div className="k-nc__row">
					<label className="k-nc__sw" title="Elegir la muestra">
						<input
							type="color"
							aria-label="Muestra"
							value={swatch}
							disabled={busy}
							onChange={(e) => setSwatch(e.target.value)}
						/>
					</label>
					<div className="k-nc__fields">
						<label className="k-lbl" htmlFor={`${id}-name`}>
							Nombre
						</label>
						<input
							id={`${id}-name`}
							className="k-in"
							type="text"
							placeholder="Ej: Verde oliva"
							autoComplete="off"
							// biome-ignore lint/a11y/noAutofocus: the user just asked for this form
							autoFocus={!empty}
							value={name}
							disabled={busy}
							aria-required="true"
							aria-invalid={!!error}
							aria-describedby={`${id}-e`}
							onChange={(e) => {
								setName(e.target.value);
								setError("");
							}}
						/>
						<span className="k-nc__hex">Muestra {normalizeSwatch(swatch)}</span>
					</div>
				</div>
				<div className="k-nc__act">
					<button
						type="button"
						className="k-btn k-btn--brand k-btn--sm"
						disabled={busy}
						onClick={() => void submit()}
					>
						{busy ? "Agregando…" : "Agregar"}
					</button>
					{!empty && (
						<button
							type="button"
							data-back
							className="k-btn k-btn--outline k-btn--sm k-nc__x"
							aria-label="Volver a la rueda"
							disabled={busy}
							onClick={back}
						>
							<Icon>
								<path d="M18 6 6 18M6 6l12 12" />
							</Icon>
						</button>
					)}
				</div>
				<FieldError id={`${id}-e`} message={error} />
			</div>
		);

	return (
		<>
			<div ref={wheel}>
				<ColorWheel
					colors={colors}
					value={value}
					labelledBy={labelledBy}
					invalid={invalid}
					onChange={onChange}
				/>
			</div>
			<button
				ref={opener}
				type="button"
				className="k-nc__open"
				onClick={() => setAdding(true)}
			>
				<Icon>
					<path d="M12 5v14M5 12h14" />
				</Icon>
				Agregar color
			</button>
		</>
	);
}
