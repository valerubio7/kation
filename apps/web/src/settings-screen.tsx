import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useId, useRef, useState } from "react";
import { Rail } from "./articles";
import { FieldError, post, send } from "./form";
import { Icon, pencil } from "./icon";
import {
	ADD_ERROR,
	formatCbu,
	formatMoney,
	parseAmount,
	requestError,
	SAVE_ERROR,
	typedMoney,
} from "./settings";

// null: nobody has set that amount yet.
type Amounts = {
	minimumOrder: number | null;
	freeShippingFrom: number | null;
	deposit: number | null;
};
type Account = { id: string; alias: string; holder: string; active: boolean };
type Transport = { id: string; name: string };
type Field = keyof Amounts;
type Failure = { error?: string; field?: string };

const VALUES: { field: Field; title: string; hint: string }[] = [
	{
		field: "minimumOrder",
		title: "Compra mínima",
		hint: "Lo mínimo que tiene que sumar un pedido para quedar Listo.",
	},
	{
		field: "freeShippingFrom",
		title: "Envío gratis desde",
		hint: "Desde este total del pedido el envío no se cobra.",
	},
	{
		field: "deposit",
		title: "Monto de la seña",
		hint: "Es lo que se pide al dar de alta a una clienta nueva.",
	},
];

async function getJson<T>(url: string): Promise<T> {
	const res = await fetch(url);
	if (!res.ok) throw new Error(String(res.status));
	return res.json();
}

// A request that never reached the server reads as a failure without a message;
// `never` keeps the result typed as the real response.
const offline = (): never => ({ ok: false, status: 0, data: {} }) as never;

// What the field holds when editing starts: the amount, or an empty "$ ".
const fieldText = (value: number | null) =>
	value === null ? typedMoney("") : formatMoney(value);

const check = <path d="M20 6 9 17l-5-5" />;

function ValueCard({
	field,
	title,
	hint,
	value,
	editing,
	onStart,
	onStop,
	onSaved,
}: {
	field: Field;
	title: string;
	hint: string;
	value: number | null;
	editing: boolean;
	onStart: () => void;
	onStop: () => void;
	onSaved: (amounts: Amounts, message: string) => void;
}) {
	const id = useId();
	const input = useRef<HTMLInputElement>(null);
	const pen = useRef<HTMLButtonElement>(null);
	const [text, setText] = useState(fieldText(value));
	const [error, setError] = useState("");
	const [saved, setSaved] = useState(false);
	const [pending, setPending] = useState(false);

	useEffect(() => {
		if (editing) {
			input.current?.focus();
			input.current?.select();
		} else {
			setError("");
			setText(fieldText(value));
		}
	}, [editing, value]);
	useEffect(() => {
		if (!saved) return;
		const t = setTimeout(() => setSaved(false), 2400);
		return () => clearTimeout(t);
	}, [saved]);

	const cancel = () => {
		onStop();
		pen.current?.focus();
	};
	async function save() {
		if (pending) return;
		const parsed = parseAmount(text);
		if ("error" in parsed) {
			setError(parsed.error);
			return input.current?.focus();
		}
		setPending(true);
		const r = await send<Amounts & Failure>("PATCH", "/api/settings", {
			[field]: parsed.amount,
		}).catch(offline);
		setPending(false);
		if (!r.ok) {
			setError(requestError(r.status, r.data, SAVE_ERROR));
			return input.current?.focus();
		}
		onSaved(r.data, `${title}: ${formatMoney(parsed.amount)}. Guardado.`);
		setSaved(true);
		pen.current?.focus();
	}

	return (
		<div
			className="k-vcard"
			data-editing={editing}
			data-bad={!!error}
			data-unset={value === null && !editing}
		>
			<b className="k-vcard__t">{title}</b>
			<p className="k-vcard__d" id={`${id}-d`} data-error={!!error}>
				{error || hint}
			</p>
			<button
				type="button"
				className="k-vcard__cx"
				aria-label={`Cancelar el cambio de ${title.toLowerCase()}`}
				tabIndex={editing ? 0 : -1}
				onClick={cancel}
			>
				×
			</button>
			<span className="k-vcard__saved" data-on={saved} aria-hidden="true">
				<Icon>{check}</Icon>
				Guardado
			</span>
			<div className="k-vcard__row">
				<input
					ref={input}
					className="k-vcard__big"
					aria-label={title}
					aria-describedby={`${id}-d`}
					aria-invalid={!!error}
					inputMode="numeric"
					autoComplete="off"
					readOnly={!editing}
					tabIndex={editing ? 0 : -1}
					value={value === null && !editing ? "Sin definir" : text}
					onChange={(e) => {
						setText(typedMoney(e.target.value));
						setError("");
					}}
					onKeyDown={(e) => {
						if (e.code === "Enter" || e.code === "NumpadEnter") {
							e.preventDefault();
							void save();
						} else if (e.code === "Escape") cancel();
					}}
				/>
				<button
					ref={pen}
					type="button"
					className="k-vcard__pen"
					aria-label={
						editing
							? `Guardar ${title.toLowerCase()}`
							: `Cambiar ${title.toLowerCase()}: ahora ${value === null ? "sin definir" : formatMoney(value)}`
					}
					onClick={() => (editing ? void save() : onStart())}
				>
					<Icon>{pencil}</Icon>
					<Icon>{check}</Icon>
				</button>
			</div>
		</div>
	);
}

// An "Agregar ..." button that grows into its form in place.
function Slot({
	open,
	label,
	onOpen,
	onClose,
	children,
}: {
	open: boolean;
	label: string;
	onOpen: () => void;
	onClose: () => void;
	children: (close: () => void) => React.ReactNode;
}) {
	const form = useRef<HTMLDivElement>(null);
	const opener = useRef<HTMLButtonElement>(null);
	const refocus = useRef(false);
	// A new generation gives the form empty fields every time it opens.
	const [generation, setGeneration] = useState(0);
	useEffect(() => {
		if (open) form.current?.querySelector("input")?.focus();
		else if (refocus.current) opener.current?.focus();
		refocus.current = false;
	}, [open]);
	// The button is inert while the form is open: focus goes back after closing.
	const close = () => {
		refocus.current = true;
		onClose();
	};
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: Escape closes the form inside
		<div
			className="k-slot"
			data-open={open || undefined}
			onKeyDown={(e) => e.code === "Escape" && open && close()}
		>
			<div className="k-coll k-coll--open" inert={open}>
				<div className="k-coll__in">
					<button
						ref={opener}
						type="button"
						className="k-open"
						onClick={() => {
							setGeneration((g) => g + 1);
							onOpen();
						}}
					>
						<Icon>
							<path d="M12 5v14M5 12h14" />
						</Icon>
						{label}
					</button>
				</div>
			</div>
			<div className="k-coll k-coll--form" inert={!open} ref={form}>
				<div className="k-coll__in">
					<div key={generation}>{children(close)}</div>
				</div>
			</div>
		</div>
	);
}

type FormProps<T> = { close: () => void; onAdded: (added: T) => void };
type AccountField = "alias" | "holder";

function AccountForm({ close, onAdded }: FormProps<Account>) {
	const id = useId();
	const [values, setValues] = useState({ alias: "", holder: "" });
	const [errors, setErrors] = useState<
		Partial<Record<AccountField | "form", string>>
	>({});
	const [pending, setPending] = useState(false);
	const field = (name: AccountField) => ({
		name,
		id: `${id}-${name}`,
		className: "k-in",
		autoComplete: "off",
		value: values[name],
		"aria-invalid": !!errors[name],
		"aria-describedby": `${id}-${name}-e ${id}-${name}-h`,
		onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
			setValues({ ...values, [name]: e.target.value });
			setErrors({});
		},
	});

	async function submit(e: React.FormEvent<HTMLFormElement>) {
		e.preventDefault();
		if (pending) return;
		const form = e.currentTarget;
		setPending(true);
		const r = await post<Account & Failure>(
			"/api/settings/bank-accounts",
			values,
		).catch(offline);
		setPending(false);
		if (r.ok) {
			onAdded(r.data);
			return close();
		}
		const message = requestError(r.status, r.data, ADD_ERROR);
		const name = r.data.field === "holder" ? "holder" : "alias";
		setErrors(r.data.field ? { [name]: message } : { form: message });
		form.querySelector<HTMLInputElement>(`[name=${name}]`)?.focus();
	}

	return (
		<form
			className="k-nf"
			noValidate
			aria-label="Agregar cuenta bancaria"
			onSubmit={submit}
		>
			<div className="k-g2">
				<div className="k-fld">
					<label className="k-lbl" htmlFor={`${id}-alias`}>
						Alias o CBU
					</label>
					<input
						{...field("alias")}
						spellCheck={false}
						placeholder="Ej: kation.ventas"
					/>
					<FieldError id={`${id}-alias-e`} message={errors.alias} />
					<p className="k-hint" id={`${id}-alias-h`}>
						Un alias o un CBU de 22 números.
					</p>
				</div>
				<div className="k-fld">
					<label className="k-lbl" htmlFor={`${id}-holder`}>
						Titular
					</label>
					<input {...field("holder")} placeholder="Ej: Lucía Benítez" />
					<FieldError id={`${id}-holder-e`} message={errors.holder} />
					<p className="k-hint" id={`${id}-holder-h`}>
						Como figura en el banco.
					</p>
				</div>
			</div>
			<FieldError id={`${id}-form-e`} message={errors.form} />
			<div className="k-nf__act">
				<button type="submit" className="k-btn k-btn--sm" disabled={pending}>
					Agregar
				</button>
				<button
					type="button"
					className="k-xb"
					aria-label="Cerrar sin agregar la cuenta"
					onClick={close}
				>
					×
				</button>
			</div>
		</form>
	);
}

function TransportForm({ close, onAdded }: FormProps<Transport>) {
	const id = useId();
	const input = useRef<HTMLInputElement>(null);
	const [name, setName] = useState("");
	const [error, setError] = useState("");
	const [pending, setPending] = useState(false);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (pending) return;
		setPending(true);
		const r = await post<Transport & Failure>("/api/settings/transports", {
			name,
		}).catch(offline);
		setPending(false);
		if (r.ok) {
			onAdded(r.data);
			return close();
		}
		setError(requestError(r.status, r.data, ADD_ERROR));
		input.current?.focus();
	}

	return (
		<form
			className="k-nf"
			noValidate
			aria-label="Agregar transporte"
			onSubmit={submit}
		>
			<div className="k-fld">
				<label className="k-lbl" htmlFor={`${id}-name`}>
					Nombre
				</label>
				<input
					ref={input}
					className="k-in"
					id={`${id}-name`}
					autoComplete="off"
					placeholder="Ej: Andreani"
					value={name}
					aria-invalid={!!error}
					aria-describedby={`${id}-e ${id}-h`}
					onChange={(e) => {
						setName(e.target.value);
						setError("");
					}}
				/>
				<FieldError id={`${id}-e`} message={error} />
				<p className="k-hint" id={`${id}-h`}>
					No puede repetirse.
				</p>
			</div>
			<div className="k-nf__act">
				<button type="submit" className="k-btn k-btn--sm" disabled={pending}>
					Agregar
				</button>
				<button
					type="button"
					className="k-xb"
					aria-label="Cerrar sin agregar el transporte"
					onClick={close}
				>
					×
				</button>
			</div>
		</form>
	);
}

const bankIcon = (
	<path d="M3 21h18M5 21V10M9 21V10M15 21V10M19 21V10M3 10l9-6 9 6" />
);
const truckIcon = (
	<>
		<path d="M1 6h13v10H1zM14 10h4l3 3v3h-7" />
		<circle cx="6" cy="18" r="2" />
		<circle cx="17" cy="18" r="2" />
	</>
);

export function SettingsScreen({ name }: { name: string }) {
	const queryClient = useQueryClient();
	const amounts = useQuery({
		queryKey: ["settings"],
		queryFn: () => getJson<Amounts>("/api/settings"),
	});
	const accounts = useQuery({
		queryKey: ["bank-accounts"],
		queryFn: () => getJson<Account[]>("/api/settings/bank-accounts"),
	});
	const transports = useQuery({
		queryKey: ["transports"],
		queryFn: () => getJson<Transport[]>("/api/settings/transports"),
	});
	const [editing, setEditing] = useState<Field | null>(null);
	const [openSlot, setOpenSlot] = useState<"account" | "transport" | null>(
		null,
	);
	// Id of the row just added, which rises in.
	const [fresh, setFresh] = useState("");
	const [toast, setToast] = useState("");
	useEffect(() => {
		if (!toast) return;
		const t = setTimeout(() => setToast(""), 3200);
		return () => clearTimeout(t);
	}, [toast]);

	const { data: values } = amounts;
	const { data: accountList } = accounts;
	const { data: transportList } = transports;
	const active = accountList?.find((a) => a.active);

	async function switchAccount(a: Account) {
		const r = await post<Account>(
			`/api/settings/bank-accounts/${a.id}/activate`,
			{},
		).catch(offline);
		if (!r.ok)
			return setToast("No pudimos cambiar la cuenta activa. Probá de nuevo.");
		queryClient.setQueryData<Account[]>(["bank-accounts"], (list) =>
			list?.map((x) => ({ ...x, active: x.id === a.id })),
		);
		setToast(`La cuenta activa ahora es ${formatCbu(a.alias)}.`);
	}

	const failed = amounts.isError || accounts.isError || transports.isError;
	const ready = !!values && !!accountList && !!transportList;
	let body: React.ReactNode = (
		<p className="k-empty" role="status">
			Cargando…
		</p>
	);
	if (failed) {
		body = (
			<div className="k-state">
				<p>No pudimos cargar los ajustes.</p>
				<button
					type="button"
					className="k-btn"
					onClick={() => {
						void amounts.refetch();
						void accounts.refetch();
						void transports.refetch();
					}}
				>
					Probar de nuevo
				</button>
			</div>
		);
	} else if (values && accountList && transportList) {
		body = (
			<>
				<div className="k-vcards">
					{VALUES.map((v) => (
						<ValueCard
							key={v.field}
							{...v}
							value={values[v.field]}
							editing={editing === v.field}
							onStart={() => {
								setOpenSlot(null);
								setEditing(v.field);
							}}
							onStop={() => setEditing(null)}
							onSaved={(next, message) => {
								queryClient.setQueryData(["settings"], next);
								setEditing(null);
								setToast(message);
							}}
						/>
					))}
				</div>
				<div className="k-cols2">
					<section className="k-set" aria-labelledby="k-set-acc">
						<div>
							<h2 id="k-set-acc">Cuentas bancarias</h2>
							<p className="k-set__sub">
								La Activa es la que se ofrece de entrada al registrar un pago.
								Cambiala con un toque.
							</p>
						</div>
						{accountList.length === 0 && (
							<p className="k-set__empty">
								Todavía no cargaste ninguna cuenta.
							</p>
						)}
						<div className="k-rows">
							{accountList.map((a) => (
								<div
									key={a.id}
									className="k-acc"
									data-active={a.active}
									data-new={a.id === fresh || undefined}
								>
									<span className="k-acc__i">
										<Icon>{bankIcon}</Icon>
									</span>
									<span className="k-acc__t">
										<b className="k-num">{formatCbu(a.alias)}</b>
										<small>Titular: {a.holder}</small>
									</span>
									<span className="k-acc__c">
										<span className="k-tag k-tag--act" inert={!a.active}>
											<Icon>{check}</Icon>
											Activa
										</span>
										<button
											type="button"
											className="k-btn k-btn--outline k-btn--sm"
											inert={a.active}
											aria-label={`Usar la cuenta de ${formatCbu(a.alias)} como activa`}
											onClick={() => void switchAccount(a)}
										>
											Usar esta
										</button>
									</span>
								</div>
							))}
						</div>
						<Slot
							open={openSlot === "account"}
							label="Agregar cuenta"
							onOpen={() => {
								setEditing(null);
								setOpenSlot("account");
							}}
							onClose={() => setOpenSlot(null)}
						>
							{(close) => (
								<AccountForm
									close={close}
									onAdded={(a) => {
										queryClient.setQueryData<Account[]>(
											["bank-accounts"],
											(list) => [...(list ?? []), a],
										);
										setFresh(a.id);
										setToast(
											active
												? `Cuenta agregada. La activa sigue siendo ${formatCbu(active.alias)}.`
												: "Cuenta agregada.",
										);
									}}
								/>
							)}
						</Slot>
					</section>
					<section className="k-set" aria-labelledby="k-set-tr">
						<div>
							<h2 id="k-set-tr">Transportes</h2>
							<p className="k-set__sub">
								Los que se pueden elegir al cargar los datos de envío de una
								clienta.
							</p>
						</div>
						{transportList.length === 0 && (
							<p className="k-set__empty">
								Todavía no cargaste ningún transporte.
							</p>
						)}
						<ul className="k-chips">
							{transportList.map((t) => (
								<li
									key={t.id}
									className="k-chip"
									data-new={t.id === fresh || undefined}
								>
									<Icon>{truckIcon}</Icon>
									{t.name}
								</li>
							))}
						</ul>
						<Slot
							open={openSlot === "transport"}
							label="Agregar transporte"
							onOpen={() => {
								setEditing(null);
								setOpenSlot("transport");
							}}
							onClose={() => setOpenSlot(null)}
						>
							{(close) => (
								<TransportForm
									close={close}
									onAdded={(t) => {
										queryClient.setQueryData<Transport[]>(
											["transports"],
											(list) =>
												[...(list ?? []), t].sort((a, b) =>
													a.name.localeCompare(b.name),
												),
										);
										setFresh(t.id);
										setToast(`Transporte agregado: ${t.name}.`);
									}}
								/>
							)}
						</Slot>
					</section>
				</div>
			</>
		);
	}

	return (
		<div className="k-frame">
			<div className="k-app">
				<Rail name={name} current="settings" />
				<main className="k-main k-main--settings" aria-busy={!ready && !failed}>
					<div>
						<h1 className="k-set__h1">Ajustes</h1>
						<p className="k-set__lead">
							Cualquier persona del equipo puede cambiar estos valores.
						</p>
					</div>
					{body}
				</main>
			</div>
			<div className="k-toast" role="status" data-on={!!toast}>
				{toast && (
					<>
						<Icon>{check}</Icon>
						<span>{toast}</span>
					</>
				)}
			</div>
		</div>
	);
}
