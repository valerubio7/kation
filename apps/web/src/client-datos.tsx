// The ficha's datos edited in place (S55), like the amounts in Ajustes: the value
// stays where it is, becomes a field with an underline, the pencil turns into a
// ✓, a small × cancels, Enter saves and Esc cancels. Two places: the header
// (name, phone, TikTok) and the soft rosa Datos card.
import { useEffect, useId, useRef, useState } from "react";
import {
	type ClientDetail,
	type DatosForm,
	datosBody,
	datosFormOf,
	fieldError,
	identityBody,
	identityFormOf,
	LABELS,
	liveDni,
	type Options,
	type Problem,
} from "./clients";
import { offline, send } from "./form";
import { Icon, pencil } from "./icon";
import { SAVE_ERROR, type Transport } from "./settings";

type Failure = { error?: string; field?: string };
type Saved = (client: ClientDetail, message: string) => void;
type Errors = Partial<Record<string, string>>;

const check = <path d="M20 6 9 17l-5-5" />;

const DATOS_FIELDS = [
	"cuit",
	"ivaCondition",
	"province",
	"locality",
	"postalCode",
	"delivery",
	"transportId",
	"shippingDestination",
];
const IDENTITY_FIELDS = ["name", "phone", "tiktokUser"];

// The pencil that turns into ✓, with the small × beside it.
function Controls({
	editing,
	label,
	small,
	penRef,
	onPen,
	onCancel,
	disabled,
}: {
	editing: boolean;
	label: string;
	small?: boolean;
	penRef: React.RefObject<HTMLButtonElement | null>;
	onPen: () => void;
	onCancel: () => void;
	disabled?: boolean;
}) {
	return (
		<span className="k-fi-ctl" data-small={small || undefined}>
			<button
				type="button"
				className="k-fi-cx"
				aria-label={`Cancelar el cambio de ${label}`}
				tabIndex={editing ? 0 : -1}
				onClick={onCancel}
			>
				×
			</button>
			<button
				ref={penRef}
				type="button"
				className="k-fi-pen"
				data-editing={editing}
				aria-label={editing ? `Guardar ${label}` : `Editar ${label}`}
				disabled={disabled}
				onClick={onPen}
			>
				<Icon>{pencil}</Icon>
				<Icon>{check}</Icon>
			</button>
		</span>
	);
}

function SavedMark({ on }: { on: boolean }) {
	return (
		<span className="k-fi-saved" data-on={on} aria-hidden="true">
			<Icon>{check}</Icon>
			Guardado
		</span>
	);
}

// Shared by both forms: state, Enter/Esc, saving and the error under its field.
function useInPlace<F extends Record<string, string>>({
	client,
	fresh,
	fields,
	focusFirst,
	request,
	onSaved,
}: {
	client: ClientDetail;
	fresh: () => F;
	fields: readonly string[];
	focusFirst: string;
	request: (form: F) => { body: unknown } | { problem: Problem };
	onSaved: Saved;
}) {
	const id = useId();
	const [editing, setEditing] = useState(false);
	const [form, setForm] = useState<F>(fresh);
	const [errors, setErrors] = useState<Errors>({});
	const [saved, setSaved] = useState(false);
	const [pending, setPending] = useState(false);
	const pen = useRef<HTMLButtonElement>(null);
	const freshRef = useRef(fresh);
	freshRef.current = fresh;

	// Not editing: always show what is saved.
	// biome-ignore lint/correctness/useExhaustiveDependencies: client is the saved state
	useEffect(() => {
		if (!editing) {
			setForm(freshRef.current());
			setErrors({});
		}
	}, [editing, client]);
	useEffect(() => {
		if (!saved) return;
		const t = setTimeout(() => setSaved(false), 2400);
		return () => clearTimeout(t);
	}, [saved]);

	const focus = (field: string) =>
		document.getElementById(`${id}-${field}`)?.focus();
	const start = () => {
		setEditing(true);
		// After the fields render as inputs.
		setTimeout(() => {
			const el = document.getElementById(`${id}-${focusFirst}`);
			el?.focus();
			if (el instanceof HTMLInputElement) el.select();
		}, 0);
	};
	const cancel = () => {
		setEditing(false);
		pen.current?.focus();
	};
	const fail = (p: Problem) => {
		setErrors({ [p.field]: p.message });
		focus(p.field);
	};
	async function save() {
		if (pending) return;
		const r = request(form);
		if ("problem" in r) return fail(r.problem);
		setPending(true);
		const res = await send<ClientDetail & Failure>(
			"PATCH",
			`/api/clients/${client.id}`,
			r.body,
		).catch(offline);
		setPending(false);
		if (!res.ok)
			return fail(fieldError(res.status, res.data, SAVE_ERROR, fields));
		setEditing(false);
		setSaved(true);
		onSaved(res.data, "Datos guardados.");
		pen.current?.focus();
	}
	// Enter saves from a field (not from a button), Esc cancels from anywhere.
	const onKeyDown = (e: React.KeyboardEvent) => {
		if (!editing) return;
		const t = e.target as HTMLElement;
		if (e.code === "Escape") {
			e.preventDefault();
			cancel();
		} else if (
			(e.code === "Enter" || e.code === "NumpadEnter") &&
			(t instanceof HTMLInputElement || t instanceof HTMLSelectElement)
		) {
			e.preventDefault();
			void save();
		}
	};
	const set = (patch: Partial<F>) => {
		setForm({ ...form, ...patch });
		setErrors({});
	};
	return {
		id,
		editing,
		form,
		errors,
		saved,
		pen,
		set,
		cancel,
		onKeyDown,
		onPen: () => (editing ? void save() : start()),
	};
}

function Err({
	id,
	field,
	errors,
}: {
	id: string;
	field: string;
	errors: Errors;
}) {
	return errors[field] ? (
		<small className="k-fi-err" id={`${id}-${field}-e`} role="alert">
			{errors[field]}
		</small>
	) : null;
}

// Name, phone and TikTok: edited where they are shown, in the header.
export function Identity({
	client: c,
	onSaved,
}: {
	client: ClientDetail;
	onSaved: Saved;
}) {
	const e = useInPlace({
		client: c,
		fresh: () => identityFormOf(c),
		fields: IDENTITY_FIELDS,
		focusFirst: "name",
		request: (f) => {
			const r = identityBody(f);
			return "body" in r ? { body: r.body } : r;
		},
		onSaved,
	});
	const input = (
		field: "name" | "phone" | "tiktokUser",
		label: string,
		className: string,
	) => (
		<input
			id={`${e.id}-${field}`}
			className={`k-fi-in ${className}`}
			aria-label={label}
			aria-invalid={!!e.errors[field]}
			aria-describedby={e.errors[field] ? `${e.id}-${field}-e` : undefined}
			autoComplete="off"
			spellCheck={false}
			value={e.form[field]}
			onChange={(ev) => e.set({ [field]: ev.target.value })}
		/>
	);
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: Enter and Esc of the fields inside
		<div className="k-fi-id" data-editing={e.editing} onKeyDown={e.onKeyDown}>
			<div className="k-fi-nrow">
				{e.editing ? (
					input("name", "Nombre", "k-fi-in--name")
				) : (
					<h1 className="k-fi-name">{c.name}</h1>
				)}
				<Controls
					editing={e.editing}
					label="nombre, teléfono y usuario de TikTok"
					small
					penRef={e.pen}
					onPen={e.onPen}
					onCancel={e.cancel}
				/>
				<SavedMark on={e.saved} />
			</div>
			<Err id={e.id} field="name" errors={e.errors} />
			<div className="k-fi-meta">
				{e.editing ? (
					<>
						<span>{input("phone", "Teléfono", "k-fi-in--phone")}</span>
						<span className="k-fi-at">
							@{input("tiktokUser", "Usuario de TikTok", "k-fi-in--tk")}
						</span>
					</>
				) : (
					<>
						<span>{identityFormOf(c).phone}</span>
						<span>@{c.tiktokUser}</span>
					</>
				)}
			</div>
			<Err id={e.id} field="phone" errors={e.errors} />
			<Err id={e.id} field="tiktokUser" errors={e.errors} />
			<Err id={e.id} field="form" errors={e.errors} />
		</div>
	);
}

type Row = { key: string; value: string | null; note?: string };

// The soft rosa Datos card: one pencil puts the whole card in edit mode.
export function DatosCard({
	client: c,
	rows,
	options,
	transports,
	onSaved,
}: {
	client: ClientDetail;
	// What the card shows at rest (dataRows).
	rows: Row[];
	options: Options;
	transports: Transport[];
	onSaved: Saved;
}) {
	const e = useInPlace({
		client: c,
		fresh: () => datosFormOf(c),
		fields: DATOS_FIELDS,
		focusFirst: "cuit",
		request: (f) => ({ body: datosBody(f) }),
		onSaved,
	});
	const f = e.form;
	const dni = liveDni(f.cuit);

	const text = (key: keyof DatosForm, placeholder?: string) => (
		<input
			id={`${e.id}-${key}`}
			className="k-fi-in"
			aria-label={LABELS[key]}
			aria-invalid={!!e.errors[key]}
			aria-describedby={e.errors[key] ? `${e.id}-${key}-e` : undefined}
			autoComplete="off"
			spellCheck={false}
			placeholder={placeholder}
			value={f[key]}
			onChange={(ev) => e.set({ [key]: ev.target.value })}
		/>
	);
	const select = (
		key: keyof DatosForm,
		list: { value: string; label: string }[],
	) => (
		<select
			id={`${e.id}-${key}`}
			className="k-fi-in k-fi-in--sel"
			aria-label={LABELS[key]}
			aria-invalid={!!e.errors[key]}
			aria-describedby={e.errors[key] ? `${e.id}-${key}-e` : undefined}
			value={f[key]}
			onChange={(ev) => e.set({ [key]: ev.target.value })}
		>
			<option value="">Elegí</option>
			{list.map((o) => (
				<option key={o.value} value={o.value}>
					{o.label}
				</option>
			))}
		</select>
	);
	const delivery = (
		<div
			id={`${e.id}-delivery`}
			className="k-fi-seg"
			role="radiogroup"
			aria-label={LABELS.delivery}
		>
			{[
				["pickup", "Retira en local"],
				["shipping", "Envío"],
			].map(([value, label]) => (
				// biome-ignore lint/a11y/useSemanticElements: see above
				<button
					key={value}
					type="button"
					role="radio"
					aria-checked={f.delivery === value}
					onClick={() => e.set({ delivery: value })}
				>
					{label}
				</button>
			))}
		</div>
	);

	const control = (key: keyof DatosForm) => {
		switch (key) {
			case "cuit":
				return text("cuit", "20-12345678-6");
			case "ivaCondition":
				return select("ivaCondition", options.ivaConditions);
			case "province":
				return select(
					"province",
					options.provinces.map((p) => ({ value: p, label: p })),
				);
			case "locality":
				return text("locality");
			case "postalCode":
				return text("postalCode", "0000");
			case "delivery":
				return delivery;
			case "transportId":
				return select(
					"transportId",
					transports.map((t) => ({ value: t.id, label: t.name })),
				);
			default:
				return text("shippingDestination");
		}
	};

	const row = (key: keyof DatosForm) => {
		const r = rows.find((x) => x.key === key);
		const missing = !r || r.value === null;
		return (
			<div
				key={key}
				className="k-fi-dr"
				data-missing={(!e.editing && missing) || undefined}
			>
				<dt>
					<label htmlFor={`${e.id}-${key}`}>{LABELS[key]}</label>
				</dt>
				<dd>
					{e.editing ? (
						control(key)
					) : (
						<>
							{r?.value ?? <span className="k-fi-miss">Falta</span>}
							{r?.note && <small>{r.note}</small>}
						</>
					)}
					{e.editing && key === "cuit" && (
						<small>{dni ? `DNI ${dni}` : "El DNI se calcula solo"}</small>
					)}
					<Err id={e.id} field={key} errors={e.errors} />
				</dd>
			</div>
		);
	};
	// The draft decides while editing, what is saved otherwise.
	const shipping = (e.editing ? f.delivery : c.delivery) === "shipping";
	const delivering: (keyof DatosForm)[] = [
		"province",
		"locality",
		"postalCode",
		"delivery",
		...(shipping ? (["transportId", "shippingDestination"] as const) : []),
	];

	return (
		<aside
			className="k-fi-datos"
			aria-labelledby="k-fi-dat"
			data-editing={e.editing}
			onKeyDown={e.onKeyDown}
		>
			<div className="k-fi-dh">
				<h2 id="k-fi-dat" className="k-fi-eyebrow k-fi-eyebrow--ink">
					Datos
				</h2>
				<SavedMark on={e.saved} />
				<Controls
					editing={e.editing}
					label="datos"
					penRef={e.pen}
					onPen={e.onPen}
					onCancel={e.cancel}
				/>
			</div>
			<div className="k-fi-grp-t">Fiscales</div>
			<dl>
				{row("cuit")}
				{row("ivaCondition")}
			</dl>
			<div className="k-fi-grp-t">Entrega</div>
			<dl>{delivering.map(row)}</dl>
			{e.errors.form && (
				<small className="k-fi-err" role="alert">
					{e.errors.form}
				</small>
			)}
		</aside>
	);
}
