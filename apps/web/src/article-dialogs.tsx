import { useEffect, useId, useRef, useState } from "react";
import {
	type ArticleDetail,
	type Classified,
	type ClassifyMode,
	type Color,
	classifyErrorMessage,
	defaultClassifyMode,
	ENTRY_ERROR,
	existingError,
	pickedVariant,
	quantityError,
	type Size,
	stepQuantity,
} from "./article";
import { ColorField } from "./color-field";
import { textColorFor } from "./color-wheel";
import { FieldError, post, rise } from "./form";
import { GrowDialog } from "./grow-dialog";
import { Icon } from "./icon";

type Titled = Pick<ArticleDetail, "code" | "name">;

export function Head({
	article,
	title,
	busy,
	onClose,
}: {
	article: Titled;
	title: string;
	busy: boolean;
	onClose: () => void;
}) {
	return (
		<div className="k-dlg__head k-rv" style={rise(0)}>
			<div>
				<h2 className="k-dlg__title" id="k-dlg-title">
					{title}
				</h2>
				<p className="k-dlg__sub">
					{article.code} · {article.name}
				</p>
			</div>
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
	);
}

export function QuantityField({
	id,
	value,
	min,
	max,
	error,
	hint,
	index,
	label = "Cantidad",
	onChange,
}: {
	id: string;
	label?: string;
	value: string;
	min: number;
	max: number;
	error?: string;
	hint: React.ReactNode;
	index: number;
	onChange: (v: string) => void;
}) {
	const step = (delta: number) =>
		onChange(String(stepQuantity(value, delta, min, max)));
	return (
		<div className="k-fld k-rv" style={rise(index)}>
			<label className="k-lbl" htmlFor={id}>
				{label}
			</label>
			<div className="k-st">
				<button type="button" aria-label="Menos una" onClick={() => step(-1)}>
					−
				</button>
				<input
					id={id}
					type="number"
					min={min}
					inputMode="numeric"
					aria-describedby={`${id}-e ${id}-h`}
					aria-invalid={!!error}
					value={value}
					onChange={(e) => onChange(e.target.value)}
				/>
				<button type="button" aria-label="Una más" onClick={() => step(1)}>
					+
				</button>
			</div>
			<FieldError id={`${id}-e`} message={error} />
			<p className="k-hint" id={`${id}-h`}>
				{hint}
			</p>
		</div>
	);
}

type Errors = Partial<
	Record<"qty" | "size" | "color" | "variant" | "form", string>
>;

const MODES: [ClassifyMode, string][] = [
	["existing", "Existente"],
	["normal", "Nueva"],
	["outlet", "Outlet"],
];

function ClassifyForm({
	article,
	sizes,
	colors,
	busyRef,
	onClose,
	onDirty,
	onDone,
}: {
	article: ArticleDetail;
	sizes: Size[];
	colors: Color[];
	busyRef: { current: boolean };
	onClose: () => void;
	onDirty: (dirty: boolean) => void;
	onDone: (r: Classified) => void;
}) {
	const id = useId();
	const un = article.unsortedQuantity;
	const defaultMode = defaultClassifyMode(article.variants.length);
	const [mode, setMode] = useState<ClassifyMode>(() =>
		defaultClassifyMode(article.variants.length),
	);
	const [variantId, setVariantId] = useState("");
	const [qty, setQty] = useState("1");
	const [size, setSize] = useState("");
	const [colorId, setColorId] = useState("");
	// The wheel always has a centered color: the first one until the user moves it.
	const selected = colorId || colors[0]?.id || "";
	const [desc, setDesc] = useState("");
	const [errors, setErrors] = useState<Errors>({});
	const [busy, setBusy] = useState(false);
	const variantRef = useRef<HTMLFieldSetElement>(null);
	const sizeRef = useRef<HTMLFieldSetElement>(null);
	const colorRef = useRef<HTMLFieldSetElement>(null);
	const qtyId = `${id}-qty`;
	const clear = (k: keyof Errors) =>
		setErrors((e) => ({ ...e, [k]: undefined }));

	useEffect(() => {
		onDirty(
			!!(
				variantId ||
				size ||
				colorId ||
				desc ||
				qty !== "1" ||
				mode !== defaultMode
			),
		);
	}, [variantId, size, colorId, desc, qty, mode, defaultMode, onDirty]);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		const normal = mode === "normal";
		const existing = mode === "existing";
		const found: Errors = {
			variant: existing ? existingError(variantId) : undefined,
			qty: quantityError(qty, 1, un),
			size: normal && !size ? "Elegí un talle." : undefined,
			color: normal && !selected ? "Elegí un color." : undefined,
		};
		setErrors(found);
		const first = [
			[found.variant, variantRef.current?.querySelector("input")],
			[found.qty, document.getElementById(qtyId)],
			[found.size, sizeRef.current?.querySelector("input")],
			[found.color, colorRef.current?.querySelector("[role=listbox]")],
		].find(([m]) => m);
		if (first) return (first[1] as HTMLElement | null)?.focus();
		const quantity = Number(qty);
		const color = colors.find((c) => c.id === selected);
		const picked = pickedVariant(mode, article.variants, variantId);
		const body = picked
			? {
					size: picked.size,
					colorId: picked.colorId,
					description: picked.description,
					quantity,
				}
			: normal
				? { size, colorId: selected, description: desc.trim(), quantity }
				: { outlet: true, quantity };
		setBusy(true);
		busyRef.current = true;
		const r = await post<{ error?: string }>(
			`/api/stock/articles/${article.id}/classify`,
			body,
		).catch(() => ({ ok: false, status: 0, data: { error: "" } }));
		busyRef.current = false;
		setBusy(false);
		if (r.ok)
			return onDone(
				picked
					? {
							quantity,
							size: picked.size,
							color: picked.color,
							description: picked.description,
						}
					: normal && color
						? { quantity, size, color: color.name, description: desc.trim() }
						: { outlet: true, quantity },
			);
		const message = classifyErrorMessage(r.status, r.data.error ?? "");
		setErrors(r.status === 409 ? { qty: message } : { form: message });
	}

	const hasVariants = article.variants.length > 0;
	const sizeOrder = sizes.map((s) => s.name);
	const variantCards = [...article.variants].sort(
		(a, b) =>
			sizeOrder.indexOf(a.size) - sizeOrder.indexOf(b.size) ||
			a.color.localeCompare(b.color) ||
			a.description.localeCompare(b.description),
	);
	const chosen = sizes.find((s) => s.name === size);
	return (
		<form noValidate onSubmit={submit}>
			<Head
				article={article}
				title="Clasificar"
				busy={busy}
				onClose={onClose}
			/>
			<div className="k-dlg__body">
				<fieldset className="k-fld k-rv" style={rise(1)}>
					<legend className="k-sr">Tipo de clasificación</legend>
					<div className="k-sg">
						{MODES.map(([m, label]) => (
							<label className="k-sgo" key={m}>
								<input
									type="radio"
									name={`${id}-mode`}
									checked={mode === m}
									disabled={m === "existing" && !hasVariants}
									aria-describedby={
										m === "existing" && !hasVariants ? `${id}-why` : undefined
									}
									onChange={() => setMode(m)}
								/>
								<span>{label}</span>
							</label>
						))}
					</div>
					{!hasVariants && (
						<p className="k-why" id={`${id}-why`}>
							<Icon>
								<rect x="5" y="11" width="14" height="10" rx="2" />
								<path d="M8 11V7a4 4 0 0 1 8 0v4" />
							</Icon>
							<span>
								Existente no está disponible: este artículo todavía no tiene
								variantes. Creá la primera en Nueva.
							</span>
						</p>
					)}
				</fieldset>
				{mode === "existing" && (
					<fieldset
						ref={variantRef}
						className="k-fld k-rv"
						style={rise(2)}
						aria-describedby={`${id}-variant-e`}
					>
						<legend className="k-lbl">
							Variante{" "}
							<span className="k-opt">(las que ya tiene el artículo)</span>
						</legend>
						<div className="k-vg">
							{variantCards.map((v) => {
								const swatch = colors.find((c) => c.id === v.colorId)?.swatch;
								return (
									<label className="k-vc" key={v.id}>
										<input
											type="radio"
											name={`${id}-variant`}
											checked={variantId === v.id}
											aria-invalid={!!errors.variant}
											onChange={() => {
												setVariantId(v.id);
												clear("variant");
											}}
										/>
										<span
											className="k-vc__sw"
											style={
												{
													"--c": swatch,
													color: swatch
														? `var(--${textColorFor(swatch)})`
														: undefined,
												} as React.CSSProperties
											}
										>
											{v.size}
										</span>
										<span className="k-vc__n">{v.color}</span>
										<span className="k-vc__d">{v.description}</span>
										<span className="k-vc__q">
											<b>{v.quantity}</b> a la venta
										</span>
									</label>
								);
							})}
						</div>
						<FieldError id={`${id}-variant-e`} message={errors.variant} />
					</fieldset>
				)}
				<div className="k-g2 k-g2--end">
					<QuantityField
						id={qtyId}
						index={2}
						value={qty}
						min={1}
						max={un}
						error={errors.qty}
						hint={
							<>
								Hay <b>{un}</b> sin clasificar.
							</>
						}
						onChange={(v) => {
							setQty(v);
							clear("qty");
						}}
					/>
					{mode === "existing" ? null : mode === "normal" ? (
						<div className="k-fld k-rv" style={rise(2)}>
							<label className="k-lbl" htmlFor={`${id}-desc`}>
								Descripción <span className="k-opt">(opcional)</span>
							</label>
							<input
								id={`${id}-desc`}
								className="k-in"
								type="text"
								autoComplete="off"
								placeholder="Ej: con flores blancas"
								value={desc}
								onChange={(e) => setDesc(e.target.value)}
							/>
							<p className="k-hint">
								Para estampados o detalles que distinguen la prenda.
							</p>
						</div>
					) : (
						<p className="k-note k-rv" style={rise(2)}>
							<Icon>
								<path d="M20.6 13.4l-7.2 7.2a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z" />
								<path d="M7.5 7.5h.01" />
							</Icon>
							<span>
								<b>El outlet va sin talle, color ni descripción.</b> Solo se
								carga la cantidad.
							</span>
						</p>
					)}
				</div>
				{mode === "normal" && (
					<>
						<fieldset
							ref={sizeRef}
							className="k-fld k-rv"
							style={rise(3)}
							aria-describedby={`${id}-size-e`}
						>
							<legend className="k-lbl">Talle</legend>
							<div className="k-sg">
								{sizes
									.filter((s) => s.type === article.sizeType)
									.map((s) => (
										<label className="k-sgo" key={s.name}>
											<input
												type="radio"
												name={`${id}-size`}
												value={s.name}
												aria-describedby={`${id}-tip-${s.name}`}
												aria-invalid={!!errors.size}
												checked={size === s.name}
												onChange={() => {
													setSize(s.name);
													clear("size");
												}}
											/>
											<span>{s.name}</span>
											<span
												className="k-tip"
												role="tooltip"
												id={`${id}-tip-${s.name}`}
											>
												{s.equivalents.length
													? `Equivale a ${s.equivalents.join(" · ")}`
													: ""}
											</span>
										</label>
									))}
							</div>
							<FieldError id={`${id}-size-e`} message={errors.size} />
							{chosen && !chosen.equivalents.length && (
								<p className="k-hint">{chosen.name} no tiene equivalentes.</p>
							)}
						</fieldset>
						<fieldset
							ref={colorRef}
							className="k-fld k-rv"
							style={rise(4)}
							aria-describedby={`${id}-color-e`}
						>
							<legend className="k-lbl" id={`${id}-color-l`}>
								Color
							</legend>
							<ColorField
								colors={colors}
								value={selected}
								labelledBy={`${id}-color-l`}
								invalid={!!errors.color}
								onChange={(v) => {
									setColorId(v);
									clear("color");
								}}
							/>
							<FieldError id={`${id}-color-e`} message={errors.color} />
						</fieldset>
					</>
				)}
			</div>
			<div className="k-dlg__end k-rv" style={rise(6)}>
				<FieldError id={`${id}-form-e`} message={errors.form} />
				<div className="k-dlg__foot">
					<button type="submit" className="k-btn k-btn--sm" disabled={busy}>
						{busy ? "Clasificando…" : "Clasificar"}
					</button>
				</div>
			</div>
		</form>
	);
}

export function ClassifyDialog({
	open,
	opener,
	article,
	sizes,
	colors,
	onClose,
	onDone,
}: {
	open: boolean;
	opener: HTMLElement | null;
	article: ArticleDetail;
	sizes: Size[];
	colors: Color[];
	onClose: () => void;
	onDone: (r: Classified) => void;
}) {
	const dirty = useRef(false);
	const busy = useRef(false);
	return (
		<GrowDialog
			open={open}
			opener={opener}
			fallback="[data-classify]"
			busy={busy}
			dirty={dirty}
			onClose={onClose}
		>
			{(close) => (
				<ClassifyForm
					article={article}
					sizes={sizes}
					colors={colors}
					busyRef={busy}
					onClose={close}
					onDirty={(d) => {
						dirty.current = d;
					}}
					onDone={onDone}
				/>
			)}
		</GrowDialog>
	);
}

function EntryForm({
	article,
	busyRef,
	onClose,
	onDirty,
	onDone,
}: {
	article: ArticleDetail;
	busyRef: { current: boolean };
	onClose: () => void;
	onDirty: (dirty: boolean) => void;
	onDone: (quantity: number) => void;
}) {
	const id = useId();
	const [qty, setQty] = useState("1");
	const [error, setError] = useState<string>();
	const [formError, setFormError] = useState<string>();
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		onDirty(qty !== "1");
	}, [qty, onDirty]);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		const found = quantityError(qty, 1, Number.POSITIVE_INFINITY);
		setError(found);
		if (found) return document.getElementById(`${id}-qty`)?.focus();
		setBusy(true);
		busyRef.current = true;
		const r = await post(`/api/stock/articles/${article.id}/entries`, {
			quantity: Number(qty),
		}).catch(() => ({ ok: false }));
		busyRef.current = false;
		setBusy(false);
		if (r.ok) return onDone(Number(qty));
		setFormError(ENTRY_ERROR);
	}

	return (
		<form noValidate onSubmit={submit}>
			<Head
				article={article}
				title="Cargar ingreso"
				busy={busy}
				onClose={onClose}
			/>
			<div className="k-dlg__body">
				<QuantityField
					id={`${id}-qty`}
					index={1}
					value={qty}
					min={1}
					max={Number.POSITIVE_INFINITY}
					error={error}
					hint="Se suma a lo que está sin clasificar."
					onChange={(v) => {
						setQty(v);
						setError(undefined);
					}}
				/>
			</div>
			<div className="k-dlg__end k-rv" style={rise(2)}>
				<FieldError id={`${id}-form-e`} message={formError} />
				<div className="k-dlg__foot">
					<button type="submit" className="k-btn k-btn--sm" disabled={busy}>
						{busy ? "Cargando…" : "Cargar"}
					</button>
				</div>
			</div>
		</form>
	);
}

export function EntryDialog({
	open,
	opener,
	article,
	onClose,
	onDone,
}: {
	open: boolean;
	opener: HTMLElement | null;
	article: ArticleDetail;
	onClose: () => void;
	onDone: (quantity: number) => void;
}) {
	const dirty = useRef(false);
	const busy = useRef(false);
	return (
		<GrowDialog
			open={open}
			opener={opener}
			fallback="[data-entry]"
			from="var(--noche)"
			small
			busy={busy}
			dirty={dirty}
			onClose={onClose}
		>
			{(close) => (
				<EntryForm
					article={article}
					busyRef={busy}
					onClose={close}
					onDirty={(d) => {
						dirty.current = d;
					}}
					onDone={onDone}
				/>
			)}
		</GrowDialog>
	);
}
