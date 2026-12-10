// Article actions from design/lenguaje/07-acciones-articulo.html: the variant popover
// (move to outlet) and the location dialog.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { ArticleDetail, Variant } from "./article";
import {
	actionErrorMessage,
	locationDoneMessage,
	locationError,
	moveDoneMessage,
	moveEffect,
	moveError,
	NO_CHANGE,
	pricesDoneMessage,
} from "./article-actions";
import { Head, QuantityField } from "./article-dialogs";
import { FieldError, rise, send } from "./form";
import { GrowDialog } from "./grow-dialog";
import { Icon } from "./icon";
import { type Location, LocationCombobox } from "./new-article-dialog";
import { checkPrice, PriceField } from "./price-field";
import { parsePrice, priceText } from "./settings";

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
	const [mov, setMov] = useState("1");
	const [errors, setErrors] = useState<{ mov?: string; form?: string }>({});
	const [busy, setBusy] = useState(false);
	const dirty = mov !== "1";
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

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		const found = moveError(mov, v.quantity);
		setErrors({ mov: found });
		if (found) return document.getElementById(`${id}-mov`)?.focus();
		const quantity = Number(mov);
		setBusy(true);
		busyRef.current = true;
		const r = await send<Result>("POST", `/api/stock/variants/${v.id}/outlet`, {
			quantity,
		}).catch(() => failed);
		busyRef.current = false;
		setBusy(false);
		if (r.ok) return onDone(moveDoneMessage(v, quantity));
		const message = actionErrorMessage(r.status, r.data.error ?? "");
		setErrors(r.status === 409 ? { mov: message } : { form: message });
	}

	const effect = moveEffect(mov, v.quantity, article.outletQuantity);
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
				<form noValidate onSubmit={submit} className="k-pop__panel">
					<QuantityField
						id={`${id}-mov`}
						index={0}
						label="Cantidad a pasar"
						value={mov}
						min={1}
						max={Math.max(1, v.quantity)}
						error={errors.mov}
						hint={
							<>
								Hay <b>{v.quantity}</b> en esta variante.
							</>
						}
						onChange={(value) => {
							setMov(value);
							setErrors({});
						}}
					/>
					<Dif
						rows={[
							["Esta variante", effect.variant],
							["Outlet", effect.other],
						]}
					/>
					<FieldError id={`${id}-form-e`} message={errors.form} />
					<div className="k-dlg__foot">
						<button type="submit" className="k-btn k-btn--sm" disabled={busy}>
							{busy ? "Guardando…" : "Pasar al outlet"}
						</button>
					</div>
				</form>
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

type DialogProps = {
	open: boolean;
	opener: HTMLElement | null;
	article: ArticleDetail;
	onClose: () => void;
	onDone: (message: string) => void;
};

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

function PricesForm({ article, busyRef, onClose, onDirty, onDone }: FormProps) {
	const id = useId();
	const listRef = useRef<HTMLInputElement>(null);
	const outletRef = useRef<HTMLInputElement>(null);
	const [list, setList] = useState(priceText(article.listPrice));
	const [outlet, setOutlet] = useState(priceText(article.outletPrice));
	const [errors, setErrors] = useState<Record<string, string | undefined>>({});
	const [busy, setBusy] = useState(false);

	useEffect(() => {
		onDirty(
			list !== priceText(article.listPrice) ||
				outlet !== priceText(article.outletPrice),
		);
	}, [list, outlet, article, onDirty]);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		const l = parsePrice(list);
		const o = parsePrice(outlet);
		const bad = "error" in l ? "list" : "error" in o ? "outlet" : undefined;
		setErrors({
			list: "error" in l ? l.error : undefined,
			outlet: "error" in o ? o.error : undefined,
		});
		if (bad) return (bad === "list" ? listRef : outletRef).current?.focus();
		if ("error" in l || "error" in o) return;
		if (l.price === article.listPrice && o.price === article.outletPrice)
			return setErrors({ form: NO_CHANGE });
		setBusy(true);
		busyRef.current = true;
		const r = await send<Result>(
			"PATCH",
			`/api/stock/articles/${article.id}/prices`,
			{ listPrice: l.price, outletPrice: o.price },
		).catch(() => failed);
		busyRef.current = false;
		setBusy(false);
		if (r.ok) return onDone(pricesDoneMessage(l.price, o.price));
		setErrors({ form: actionErrorMessage(r.status, r.data.error ?? "") });
	}

	return (
		<form noValidate className="k-prices" onSubmit={submit}>
			<Head
				article={article}
				title="Precios del artículo"
				busy={busy}
				onClose={onClose}
			/>
			<div className="k-dlg__body">
				<div className="k-g2">
					<PriceField
						id={`${id}-list`}
						index={1}
						label="Precio de lista"
						hint="Vacío = “Sin precio”."
						inputRef={listRef}
						value={list}
						error={errors.list}
						onChange={(v) => {
							setList(v);
							setErrors({});
						}}
						onBlur={() => {
							const c = checkPrice(list);
							setList(c.text);
							setErrors((old) => ({ ...old, list: c.error }));
						}}
					/>
					<PriceField
						id={`${id}-outlet`}
						index={1}
						label="Precio de outlet"
						hint="Vacío = “Sin precio”."
						inputRef={outletRef}
						value={outlet}
						error={errors.outlet}
						onChange={(v) => {
							setOutlet(v);
							setErrors({});
						}}
						onBlur={() => {
							const c = checkPrice(outlet);
							setOutlet(c.text);
							setErrors((old) => ({ ...old, outlet: c.error }));
						}}
					/>
				</div>
			</div>
			<div className="k-dlg__end k-rv" style={rise(2)}>
				<FieldError id={`${id}-form-e`} message={errors.form} />
				<div className="k-dlg__foot">
					<button type="submit" className="k-btn k-btn--sm" disabled={busy}>
						{busy ? "Guardando…" : "Guardar"}
					</button>
				</div>
			</div>
		</form>
	);
}

export function PricesDialog({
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
			fallback="[data-prices]"
			from="var(--noche)"
			busy={busy}
			dirty={dirty}
			onClose={onClose}
		>
			{(close) => (
				<PricesForm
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
