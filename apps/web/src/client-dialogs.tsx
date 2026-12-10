// Dialogs of a client's ficha: registrar pago, registrar devolución, anular and
// editar datos. See design/lenguaje/13-clientas.html.
import { Link } from "@tanstack/react-router";
import { useEffect, useId, useState } from "react";
import {
	Dialog,
	DialogHead,
	MovementFields,
	SelectField,
	TextField,
	useFormErrors,
} from "./client-form-parts";
import {
	type Client,
	defaultAccountId,
	fieldError,
	type Movement,
	type MovementForm,
	movementBody,
	movementView,
	type Options,
	todayISO,
} from "./clients";
import { FieldError, offline, post, rise, send } from "./form";
import { Icon } from "./icon";
import {
	type Account,
	formatMoney,
	priceText,
	SAVE_ERROR,
	type Transport,
} from "./settings";

type Failure = { error?: string; field?: string };
type DialogProps = {
	open: boolean;
	opener: HTMLElement | null;
	onClose: () => void;
	onDone: (message: string) => void;
};

const MOVEMENT_FIELDS = ["amount", "date", "bankAccountId", "operationNumber"];

// What the dialog registers; a seña is the payment that opens her cuenta.
export type MovementKind = "deposit" | "payment" | "refund";
// Just what the dialog shows of her: Pendientes only knows her name.
export type Payer = Pick<Client, "id" | "name" | "inFavor">;

const cancel = (close: () => void, busy: boolean) => (
	<button
		type="button"
		className="k-btn k-btn--outline k-btn--sm"
		disabled={busy}
		onClick={close}
	>
		Cancelar
	</button>
);

function PaymentForm({
	kind,
	client,
	accounts,
	deposit,
	close,
	busyRef,
	onDirty,
	onDone,
}: {
	kind: MovementKind;
	client: Payer;
	accounts: Account[];
	// The seña amount of Ajustes, if defined: where a seña starts.
	deposit: number | null;
	close: () => void;
	busyRef: { current: boolean };
	onDirty: (dirty: boolean) => void;
	onDone: (message: string) => void;
}) {
	const id = useId();
	const refund = kind === "refund";
	const sena = kind === "deposit";
	const [form, setForm] = useState<MovementForm>({
		method: "transfer",
		amount: sena && deposit !== null ? priceText(deposit) : "",
		date: todayISO(),
		bankAccountId: defaultAccountId(accounts),
		operationNumber: "",
	});
	const { errors, fail, clear } = useFormErrors(id);
	const [busy, setBusy] = useState(false);
	useEffect(
		() => onDirty(form.amount !== "" || form.operationNumber !== ""),
		[form, onDirty],
	);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy || busyRef.current) return; // the ref blocks a double tap before the re-render
		const r = movementBody(form);
		if ("problem" in r) return fail(r.problem);
		setBusy(true);
		busyRef.current = true;
		const res = await post<Failure>(
			`/api/clients/${client.id}/${refund ? "refunds" : "payments"}`,
			sena ? { ...r.body, kind: "deposit" } : r.body,
		).catch(offline);
		busyRef.current = false;
		setBusy(false);
		const cash = r.body.method === "cash";
		const how = cash ? "Queda acreditado." : "Queda por acreditar.";
		if (res.ok)
			return onDone(
				refund
					? `Devolución de ${formatMoney(r.body.amount)} registrada.`
					: `${sena ? "Seña" : "Pago"} de ${formatMoney(r.body.amount)} registrad${sena ? "a" : "o"}. ${how}`,
			);
		fail(fieldError(res.status, res.data, SAVE_ERROR, MOVEMENT_FIELDS));
	}

	return (
		<form noValidate onSubmit={submit} className="k-cdlg__form">
			<DialogHead
				title={
					refund
						? "Registrar devolución"
						: sena
							? "Cargar seña"
							: "Registrar pago"
				}
				sub={
					refund
						? `${client.name} · tiene ${formatMoney(client.inFavor)} a favor.`
						: sena
							? `${client.name} · la seña es su primer pago.`
							: `${client.name} · el pago entra a su cuenta.`
				}
				busy={busy}
				onClose={close}
			/>
			<div className="k-dlg__body">
				<MovementFields
					id={id}
					form={form}
					errors={errors}
					accounts={accounts}
					index={1}
					amountHint={
						refund
							? `Hasta ${formatMoney(client.inFavor)}, lo que tiene a favor.`
							: undefined
					}
					onChange={(patch) => {
						setForm({ ...form, ...patch });
						clear();
					}}
				/>
				{!refund && (
					<p className="k-cl-hbox k-rv" style={rise(5)}>
						<Icon>
							<circle cx="12" cy="12" r="9" />
							<path d="M12 8v5M12 16.5v.01" />
						</Icon>
						<span>
							{form.method === "cash" ? (
								<>
									En efectivo queda <b>acreditado</b> al registrarlo.
								</>
							) : (
								<>
									Queda <b>por acreditar</b>: no baja lo que debe hasta que se
									acredite desde Pendientes.
								</>
							)}
						</span>
					</p>
				)}
			</div>
			<div className="k-dlg__end k-rv" style={rise(6)}>
				<FieldError id={`${id}-form-e`} message={errors.form} />
				<div className="k-dlg__foot">
					{cancel(close, busy)}
					<button
						type="submit"
						className="k-btn k-btn--sm"
						disabled={
							busy || (form.method === "transfer" && accounts.length === 0)
						}
					>
						{busy
							? "Guardando…"
							: refund
								? "Guardar devolución"
								: sena
									? "Guardar seña"
									: "Guardar pago"}
					</button>
				</div>
			</div>
		</form>
	);
}

export function MovementDialog({
	kind,
	client,
	accounts,
	deposit = null,
	open,
	opener,
	onClose,
	onDone,
}: DialogProps & {
	kind: MovementKind;
	client: Payer;
	accounts: Account[];
	deposit?: number | null;
}) {
	return (
		<Dialog
			open={open}
			opener={opener}
			fallback={`[data-open-${kind}]`}
			from="var(--noche)"
			width="narrow"
			onClose={onClose}
		>
			{({ close, busy, dirty }) => (
				<PaymentForm
					kind={kind}
					client={client}
					accounts={accounts}
					deposit={deposit}
					close={close}
					busyRef={busy}
					onDirty={(d) => {
						dirty.current = d;
					}}
					onDone={onDone}
				/>
			)}
		</Dialog>
	);
}

function VoidForm({
	movement: m,
	close,
	busyRef,
	onDirty,
	onDone,
}: {
	movement: Movement;
	close: () => void;
	busyRef: { current: boolean };
	onDirty: (dirty: boolean) => void;
	onDone: (message: string) => void;
}) {
	const id = useId();
	const v = movementView(m);
	const [reason, setReason] = useState("");
	const { errors, fail, clear } = useFormErrors(id);
	const [busy, setBusy] = useState(false);
	useEffect(() => onDirty(reason !== ""), [reason, onDirty]);

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		if (!reason.trim())
			return fail({ field: "reason", message: "Escribí el motivo." });
		setBusy(true);
		busyRef.current = true;
		const res = await post<Failure>(`/api/clients/movements/${m.id}/void`, {
			reason: reason.trim(),
		}).catch(offline);
		busyRef.current = false;
		setBusy(false);
		if (res.ok)
			return onDone(`${v.title} de ${formatMoney(m.amount)} anulado.`);
		fail(fieldError(res.status, res.data, SAVE_ERROR, ["reason"]));
	}

	return (
		<form noValidate onSubmit={submit} className="k-cdlg__form">
			<DialogHead
				title={`Anular ${v.title.toLowerCase()}`}
				sub={`${formatMoney(m.amount)} · ${v.detail}`}
				busy={busy}
				onClose={close}
			/>
			<div className="k-dlg__body">
				<TextField
					id={id}
					name="reason"
					label="Motivo"
					index={1}
					hint="Queda en la cuenta, tachado y con este motivo."
					placeholder="Ej: cargué mal el monto"
					error={errors.reason}
					value={reason}
					onChange={(r) => {
						setReason(r);
						clear();
					}}
				/>
			</div>
			<div className="k-dlg__end k-rv" style={rise(2)}>
				<FieldError id={`${id}-form-e`} message={errors.form} />
				<div className="k-dlg__foot">
					{cancel(close, busy)}
					<button
						type="submit"
						className="k-btn k-btn--danger k-btn--sm"
						disabled={busy}
					>
						{busy ? "Anulando…" : `Anular ${v.title.toLowerCase()}`}
					</button>
				</div>
			</div>
		</form>
	);
}

export function VoidDialog({
	movement,
	open,
	opener,
	onClose,
	onDone,
}: DialogProps & { movement: Movement | null }) {
	return (
		<Dialog
			open={open}
			opener={opener}
			fallback="[data-void-open]"
			from="var(--surface-raised)"
			width="narrow"
			onClose={onClose}
		>
			{({ close, busy, dirty }) =>
				movement && (
					<VoidForm
						movement={movement}
						close={close}
						busyRef={busy}
						onDirty={(d) => {
							dirty.current = d;
						}}
						onDone={onDone}
					/>
				)
			}
		</Dialog>
	);
}
