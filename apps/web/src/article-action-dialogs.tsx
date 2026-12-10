// Article actions from design/lenguaje/07-acciones-articulo.html: the variant popover
// (correct / move to outlet), the outlet dialog and the location dialog.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ArticleDetail, Variant } from "./article";
import {
	actionErrorMessage,
	correctionError,
	fixDoneMessage,
	fixEffect,
	locationDoneMessage,
	locationError,
	moveDoneMessage,
	moveEffect,
	moveError,
	outletDoneMessage,
} from "./article-actions";
import { Head, QuantityField } from "./article-dialogs";
import { FieldError, rise, send } from "./form";
import { GrowDialog } from "./grow-dialog";
import { Icon } from "./icon";
import { type Location, LocationCombobox } from "./new-article-dialog";

type Result = { error?: string };
const failed = { ok: false, status: 0, data: {} as Result };

function Dif({ rows }: { rows: [string, string][] }) {
	return (
		<div className="k-dif" aria-live="polite">
			{rows.map(([label, text]) => (
				<div key={label}>
					<span>{label}</span>
					<b className="k-num">{text}</b>
				</div>
			))}
		</div>
	);
}

type Tab = "fix" | "mov";
const TABS: { tab: Tab; label: string }[] = [
	{ tab: "fix", label: "Corregir" },
	{ tab: "mov", label: "Pasar al outlet" },
];

function PopoverCard({
	article,
	variant: v,
	swatch,
	onClose,
	onDone,
}: {
	article: ArticleDetail;
	variant: Variant;
	swatch: string;
	onClose: () => void;
	onDone: (message: string) => void;
}) {
	const id = useId();
	const card = useRef<HTMLDivElement>(null);
	const busyRef = useRef(false);
	const [tab, setTab] = useState<Tab>("fix");
	const [fix, setFix] = useState(String(v.quantity));
	const [mov, setMov] = useState("1");
	const [errors, setErrors] = useState<Partial<Record<Tab | "form", string>>>(
		{},
	);
	const [busy, setBusy] = useState(false);
	const dirty = fix !== String(v.quantity) || mov !== "1";
	const pencilSelector = `[data-pencil="${v.id}"]`;

	// Anchored to the row, left of it (over the photo); right of it when there is no room.
	// Everything behind is inert; focus goes to the field and returns to the pencil.
	useLayoutEffect(() => {
		const c = card.current;
		const anchor = document.querySelector(pencilSelector)?.closest(".k-gv");
		const app = document.getElementById("root");
		if (!c || !anchor || !app) return;
		const r = anchor.getBoundingClientRect();
		const w = c.offsetWidth;
		const vw = document.documentElement.clientWidth;
		const vh = document.documentElement.clientHeight;
		let left = r.left - w - 14;
		if (left < 20) left = r.right + 14;
		c.style.left = `${Math.max(16, Math.min(left, vw - w - 16))}px`;
		c.style.top = `${Math.max(20, Math.min(r.top - 30, vh - c.offsetHeight - 20))}px`;
		app.inert = true;
		c.querySelector("input")?.focus({ preventScroll: true });
		return () => {
			app.inert = false;
			document
				.querySelector<HTMLElement>(pencilSelector)
				?.focus({ preventScroll: true });
		};
	}, [pencilSelector]);

	const close = () => {
		if (!busyRef.current) onClose();
	};
	const select = (t: Tab) => {
		setTab(t);
		setErrors({});
	};

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		const found =
			tab === "fix"
				? correctionError(fix, v.quantity)
				: moveError(mov, v.quantity);
		setErrors({ [tab]: found });
		if (found) return document.getElementById(`${id}-${tab}`)?.focus();
		const quantity = Number(tab === "fix" ? fix : mov);
		setBusy(true);
		busyRef.current = true;
		const r = await (tab === "fix"
			? send<Result>("PUT", `/api/stock/variants/${v.id}/quantity`, {
					quantity,
				})
			: send<Result>("POST", `/api/stock/variants/${v.id}/outlet`, {
					quantity,
				})
		).catch(() => failed);
		busyRef.current = false;
		setBusy(false);
		if (r.ok)
			return onDone(
				tab === "fix"
					? fixDoneMessage(v, quantity)
					: moveDoneMessage(v, quantity),
			);
		const message = actionErrorMessage(r.status, r.data.error ?? "");
		setErrors(r.status === 409 ? { [tab]: message } : { form: message });
	}

	const effect =
		tab === "fix"
			? fixEffect(fix, v.quantity, article.stock)
			: moveEffect(mov, v.quantity, article.outletQuantity);
	return createPortal(
		// biome-ignore lint/a11y/noStaticElementInteractions: handles Esc and the Tab trap for the popover it wraps
		<div
			className="k-pop"
			onKeyDown={(e) => {
				if (e.code === "Escape") {
					e.preventDefault();
					close();
				} else if (e.code === "Tab") {
					const f = [
						...e.currentTarget.querySelectorAll<HTMLElement>(
							"button:not([disabled]):not([tabindex='-1']),input:not([disabled])",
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
				className="k-pop__scrim"
				onClick={() => {
					if (!dirty) close();
				}}
			/>
			<div
				ref={card}
				className="k-pop__card"
				role="dialog"
				aria-modal="true"
				aria-label={`Variante ${v.size} · ${v.color}`}
			>
				<div className="k-pop__head">
					<div className="k-pop__col">
						<i style={{ background: swatch }} />
						<span>
							{v.color}
							{v.description && <small>“{v.description}”</small>}
						</span>
					</div>
					<button
						type="button"
						className="k-dlg__x"
						aria-label="Cerrar"
						disabled={busy}
						onClick={close}
					>
						<Icon>
							<path d="M18 6 6 18M6 6l12 12" />
						</Icon>
					</button>
				</div>
				<div className="k-pop__body">
					<div>
						<b>{v.size}</b>
						<small>
							{v.sizeEquivalents.length
								? `Equivale a ${v.sizeEquivalents.join(" · ")}`
								: "Sin equivalentes"}
						</small>
					</div>
					<div className="k-pop__q">
						<b className="k-num">{v.quantity}</b>
						<small>en esta variante</small>
					</div>
				</div>
				<div
					className="k-seg"
					role="tablist"
					aria-label="Acción sobre la variante"
				>
					{TABS.map((t, i) => (
						<button
							key={t.tab}
							type="button"
							role="tab"
							id={`${id}-t-${t.tab}`}
							aria-selected={tab === t.tab}
							aria-controls={`${id}-p`}
							tabIndex={tab === t.tab ? 0 : -1}
							onClick={() => select(t.tab)}
							onKeyDown={(e) => {
								const next =
									e.code === "ArrowRight" || e.code === "ArrowLeft"
										? 1 - i
										: e.code === "Home"
											? 0
											: e.code === "End"
												? 1
												: -1;
								if (next < 0) return;
								e.preventDefault();
								select(TABS[next].tab);
								document.getElementById(`${id}-t-${TABS[next].tab}`)?.focus();
							}}
						>
							{t.label}
						</button>
					))}
				</div>
				<div
					role="tabpanel"
					id={`${id}-p`}
					aria-labelledby={`${id}-t-${tab}`}
					className="k-pop__panel"
				>
					<form noValidate onSubmit={submit}>
						<QuantityField
							key={tab}
							id={`${id}-${tab}`}
							index={0}
							label={tab === "fix" ? "Cantidad contada" : "Cantidad a pasar"}
							value={tab === "fix" ? fix : mov}
							min={tab === "fix" ? 0 : 1}
							max={
								tab === "fix"
									? Number.POSITIVE_INFINITY
									: Math.max(1, v.quantity)
							}
							error={errors[tab]}
							hint={
								tab === "fix" ? (
									<>
										Ahora hay <b>{v.quantity}</b>. Poné lo que contaste.
									</>
								) : (
									<>
										Hay <b>{v.quantity}</b> en esta variante.
									</>
								)
							}
							onChange={(value) => {
								(tab === "fix" ? setFix : setMov)(value);
								setErrors({});
							}}
						/>
						<Dif
							rows={[
								["Esta variante", effect.variant],
								[tab === "fix" ? "A la venta" : "Outlet", effect.other],
							]}
						/>
						<FieldError id={`${id}-form-e`} message={errors.form} />
						<div className="k-dlg__foot">
							<button type="submit" className="k-btn k-btn--sm" disabled={busy}>
								{busy
									? "Guardando…"
									: tab === "fix"
										? "Guardar"
										: "Pasar al outlet"}
							</button>
						</div>
					</form>
				</div>
			</div>
		</div>,
		document.body,
	);
}

export function VariantPopover({
	variant,
	...props
}: {
	article: ArticleDetail;
	variant: Variant | undefined;
	swatch: string;
	onClose: () => void;
	onDone: (message: string) => void;
}) {
	// One mount per variant: a fresh form every time the popover opens.
	return variant ? (
		<PopoverCard key={variant.id} variant={variant} {...props} />
	) : null;
}

type FormProps = {
	article: ArticleDetail;
	busyRef: { current: boolean };
	onClose: () => void;
	onDirty: (dirty: boolean) => void;
	onDone: (message: string) => void;
};

function OutletForm({ article, busyRef, onClose, onDirty, onDone }: FormProps) {
	const id = useId();
	const current = article.outletQuantity;
	const [qty, setQty] = useState(String(current));
	const [error, setError] = useState<string>();
	const [formError, setFormError] = useState<string>();
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		onDirty(qty !== String(current));
	}, [qty, current, onDirty]);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		const found = correctionError(qty, current);
		setError(found);
		if (found) return document.getElementById(`${id}-qty`)?.focus();
		setBusy(true);
		busyRef.current = true;
		const r = await send<Result>(
			"PUT",
			`/api/stock/articles/${article.id}/outlet`,
			{ quantity: Number(qty) },
		).catch(() => failed);
		busyRef.current = false;
		setBusy(false);
		if (r.ok) return onDone(outletDoneMessage(Number(qty)));
		setFormError(actionErrorMessage(r.status, r.data.error ?? ""));
	}

	return (
		<form noValidate onSubmit={submit}>
			<Head
				article={article}
				title="Corregir el outlet"
				busy={busy}
				onClose={onClose}
			/>
			<div className="k-dlg__body">
				<QuantityField
					id={`${id}-qty`}
					index={1}
					label="Cantidad contada"
					value={qty}
					min={0}
					max={Number.POSITIVE_INFINITY}
					error={error}
					hint={
						<>
							Ahora hay <b>{current}</b> en el outlet. Poné lo que contaste.
						</>
					}
					onChange={(v) => {
						setQty(v);
						setError(undefined);
					}}
				/>
				<Dif rows={[["Outlet", fixEffect(qty, current, current).variant]]} />
			</div>
			<div className="k-dlg__end k-rv" style={rise(2)}>
				<FieldError id={`${id}-form-e`} message={formError} />
				<div className="k-dlg__foot">
					<button type="submit" className="k-btn k-btn--sm" disabled={busy}>
						{busy ? "Guardando…" : "Guardar"}
					</button>
				</div>
			</div>
		</form>
	);
}

type DialogProps = {
	open: boolean;
	opener: HTMLElement | null;
	article: ArticleDetail;
	onClose: () => void;
	onDone: (message: string) => void;
};

export function OutletDialog({
	open,
	opener,
	article,
	onClose,
	onDone,
}: DialogProps) {
	const dirty = useRef(false);
	const busy = useRef(false);
	return (
		<GrowDialog
			open={open}
			opener={opener}
			fallback="[data-outlet]"
			from="var(--rosa)"
			small
			busy={busy}
			dirty={dirty}
			onClose={onClose}
		>
			{(close) => (
				<OutletForm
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

function LocationForm({
	article,
	busyRef,
	onClose,
	onDirty,
	onDone,
}: FormProps) {
	const id = useId();
	const field = useRef<HTMLDivElement>(null);
	const [loc, setLoc] = useState("");
	const [location, setLocation] = useState<Location | null>(null);
	const [error, setError] = useState<string>();
	const [formError, setFormError] = useState<string>();
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		onDirty(!!loc);
	}, [loc, onDirty]);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		const found = locationError(location?.name, article.location);
		setError(found);
		if (found || !location)
			return field.current?.querySelector("input")?.focus();
		setBusy(true);
		busyRef.current = true;
		const r = await send<Result>(
			"PATCH",
			`/api/stock/articles/${article.id}/location`,
			{ locationId: location.id },
		).catch(() => failed);
		busyRef.current = false;
		setBusy(false);
		if (r.ok) return onDone(locationDoneMessage(location.name));
		setFormError(actionErrorMessage(r.status, r.data.error ?? ""));
	}

	return (
		<form noValidate onSubmit={submit}>
			<Head
				article={article}
				title="Cambiar ubicación"
				busy={busy}
				onClose={onClose}
			/>
			<div className="k-dlg__body">
				<div className="k-fld k-rv" style={rise(1)} ref={field}>
					<label className="k-lbl" htmlFor={`${id}-loc`}>
						Ubicación
					</label>
					<LocationCombobox
						id={`${id}-loc`}
						value={loc}
						selected={location}
						error={error}
						current={article.location}
						onChange={(v) => {
							setLoc(v);
							setLocation(null);
							setError(undefined);
						}}
						onSelect={(l) => {
							setLocation(l);
							setLoc(l.name);
							setError(undefined);
						}}
					/>
				</div>
			</div>
			<div className="k-dlg__end k-rv" style={rise(2)}>
				<FieldError id={`${id}-form-e`} message={formError} />
				<div className="k-dlg__foot">
					<button type="submit" className="k-btn k-btn--sm" disabled={busy}>
						{busy ? "Cambiando…" : "Cambiar"}
					</button>
				</div>
			</div>
		</form>
	);
}

export function LocationDialog({
	open,
	opener,
	article,
	onClose,
	onDone,
}: DialogProps) {
	const dirty = useRef(false);
	const busy = useRef(false);
	return (
		<GrowDialog
			open={open}
			opener={opener}
			fallback="[data-location]"
			from="var(--noche)"
			small
			busy={busy}
			dirty={dirty}
			onClose={onClose}
		>
			{(close) => (
				<LocationForm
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
