import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { FieldError, post, rise } from "./form";
import { GrowDialog } from "./grow-dialog";
import { Icon } from "./icon";
import {
	codeError,
	createErrorMessage,
	normalizeCode,
	SIZE_FORMATS,
	type SizeType,
	sizesOf,
} from "./new-article";
import {
	checkPrice,
	NO_PRICE_HINT,
	OUTLET_HINT,
	PriceField,
} from "./price-field";
import { parsePrice } from "./settings";

export type Location = { id: string; name: string };
type Errors = Partial<
	Record<
		"code" | "name" | "format" | "location" | "list" | "outlet" | "form",
		string
	>
>;

const ADD = Symbol("add");

export function LocationCombobox({
	id,
	value,
	selected,
	error,
	current,
	onChange,
	onSelect,
}: {
	id: string;
	// Name of the location already in use, marked in the list.
	current?: string;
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
										<>
											<span>{o.name}</span>
											{o.name === current && <em>ubicación actual</em>}
										</>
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
	const [list, setList] = useState("");
	const [outlet, setOutlet] = useState("");
	const listRef = useRef<HTMLInputElement>(null);
	const outletRef = useRef<HTMLInputElement>(null);
	const [errors, setErrors] = useState<Errors>({});
	const [busy, setBusy] = useState(false);
	const set = (e: Errors) => setErrors((old) => ({ ...old, ...e }));

	useEffect(() => {
		onDirty(!!(code || name || format || loc || list || outlet));
	}, [code, name, format, loc, list, outlet, onDirty]);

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
		const prices = [parsePrice(list), parsePrice(outlet)];
		found.list = "error" in prices[0] ? prices[0].error : undefined;
		found.outlet = "error" in prices[1] ? prices[1].error : undefined;
		setErrors(found);
		const first = [
			[found.code, codeRef.current],
			[found.name, nameRef.current],
			[found.format, formatRef.current?.querySelector("input")],
			[found.location, locRef.current?.querySelector("input")],
			[found.list, listRef.current],
			[found.outlet, outletRef.current],
		].find(([m]) => m);
		if (first) return (first[1] as HTMLElement | null)?.focus();
		const [l, o] = prices;
		if (!format || !location || "error" in l || "error" in o) return;
		setBusy(true);
		busyRef.current = true;
		const r = await post<{ code: string; error?: string }>(
			"/api/stock/articles",
			{
				code,
				name: name.trim(),
				sizeType: format,
				locationId: location.id,
				listPrice: l.price,
				outletPrice: o.price,
			},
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
				<div className="k-sec k-rv" style={rise(5)}>
					<fieldset className="k-fld">
						<legend className="k-sec__t">
							Precios · el mismo para todas las variantes
						</legend>
						<div className="k-g2">
							<PriceField
								id={`${id}-list`}
								index={5}
								label="Precio de lista"
								hint={NO_PRICE_HINT}
								placeholder="Ej: 89.900"
								inputRef={listRef}
								value={list}
								error={errors.list}
								onChange={(v) => {
									setList(v);
									set({ list: undefined });
								}}
								onBlur={() => {
									const c = checkPrice(list);
									setList(c.text);
									set({ list: c.error });
								}}
							/>
							<PriceField
								id={`${id}-outlet`}
								index={5}
								label="Precio de outlet"
								hint={OUTLET_HINT}
								placeholder="Ej: 62.900"
								inputRef={outletRef}
								value={outlet}
								error={errors.outlet}
								onChange={(v) => {
									setOutlet(v);
									set({ outlet: undefined });
								}}
								onBlur={() => {
									const c = checkPrice(outlet);
									setOutlet(c.text);
									set({ outlet: c.error });
								}}
							/>
						</div>
					</fieldset>
				</div>
			</div>
			<div className="k-dlg__end k-rv" style={rise(6)}>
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
	const dirty = useRef(false);
	const busy = useRef(false);
	return (
		<GrowDialog
			open={open}
			opener={opener}
			fallback="[data-new-article]"
			busy={busy}
			dirty={dirty}
			onClose={onClose}
		>
			{(close) => (
				<Form
					busyRef={busy}
					onClose={close}
					onDone={onCreated}
					onDirty={(d) => {
						dirty.current = d;
					}}
				/>
			)}
		</GrowDialog>
	);
}
