// A client's ficha, direction F of design/lenguaje/16-ficha-clienta.html ("tintes
// suaves"): a colored avatar, three tinted tiles, the movements with colored
// circles and the datos in a soft rosa card. The account's state sets the tint.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Rail } from "./articles";
import { DatosCard, Identity } from "./client-datos";
import { MovementDialog, VoidDialog } from "./client-dialogs";
import {
	balanceView,
	type ClientDetail,
	dataRows,
	initialOf,
	type Movement,
	movementView,
	type Options,
	splitMovements,
} from "./clients";
import { getJson } from "./form";
import { Icon } from "./icon";
import {
	type Account,
	type Amounts,
	formatMoney,
	type Transport,
} from "./settings";
import { tintFor } from "./tint";
import { Toast, useToast } from "./toast";

const GLYPH = {
	in: <path d="M17 7 7 17M17 17H7V7" />,
	out: <path d="M7 17 17 7M7 7h10v10" />,
	cash: (
		<>
			<rect x="2" y="6" width="20" height="12" rx="2" />
			<circle cx="12" cy="12" r="2.5" />
		</>
	),
	void: <path d="M6 6l12 12M18 6 6 18" />,
};

function MovementRow({
	m,
	onVoid,
}: {
	m: Movement;
	onVoid: (button: HTMLElement) => void;
}) {
	const v = movementView(m);
	const amount = `${v.sign} ${formatMoney(m.amount)}`;
	return (
		<li className="k-fi-cl" data-void={!v.live || undefined}>
			<span className="k-fi-gl" data-tone={v.circle.tone}>
				<Icon>{GLYPH[v.circle.icon]}</Icon>
			</span>
			<div className="k-fi-cl__t">
				<div className="k-fi-cl__h">
					{m.kind === "refund" ? (
						<span className="k-fi-chip">{v.title}</span>
					) : (
						<b className="k-fi-kind">{v.title}</b>
					)}
					<span className="k-fi-sub">{v.method}</span>
					{v.live && (
						<button
							type="button"
							className="k-fi-lnk k-fi-lnk--mut k-fi-lnk--sm"
							data-void-open
							aria-label={`Anular ${v.title.toLowerCase()} de ${formatMoney(m.amount)}`}
							onClick={(e) => onVoid(e.currentTarget)}
						>
							Anular
						</button>
					)}
				</div>
				<span className="k-fi-sub">{v.account}</span>
				{v.why && <span className="k-fi-why">{v.why}</span>}
			</div>
			<div className="k-fi-cl__r">
				<span
					className="k-fi-amt"
					data-in={v.circle.tone === "in" || undefined}
				>
					{amount}
				</span>
				<span className="k-fi-tg" data-tone={v.tag.tone}>
					{v.tag.label}
				</span>
			</div>
		</li>
	);
}

type Open = "deposit" | "payment" | "refund" | "void" | null;

function Ficha({ c }: { c: ClientDetail }) {
	const queryClient = useQueryClient();
	const options = useQuery({
		queryKey: ["client-options"],
		queryFn: () => getJson<Options>("/api/clients/options"),
		staleTime: Number.POSITIVE_INFINITY,
	});
	const transports = useQuery({
		queryKey: ["transports"],
		queryFn: () => getJson<Transport[]>("/api/settings/transports"),
	});
	const accounts = useQuery({
		queryKey: ["bank-accounts"],
		queryFn: () => getJson<Account[]>("/api/settings/bank-accounts"),
	});
	const settings = useQuery({
		queryKey: ["settings"],
		queryFn: () => getJson<Amounts>("/api/settings"),
	});
	const [dialog, setDialog] = useState<Open>(null);
	const [opener, setOpener] = useState<HTMLElement | null>(null);
	// Kept after closing, so the dialog still has her movement while it shrinks.
	const [voiding, setVoiding] = useState<Movement | null>(null);
	const [toast, setToast] = useToast();
	const show = (d: Open) => (button: HTMLElement) => {
		setOpener(button);
		setDialog(d);
	};
	const done = (message: string) => {
		setDialog(null);
		setToast(message);
		void queryClient.invalidateQueries({ queryKey: ["client", c.id] });
		void queryClient.invalidateQueries({ queryKey: ["clients"] });
		void queryClient.invalidateQueries({ queryKey: ["pending-payments"] });
		void queryClient.invalidateQueries({ queryKey: ["pending-deposits"] });
	};

	// Datos edited in place: the answer is the client as saved.
	const saved = (updated: ClientDetail, message: string) => {
		queryClient.setQueryData(["client", c.id], updated);
		void queryClient.invalidateQueries({ queryKey: ["clients"] });
		setToast(message);
	};

	const b = balanceView(c.balance);
	const rows =
		options.data && transports.data
			? dataRows(c, options.data, transports.data)
			: [];
	const { pending, history } = splitMovements(c.movements);
	const close = () => setDialog(null);
	const onVoid = (m: Movement) => (button: HTMLElement) => {
		setVoiding(m);
		show("void")(button);
	};

	return (
		<>
			<div className="k-fi" data-tone={b.tone}>
				<header className="k-fi-hd">
					<div className="k-fi-who">
						<span
							className="k-fi-av"
							style={{ background: tintFor(c.id) }}
							aria-hidden="true"
						>
							{initialOf(c.name)}
						</span>
						<div>
							<Identity client={c} onSaved={saved} />
							{c.missing.length > 0 && (
								<span className="k-fi-tagq">Alta por completar</span>
							)}
						</div>
					</div>
					<div className="k-fi-acts">
						<button
							type="button"
							className="k-btn"
							data-open-payment
							aria-haspopup="dialog"
							onClick={(e) => show("payment")(e.currentTarget)}
						>
							Registrar pago
						</button>
						{c.inFavor > 0 && (
							<button
								type="button"
								className="k-fi-lnk"
								data-open-refund
								aria-haspopup="dialog"
								onClick={(e) => show("refund")(e.currentTarget)}
							>
								Registrar devolución
							</button>
						)}
					</div>
				</header>

				<div className="k-fi-tiles">
					<div className="k-fi-tile k-fi-tile--acc">
						<span className="k-fi-bar" />
						<span className="k-fi-lab">{b.label}</span>
						<span className="k-fi-fig k-num">{formatMoney(b.amount)}</span>
					</div>
					<div className="k-fi-tile" data-pending={c.pending > 0 || undefined}>
						<span className="k-fi-lab">Por acreditar</span>
						<span className="k-fi-fig k-num">{formatMoney(c.pending)}</span>
					</div>
					<div className="k-fi-tile">
						<span className="k-fi-lab k-fi-lab--mut">Pedido abierto</span>
						<span className="k-fi-empty">Sin pedido abierto</span>
					</div>
				</div>

				{c.depositPending && (
					<div className="k-fi-aviso" role="status">
						<Icon>
							<circle cx="12" cy="12" r="9" />
							<path d="M12 8v5M12 16.5v.01" />
						</Icon>
						<span>
							<b>Falta cargar la seña.</b> Cargala para sacarla de Pendientes.
						</span>
						<button
							type="button"
							className="k-btn"
							data-open-deposit
							aria-haspopup="dialog"
							onClick={async (e) => {
								const button = e.currentTarget;
								// Starts from the seña Ajustes holds now.
								await settings.refetch();
								show("deposit")(button);
							}}
						>
							Cargar seña
						</button>
					</div>
				)}

				<div className="k-fi-cols">
					<section className="k-fi-sheet" aria-labelledby="k-fi-mov">
						<h2 id="k-fi-mov">Movimientos</h2>
						{c.movements.length === 0 ? (
							<p className="k-fi-empty">
								Todavía no hay movimientos. Cuando cargues la seña o un pago,
								aparece acá.
							</p>
						) : (
							<>
								{pending.length > 0 && (
									<>
										<div className="k-fi-gh">
											<span className="k-fi-eyebrow">Por acreditar</span>
											<span className="k-fi-sub">
												se acredita desde Pendientes
											</span>
										</div>
										<ul className="k-fi-grp">
											{pending.map((m) => (
												<MovementRow key={m.id} m={m} onVoid={onVoid(m)} />
											))}
										</ul>
									</>
								)}
								{history.length > 0 && (
									<>
										<div className="k-fi-gh">
											<span className="k-fi-eyebrow">Historial</span>
											<span className="k-fi-sub">más nuevo primero</span>
										</div>
										<ul className="k-fi-list">
											{history.map((m) => (
												<MovementRow key={m.id} m={m} onVoid={onVoid(m)} />
											))}
										</ul>
									</>
								)}
							</>
						)}
					</section>

					{options.data && transports.data && (
						<DatosCard
							client={c}
							rows={rows}
							options={options.data}
							transports={transports.data}
							onSaved={saved}
						/>
					)}
				</div>
			</div>

			<MovementDialog
				kind="deposit"
				client={c}
				accounts={accounts.data ?? []}
				deposit={settings.data?.deposit ?? null}
				open={dialog === "deposit"}
				opener={opener}
				onClose={close}
				onDone={done}
			/>
			<MovementDialog
				kind="payment"
				client={c}
				accounts={accounts.data ?? []}
				open={dialog === "payment"}
				opener={opener}
				onClose={close}
				onDone={done}
			/>
			<MovementDialog
				kind="refund"
				client={c}
				accounts={accounts.data ?? []}
				open={dialog === "refund"}
				opener={opener}
				onClose={close}
				onDone={done}
			/>
			<VoidDialog
				movement={voiding}
				open={dialog === "void"}
				opener={opener}
				onClose={close}
				onDone={done}
			/>
			<Toast message={toast} />
		</>
	);
}

export function ClientScreen({ id, name }: { id: string; name: string }) {
	const { data, error, isError, refetch } = useQuery({
		queryKey: ["client", id],
		queryFn: () => getJson<ClientDetail>(`/api/clients/${id}`),
		retry: (count, e) => e.message !== "404" && count < 2,
	});
	let body: React.ReactNode = (
		<p className="k-empty" role="status">
			Cargando…
		</p>
	);
	if (isError) {
		const missing = error.message === "404";
		body = (
			<div className="k-state">
				<p>
					{missing
						? "No encontramos a esa clienta."
						: "No pudimos cargar la ficha."}
				</p>
				{missing ? (
					<Link to="/clientas" className="k-btn">
						Volver a Clientas
					</Link>
				) : (
					<button type="button" className="k-btn" onClick={() => refetch()}>
						Probar de nuevo
					</button>
				)}
			</div>
		);
	} else if (data) body = <Ficha c={data} />;

	return (
		<div className="k-frame">
			<div className="k-app">
				<Rail name={name} current="clients" />
				<main className="k-main k-main--cl" aria-busy={!data && !isError}>
					<Link to="/clientas" className="k-fi-back">
						<Icon>
							<path d="M15 18l-6-6 6-6" />
						</Icon>
						Clientas
					</Link>
					{body}
				</main>
			</div>
		</div>
	);
}
