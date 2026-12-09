import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icon";
import {
	codeError,
	createErrorMessage,
	normalizeCode,
	SIZE_FORMATS,
	type SizeType,
	sizesOf,
} from "./new-article";

type Location = { id: string; name: string };
type Errors = Partial<
	Record<"code" | "name" | "format" | "location" | "form", string>
>;

const ADD = Symbol("add");
const rise = (i: number) => ({ "--i": i }) as React.CSSProperties;

function FieldError({ id, message }: { id: string; message?: string }) {
	return (
		<p className="k-err" id={id} aria-live="polite">
			{message && (
				<>
					<Icon>
						<circle cx="12" cy="12" r="10" />
						<path d="M12 8v4M12 16h.01" />
					</Icon>
					<span>{message}</span>
				</>
			)}
		</p>
	);
}

async function post<T>(url: string, body: unknown) {
	const res = await fetch(url, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});
	const data = await res.json().catch(() => ({}));
	return { ok: res.ok, status: res.status, data: data as T };
}

function LocationCombobox({
	id,
	value,
	selected,
	error,
	onChange,
	onSelect,
}: {
	id: string;
	value: string;
	selected: Location | null;
	error?: string;
	onChange: (v: string) => void;
	onSelect: (l: Location) => void;
}) {
	const queryClient = useQueryClient();
	const { data = [] } = useQuery({
		queryKey: ["locations"],
		queryFn: async (): Promise<Location[]> => {
			const res = await fetch("/api/stock/locations");
			if (!res.ok) throw new Error(String(res.status));
			return res.json();
		},
	});
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(-1);
	const [addError, setAddError] = useState("");
	const list = `${id}-list`;
	const q = value.trim().toUpperCase();
	const exact = data.find((l) => l.name.toUpperCase() === q);
	const options = useMemo(() => {
		const found: (Location | typeof ADD)[] = data.filter((l) =>
			l.name.toUpperCase().includes(q),
		);
		if (q && !exact) found.push(ADD);
		return found;
	}, [data, q, exact]);

	async function pick(o: Location | typeof ADD) {
		setOpen(false);
		setActive(-1);
		setAddError("");
		if (o !== ADD) return onSelect(o);
		const r = await post<Location>("/api/stock/locations", { name: q });
		if (!r.ok)
			return setAddError("No pudimos agregar la ubicación. Probá de nuevo.");
		await queryClient.invalidateQueries({ queryKey: ["locations"] });
		onSelect(r.data);
	}

	return (
		<>
			<div className="k-cb">
				<input
					className="k-in"
					id={id}
					type="text"
					placeholder="Ej: B-3"
					role="combobox"
					aria-autocomplete="list"
					aria-expanded={open}
					aria-controls={list}
					aria-activedescendant={active >= 0 ? `${list}-${active}` : undefined}
					aria-required="true"
					aria-describedby={`${id}-e`}
					aria-invalid={!!(error || addError)}
					autoComplete="off"
					spellCheck={false}
					value={value}
					onChange={(e) => {
						onChange(e.target.value.toUpperCase());
						setAddError("");
						setActive(-1);
						setOpen(true);
					}}
					onFocus={() => setOpen(true)}
					onClick={() => setOpen(true)}
					onBlur={() => {
						if (exact && selected?.id !== exact.id) onSelect(exact);
						setOpen(false);
					}}
					onKeyDown={(e) => {
						if (e.code === "ArrowDown" || e.code === "ArrowUp") {
							e.preventDefault();
							setOpen(true);
							const n = options.length;
							if (n)
								setActive(
									e.code === "ArrowDown"
										? (active + 1) % n
										: (active - 1 + n) % n,
								);
						} else if (e.code === "Enter" && open) {
							e.preventDefault();
							const o = options[active] ?? exact;
							if (o) void pick(o);
						} else if (e.code === "Escape" && open) {
							// Closes the list only, not the dialog.
							e.preventDefault();
							e.stopPropagation();
							setOpen(false);
						}
					}}
				/>
				{open && (
					<div
						className="k-lb"
						id={list}
						role="listbox"
						aria-label="Ubicaciones"
						onMouseDown={(e) => e.preventDefault()}
					>
						{options.length ? (
							options.map((o, i) => (
								// biome-ignore lint/a11y/useKeyWithClickEvents: the keyboard path is the input's arrow keys and Enter
								<div
									tabIndex={-1}
									key={o === ADD ? "add" : o.id}
									id={`${list}-${i}`}
									role="option"
									aria-selected={o !== ADD && o.id === selected?.id}
									className={`k-lo${i === active ? " is-active" : ""}`}
									onClick={() => void pick(o)}
								>
									{o === ADD ? (
										<>
											<Icon>
												<path d="M12 5v14M5 12h14" />
											</Icon>
											<span>Agregar “{q}”</span>
										</>
									) : (
										<span>{o.name}</span>
									)}
								</div>
							))
						) : (
							<div className="k-lo k-lo--none" role="presentation">
								Todavía no hay ubicaciones. Escribí una para agregarla.
							</div>
						)}
					</div>
				)}
			</div>
			<FieldError id={`${id}-e`} message={error || addError} />
			<p className="k-hint">Elegí una del catálogo o agregá una nueva.</p>
		</>
	);
}

function Form({
	busyRef,
	onClose,
	onDirty,
	onDone,
}: {
	busyRef: { current: boolean };
	onClose: () => void;
	onDirty: (dirty: boolean) => void;
	onDone: (code: string) => void;
}) {
	const id = useId();
	const queryClient = useQueryClient();
	const codeRef = useRef<HTMLInputElement>(null);
	const nameRef = useRef<HTMLInputElement>(null);
	const { data: sizes = [] } = useQuery({
		queryKey: ["sizes"],
		queryFn: async (): Promise<{ name: string; type: string }[]> => {
			const res = await fetch("/api/stock/sizes");
			if (!res.ok) throw new Error(String(res.status));
			return res.json();
		},
		staleTime: Number.POSITIVE_INFINITY,
	});
	const formatRef = useRef<HTMLFieldSetElement>(null);
	const locRef = useRef<HTMLDivElement>(null);
	const [code, setCode] = useState("");
	const [name, setName] = useState("");
	const [format, setFormat] = useState<SizeType | "">("");
	const [loc, setLoc] = useState("");
	const [location, setLocation] = useState<Location | null>(null);
	const [errors, setErrors] = useState<Errors>({});
	const [busy, setBusy] = useState(false);
	const set = (e: Errors) => setErrors((old) => ({ ...old, ...e }));

	useEffect(() => {
		onDirty(!!(code || name || format || loc));
	}, [code, name, format, loc, onDirty]);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		const found: Errors = {
			code: codeError(code),
			name: name.trim() ? undefined : "Ingresá un nombre.",
			format: format ? undefined : "Elegí un formato de talle.",
			location: location
				? undefined
				: "Elegí una ubicación del catálogo o agregala.",
		};
		setErrors(found);
		const first = [
			[found.code, codeRef.current],
			[found.name, nameRef.current],
			[found.format, formatRef.current?.querySelector("input")],
			[found.location, locRef.current?.querySelector("input")],
		].find(([m]) => m);
		if (first) return (first[1] as HTMLElement | null)?.focus();
		if (!format || !location) return;
		setBusy(true);
		busyRef.current = true;
		const r = await post<{ code: string; error?: string }>(
			"/api/stock/articles",
			{ code, name: name.trim(), sizeType: format, locationId: location.id },
		).catch(() => ({ ok: false, status: 0, data: { code: "", error: "" } }));
		busyRef.current = false;
		setBusy(false);
		if (r.ok) {
			await queryClient.invalidateQueries({ queryKey: ["articles"] });
			return onDone(r.data.code);
		}
		const m = createErrorMessage(r.status, r.data.error ?? "", code);
		set({ [m.field]: m.message });
		if (m.field === "code") codeRef.current?.focus();
		if (m.field === "name") nameRef.current?.focus();
	}

	return (
		<form noValidate onSubmit={submit}>
			<div className="k-dlg__head k-rv" style={rise(0)}>
				<h2 className="k-dlg__title" id="k-dlg-title">
					Nuevo artículo
				</h2>
				<button
					type="button"
					className="k-dlg__x"
					aria-label="Cerrar"
					disabled={busy}
					onClick={onClose}
				>
					<Icon>
						<path d="M18 6 6 18M6 6l12 12" />
					</Icon>
				</button>
			</div>
			<div className="k-dlg__body">
				<div className="k-g2">
					<div className="k-fld k-rv" style={rise(1)}>
						<label className="k-lbl" htmlFor={`${id}-code`}>
							Código
						</label>
						<input
							ref={codeRef}
							className="k-in"
							placeholder="Ej: VES-002"
							id={`${id}-code`}
							type="text"
							maxLength={20}
							autoComplete="off"
							autoCapitalize="characters"
							spellCheck={false}
							aria-required="true"
							aria-describedby={`${id}-code-e ${id}-code-h`}
							aria-invalid={!!errors.code}
							value={code}
							onChange={(e) => {
								const v = normalizeCode(e.target.value);
								setCode(v);
								set({ code: codeError(v, true) });
							}}
							onBlur={() => code && set({ code: codeError(code) })}
						/>
						<FieldError id={`${id}-code-e`} message={errors.code} />
						<p className="k-hint" id={`${id}-code-h`}>
							No se puede cambiar después.
						</p>
					</div>
					<div className="k-fld k-rv" style={rise(2)}>
						<label className="k-lbl" htmlFor={`${id}-name`}>
							Nombre
						</label>
						<input
							ref={nameRef}
							className="k-in"
							placeholder="Ej: VESTIDO HIBISCO"
							id={`${id}-name`}
							type="text"
							autoComplete="off"
							aria-required="true"
							aria-describedby={`${id}-name-e`}
							aria-invalid={!!errors.name}
							value={name}
							onChange={(e) => {
								setName(e.target.value);
								set({ name: undefined });
							}}
						/>
						<FieldError id={`${id}-name-e`} message={errors.name} />
						<p className="k-hint">No puede repetirse.</p>
					</div>
				</div>
				<fieldset
					ref={formatRef}
					className="k-fld k-rv"
					style={rise(3)}
					aria-describedby={`${id}-fmt-e`}
				>
					<legend className="k-lbl">Formato de talle</legend>
					<div className="k-sg">
						{SIZE_FORMATS.map((f) => (
							<label className="k-sgo" key={f.value}>
								<input
									type="radio"
									name={`${id}-fmt`}
									value={f.value}
									aria-describedby={`${id}-fmt-${f.value}`}
									checked={format === f.value}
									onChange={() => {
										setFormat(f.value);
										set({ format: undefined });
									}}
								/>
								<span>{f.label}</span>
								<span
									className="k-tip"
									role="tooltip"
									id={`${id}-fmt-${f.value}`}
								>
									{sizesOf(sizes, f.value)}
								</span>
							</label>
						))}
					</div>
					<FieldError id={`${id}-fmt-e`} message={errors.format} />
				</fieldset>
				<div className="k-g2 k-g2--end">
					<div className="k-fld k-rv" style={rise(4)} ref={locRef}>
						<label className="k-lbl" htmlFor={`${id}-loc`}>
							Ubicación
						</label>
						<LocationCombobox
							id={`${id}-loc`}
							value={loc}
							selected={location}
							error={errors.location}
							onChange={(v) => {
								setLoc(v);
								setLocation(null);
								set({ location: undefined });
							}}
							onSelect={(l) => {
								setLocation(l);
								setLoc(l.name);
								set({ location: undefined });
							}}
						/>
					</div>
					<p className="k-note k-rv" style={rise(4)}>
						<Icon>
							<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
							<circle cx="12" cy="13" r="4" />
						</Icon>
						<span>
							<b>La foto va después.</b> Se sube desde el artículo, junto con
							las fotos de cada color.
						</span>
					</p>
				</div>
			</div>
			<div className="k-dlg__end k-rv" style={rise(5)}>
				<FieldError id={`${id}-form-e`} message={errors.form} />
				<div className="k-dlg__foot">
					<button type="submit" className="k-btn k-btn--sm" disabled={busy}>
						{busy ? "Creando…" : "Crear artículo"}
					</button>
				</div>
			</div>
		</form>
	);
}

const box = (r: DOMRect, radius: number) => {
	const w = document.documentElement.clientWidth;
	const h = document.documentElement.clientHeight;
	return `inset(${r.top}px ${w - r.right}px ${h - r.bottom}px ${r.left}px round ${radius}px)`;
};

export function NewArticleDialog({
	open,
	opener,
	onClose,
	onCreated,
}: {
	open: boolean;
	opener: HTMLElement | null;
	onClose: () => void;
	onCreated: (code: string) => void;
}) {
	// Stays mounted until the closing animation ends.
	const [shown, setShown] = useState(false);
	if (open && !shown) setShown(true);
	const root = useRef<HTMLDivElement>(null);
	const card = useRef<HTMLDivElement>(null);
	const morph = useRef<HTMLDivElement>(null);
	const dirty = useRef(false);
	const busy = useRef(false);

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
			: document.querySelector<HTMLElement>("[data-new-article]");
		if (open) r.querySelector("input")?.focus({ preventScroll: true });
		else button?.focus({ preventScroll: true });
		let anim: Animation;
		if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
			anim = c.animate([{ opacity: open ? 0 : 1 }, { opacity: open ? 1 : 0 }], {
				duration: 160,
				easing: "linear",
				fill: "forwards",
			});
		} else {
			const from = {
				clipPath: box((button ?? c).getBoundingClientRect(), 24),
				backgroundColor: "var(--brand)",
			};
			const to = {
				clipPath: box(c.getBoundingClientRect(), 32),
				backgroundColor: "var(--surface)",
			};
			r.dataset.morphing = "true";
			anim = m.animate(open ? [from, to] : [to, from], {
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
	}, [open, shown, opener]);

	if (!shown) return null;

	// No closing while the article is being sent.
	const close = () => {
		if (!busy.current) onClose();
	};
	return createPortal(
		// biome-ignore lint/a11y/noStaticElementInteractions: handles Esc and the Tab trap for the dialog it wraps
		<div
			ref={root}
			className="k-dlg"
			data-state={open ? "open" : "closed"}
			onKeyDown={(e) => {
				if (e.code === "Escape") {
					e.preventDefault();
					close();
				} else if (e.code === "Tab") {
					const f = [
						...e.currentTarget.querySelectorAll<HTMLElement>(
							"button:not([disabled]),input:not([disabled])",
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
					<Form
						busyRef={busy}
						onClose={close}
						onDone={onCreated}
						onDirty={(d) => {
							dirty.current = d;
						}}
					/>
				</div>
			</div>
		</div>,
		document.body,
	);
}
