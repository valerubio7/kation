// "Nueva clienta" from design/lenguaje/13-clientas.html: the quick alta. Her
// seña is not loaded here: the tilde only says she paid it (S52).
import { useEffect, useId, useState } from "react";
import {
	Dialog,
	DialogHead,
	TextField,
	useFormErrors,
} from "./client-form-parts";
import { fieldError, type NewClientForm, newClientBody } from "./clients";
import { FieldError, offline, post, rise } from "./form";
import { SAVE_ERROR } from "./settings";

type Failure = { error?: string; field?: string };

const FIELDS = ["name", "phone", "tiktokUser"];

function Form({
	close,
	busyRef,
	onDirty,
	onDone,
}: {
	close: () => void;
	busyRef: { current: boolean };
	onDirty: (dirty: boolean) => void;
	onDone: (message: string) => void;
}) {
	const id = useId();
	const [form, setForm] = useState<NewClientForm>({
		name: "",
		phone: "",
		tiktokUser: "",
		paidDeposit: false,
	});
	const { errors, fail, clear } = useFormErrors(id);
	const [busy, setBusy] = useState(false);
	useEffect(
		() =>
			onDirty(form.name !== "" || form.phone !== "" || form.tiktokUser !== ""),
		[form, onDirty],
	);
	const set = (patch: Partial<NewClientForm>) => {
		setForm({ ...form, ...patch });
		clear();
	};

	async function submit(e: React.FormEvent) {
		e.preventDefault();
		if (busy) return;
		const r = newClientBody(form);
		if ("problem" in r) return fail(r.problem);
		setBusy(true);
		busyRef.current = true;
		const res = await post<Failure>("/api/clients", r.body).catch(offline);
		busyRef.current = false;
		setBusy(false);
		if (res.ok)
			return onDone(
				`${r.body.name} dada de alta. Falta cargar su seña desde su ficha o Pendientes.`,
			);
		fail(fieldError(res.status, res.data, SAVE_ERROR, FIELDS));
	}

	return (
		<form noValidate onSubmit={submit} className="k-cdlg__form">
			<DialogHead
				title="Nueva clienta"
				sub="Alta rápida: con estos datos ya podés cargarle prendas."
				busy={busy}
				onClose={close}
			/>
			<div className="k-dlg__body">
				<div className="k-g2">
					<TextField
						id={id}
						name="name"
						label="Nombre"
						index={1}
						hint="Un solo campo, nombre y apellido."
						error={errors.name}
						value={form.name}
						onChange={(name) => set({ name })}
					/>
					<TextField
						id={id}
						name="phone"
						label="Teléfono"
						index={1}
						inputMode="numeric"
						hint="Escribilo como quieras, sin el 0 ni el 15. No puede repetirse."
						error={errors.phone}
						value={form.phone}
						onChange={(phone) => set({ phone })}
					/>
				</div>
				<TextField
					id={id}
					name="tiktokUser"
					label="Usuario de TikTok"
					index={2}
					prefix="@"
					hint="Sin @ y en minúsculas. No puede repetirse."
					error={errors.tiktokUser}
					value={form.tiktokUser}
					onChange={(tiktokUser) => set({ tiktokUser })}
				/>
				<div className="k-fld k-rv" style={rise(3)}>
					<label className="k-chk">
						<input
							type="checkbox"
							aria-describedby={`${id}-paid-h`}
							checked={form.paidDeposit}
							onChange={(e) => set({ paidDeposit: e.target.checked })}
						/>
						<span>Pagó la seña</span>
					</label>
					<p className="k-hint" id={`${id}-paid-h`}>
						{form.paidDeposit
							? "Después cargá la seña como un pago, desde su ficha o Pendientes."
							: "Marcalo para poder dar de alta a la clienta."}
					</p>
				</div>
			</div>
			<div className="k-dlg__end k-rv" style={rise(4)}>
				<FieldError id={`${id}-form-e`} message={errors.form} />
				<div className="k-dlg__foot">
					<button
						type="button"
						className="k-btn k-btn--outline k-btn--sm"
						disabled={busy}
						onClick={close}
					>
						Cancelar
					</button>
					<button
						type="submit"
						className="k-btn k-btn--sm"
						disabled={busy || !form.paidDeposit}
					>
						{busy ? "Guardando…" : "Dar de alta"}
					</button>
				</div>
			</div>
		</form>
	);
}

export function NewClientDialog({
	open,
	opener,
	onClose,
	onDone,
}: {
	open: boolean;
	opener: HTMLElement | null;
	onClose: () => void;
	onDone: (message: string) => void;
}) {
	return (
		<Dialog
			open={open}
			opener={opener}
			fallback="[data-new-client]"
			width="wide"
			onClose={onClose}
		>
			{({ close, busy, dirty }) => (
				<Form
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
