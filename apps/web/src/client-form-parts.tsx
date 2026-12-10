// Pieces the Clientas dialogs share: the grow shell, the head, text and select
// fields, and the four fields of any money movement.
import { Link } from "@tanstack/react-router";
import { useRef, useState } from "react";
import { METHODS, type MovementForm, type Problem } from "./clients";
import { FieldError, rise } from "./form";
import { GrowDialog } from "./grow-dialog";
import { Icon } from "./icon";
import { type Account, formatCbu, typedMoney } from "./settings";

type Closer = {
	close: () => void;
	busy: { current: boolean };
	dirty: { current: boolean };
};

export function Dialog({
	open,
	opener,
	fallback,
	from,
	width,
	onClose,
	children,
}: {
	open: boolean;
	opener: HTMLElement | null;
	fallback: string;
	from?: string;
	width: "wide" | "narrow";
	onClose: () => void;
	children: (c: Closer) => React.ReactNode;
}) {
	const dirty = useRef(false);
	const busy = useRef(false);
	return (
		<GrowDialog
			open={open}
			opener={opener}
			fallback={fallback}
			from={from}
			busy={busy}
			dirty={dirty}
			onClose={onClose}
		>
			{(close) => (
				<div className="k-cdlg" data-width={width}>
					{children({ close, busy, dirty })}
				</div>
			)}
		</GrowDialog>
	);
}

export function DialogHead({
	title,
	sub,
	busy,
	onClose,
}: {
	title: string;
	sub: string;
	busy: boolean;
	onClose: () => void;
}) {
	return (
		<div className="k-dlg__head k-rv" style={rise(0)}>
			<div>
				<h2 className="k-dlg__title" id="k-dlg-title">
					{title}
				</h2>
				<p className="k-dlg__sub">{sub}</p>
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

export type Errors = Partial<Record<string, string>>;

// One error at a time, under the field it is about; the field takes focus.
export function useFormErrors(id: string) {
	const [errors, setErrors] = useState<Errors>({});
	return {
		errors,
		clear: () => setErrors({}),
		fail: (p: Problem) => {
			setErrors({ [p.field]: p.message });
			document.getElementById(`${id}-${p.field}`)?.focus();
		},
	};
}

export function TextField({
	id,
	name,
	label,
	index,
	hint,
	error,
	value,
	onChange,
	prefix,
	inputMode,
	placeholder,
}: {
	id: string;
	name: string;
	label: string;
	index: number;
	hint?: React.ReactNode;
	error?: string;
	value: string;
	onChange: (value: string) => void;
	prefix?: string;
	inputMode?: "numeric";
	placeholder?: string;
}) {
	const input = (
		<input
			className="k-in"
			id={`${id}-${name}`}
			type="text"
			autoComplete="off"
			spellCheck={false}
			inputMode={inputMode}
			placeholder={placeholder}
			aria-invalid={!!error}
			aria-describedby={`${id}-${name}-e ${id}-${name}-h`}
			value={value}
			onChange={(e) => onChange(e.target.value)}
		/>
	);
	return (
		<div className="k-fld k-rv" style={rise(index)}>
			<label className="k-lbl" htmlFor={`${id}-${name}`}>
				{label}
			</label>
			{prefix ? (
				<span className="k-pre">
					<i aria-hidden="true">{prefix}</i>
					{input}
				</span>
			) : (
				input
			)}
			<FieldError id={`${id}-${name}-e`} message={error} />
			<p className="k-hint" id={`${id}-${name}-h`}>
				{hint}
			</p>
		</div>
	);
}

export function SelectField({
	id,
	name,
	label,
	index,
	hint,
	error,
	value,
	onChange,
	children,
}: {
	id: string;
	name: string;
	label: string;
	index: number;
	hint?: React.ReactNode;
	error?: string;
	value: string;
	onChange: (value: string) => void;
	children: React.ReactNode;
}) {
	return (
		<div className="k-fld k-rv" style={rise(index)}>
			<label className="k-lbl" htmlFor={`${id}-${name}`}>
				{label}
			</label>
			<select
				className="k-in k-sel"
				id={`${id}-${name}`}
				aria-invalid={!!error}
				aria-describedby={`${id}-${name}-e ${id}-${name}-h`}
				value={value}
				onChange={(e) => onChange(e.target.value)}
			>
				{children}
			</select>
			<FieldError id={`${id}-${name}-e`} message={error} />
			<p className="k-hint" id={`${id}-${name}-h`}>
				{hint}
			</p>
		</div>
	);
}

const settingsLink = <Link to="/ajustes">Ajustes</Link>;

// Método, monto, fecha and, for a transfer, cuenta bancaria y número de
// operación: the same for a seña, a pago and a devolución. Cash has no account
// or number. Without accounts there is nothing to choose.
export function MovementFields({
	id,
	form,
	errors,
	accounts,
	index,
	amountHint,
	onChange,
}: {
	id: string;
	form: MovementForm;
	errors: Errors;
	accounts: Account[];
	index: number;
	amountHint?: React.ReactNode;
	onChange: (patch: Partial<MovementForm>) => void;
}) {
	const active = accounts.some((a) => a.active);
	const transfer = form.method === "transfer";
	return (
		<>
			<fieldset className="k-fld k-rv" style={rise(index)}>
				<legend className="k-lbl">Método</legend>
				<div className="k-sg">
					{METHODS.map((m) => (
						<label key={m.value} className="k-sgo">
							<input
								type="radio"
								name={`${id}-method`}
								checked={form.method === m.value}
								onChange={() => onChange({ method: m.value })}
							/>
							<span>{m.label}</span>
						</label>
					))}
				</div>
			</fieldset>
			<div className="k-g2">
				<TextField
					id={id}
					name="amount"
					label="Monto"
					index={index}
					prefix="$"
					inputMode="numeric"
					placeholder="0"
					hint={amountHint ?? "En pesos, sin centavos."}
					error={errors.amount}
					value={form.amount}
					// Digits only, with dots as they are typed.
					onChange={(v) => onChange({ amount: typedMoney(v).slice(2) })}
				/>
				<div className="k-fld k-rv" style={rise(index)}>
					<label className="k-lbl" htmlFor={`${id}-date`}>
						Fecha
					</label>
					<input
						className="k-in"
						id={`${id}-date`}
						type="date"
						aria-invalid={!!errors.date}
						aria-describedby={`${id}-date-e ${id}-date-h`}
						value={form.date}
						onChange={(e) => onChange({ date: e.target.value })}
					/>
					<FieldError id={`${id}-date-e`} message={errors.date} />
					<p className="k-hint" id={`${id}-date-h`}>
						De entrada, hoy.
					</p>
				</div>
			</div>
			{!transfer ? null : accounts.length === 0 ? (
				<div className="k-cl-noacc k-rv" style={rise(index + 1)} role="alert">
					<Icon>
						<path d="M12 3l10 18H2zM12 10v5M12 18v.01" />
					</Icon>
					<span>
						Todavía no hay cuentas bancarias. Cargá una en Ajustes para poder
						registrar plata.
					</span>
					<Link to="/ajustes" className="k-btn k-btn--outline k-btn--sm">
						Ir a Ajustes
					</Link>
				</div>
			) : (
				<SelectField
					id={id}
					name="bankAccountId"
					label="Cuenta bancaria"
					index={index + 1}
					hint={
						active ? (
							"Viene la activa; podés elegir otra."
						) : (
							<>No hay cuenta activa: elegí una o activala en {settingsLink}</>
						)
					}
					error={errors.bankAccountId}
					value={form.bankAccountId}
					onChange={(bankAccountId) => onChange({ bankAccountId })}
				>
					<option value="" disabled>
						Elegí una cuenta
					</option>
					{accounts.map((a) => (
						<option key={a.id} value={a.id}>
							{formatCbu(a.alias)} · {a.holder}
							{a.active ? " (activa)" : ""}
						</option>
					))}
				</SelectField>
			)}
			{transfer && (
				<TextField
					id={id}
					name="operationNumber"
					label="Número de operación"
					index={index + 2}
					hint="Del comprobante de la transferencia."
					error={errors.operationNumber}
					value={form.operationNumber}
					onChange={(operationNumber) => onChange({ operationNumber })}
				/>
			)}
		</>
	);
}
