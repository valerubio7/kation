// Pendientes, for now two lists: "Pagos por acreditar" (S25, S49) and "Señas
// por cargar" (S52). Accrediting is manual: the person checks the transfer and
// credits it one by one.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Rail } from "./articles";
import { MovementDialog } from "./client-dialogs";
import { formatDay, type PendingDeposit, type PendingPayment } from "./clients";
import { getJson, offline, post } from "./form";
import { Icon } from "./icon";
import {
	type Account,
	type Amounts,
	formatMoney,
	requestError,
} from "./settings";
import { Toast, useToast } from "./toast";

const CREDIT_ERROR = "No pudimos acreditar. Probá de nuevo.";
// Same as --dur-mid in dialog.css: the row leaves while this runs.
const LEAVE_MS = 280;

const KIND = { deposit: "Seña", payment: "Pago" } as const;

function Pay({
	p,
	leaving,
	busy,
	onCredit,
}: {
	p: PendingPayment;
	leaving: boolean;
	busy: boolean;
	onCredit: () => void;
}) {
	return (
		<li className="k-cl-pay" data-leaving={leaving || undefined}>
			<div className="k-cl-pay__in">
				<div className="k-cl-pay__who">
					<Link to="/clientas/$id" params={{ id: p.clientId }}>
						<b>{p.clientName}</b>
					</Link>
					<small>@{p.tiktokUser}</small>
				</div>
				<div className="k-cl-pay__amt k-num">
					<small>{KIND[p.kind]}</small>
					{formatMoney(p.amount)}
				</div>
				<div className="k-cl-pay__det">
					<span>{p.bankAccountAlias}</span>
					<small>
						op. {p.operationNumber} · {formatDay(p.date)}
					</small>
				</div>
				<button
					type="button"
					className="k-btn k-btn--verde k-btn--sm"
					disabled={busy || leaving}
					aria-label={`Acreditar el pago de ${formatMoney(p.amount)} de ${p.clientName}`}
					onClick={onCredit}
				>
					<Icon>
						<path d="M5 12l5 5L20 7" />
					</Icon>
					Acreditar
				</button>
			</div>
		</li>
	);
}

// Clients whose seña is still to load; "Cargar seña" opens the payment dialog
// as a seña, starting from the amount of Ajustes.
function DepositsSection() {
	const queryClient = useQueryClient();
	const { data, isError, refetch } = useQuery({
		queryKey: ["pending-deposits"],
		queryFn: () => getJson<PendingDeposit[]>("/api/clients/pending-deposits"),
	});
	const settings = useQuery({
		queryKey: ["settings"],
		queryFn: () => getJson<Amounts>("/api/settings"),
	});
	const accounts = useQuery({
		queryKey: ["bank-accounts"],
		queryFn: () => getJson<Account[]>("/api/settings/bank-accounts"),
	});
	const [client, setClient] = useState<PendingDeposit | null>(null);
	const [opener, setOpener] = useState<HTMLElement | null>(null);
	const [open, setOpen] = useState(false);
	const [toast, setToast] = useToast(4200);

	let body: React.ReactNode = (
		<p className="k-empty" role="status">
			Cargando…
		</p>
	);
	if (isError) {
		body = (
			<div className="k-state">
				<p>No pudimos cargar las señas.</p>
				<button type="button" className="k-btn" onClick={() => refetch()}>
					Probar de nuevo
				</button>
			</div>
		);
	} else if (data && data.length === 0) {
		body = (
			<div className="k-state">
				<span className="k-state__ic">
					<Icon>
						<path d="M5 12l5 5L20 7" />
					</Icon>
				</span>
				<p>No hay señas por cargar.</p>
				<small>Las clientas dadas de alta sin seña cargada aparecen acá.</small>
			</div>
		);
	} else if (data) {
		body = (
			<ul className="k-cl-pays">
				{data.map((d) => (
					<li key={d.id} className="k-cl-pay">
						<div className="k-cl-pay__in k-cl-pay__in--dep">
							<div className="k-cl-pay__who">
								<Link to="/clientas/$id" params={{ id: d.id }}>
									<b>{d.name}</b>
								</Link>
								<small>@{d.tiktokUser}</small>
							</div>
							<button
								type="button"
								className="k-btn k-btn--sm"
								data-open-deposit
								aria-haspopup="dialog"
								aria-label={`Cargar la seña de ${d.name}`}
								onClick={async (e) => {
									const button = e.currentTarget;
									// Starts from the seña Ajustes holds now.
									await Promise.allSettled([
										settings.refetch(),
										accounts.refetch(),
									]);
									setClient(d);
									setOpener(button);
									setOpen(true);
								}}
							>
								Cargar seña
							</button>
						</div>
					</li>
				))}
			</ul>
		);
	}

	return (
		<>
			<section className="k-cl-card" aria-labelledby="k-cl-pd">
				<div className="k-cl-card__h">
					<h2 id="k-cl-pd">Señas por cargar</h2>
					{data && data.length > 0 && (
						<span className="k-cl-cnt">{data.length}</span>
					)}
				</div>
				{body}
			</section>
			{client && (
				<MovementDialog
					kind="deposit"
					client={{ ...client, inFavor: 0 }}
					accounts={accounts.data ?? []}
					deposit={settings.data?.deposit ?? null}
					open={open}
					opener={opener}
					onClose={() => setOpen(false)}
					onDone={(message) => {
						setOpen(false);
						setToast(message);
						void queryClient.invalidateQueries({
							queryKey: ["pending-deposits"],
						});
						void queryClient.invalidateQueries({
							queryKey: ["pending-payments"],
						});
						void queryClient.invalidateQueries({ queryKey: ["clients"] });
						void queryClient.invalidateQueries({ queryKey: ["client"] });
					}}
				/>
			)}
			<Toast message={toast} />
		</>
	);
}

export function PendingScreen({ name }: { name: string }) {
	const queryClient = useQueryClient();
	const { data, isError, isPending, refetch } = useQuery({
		queryKey: ["pending-payments"],
		queryFn: () => getJson<PendingPayment[]>("/api/clients/pending-payments"),
	});
	const [leaving, setLeaving] = useState<string[]>([]);
	const [busy, setBusy] = useState<string[]>([]);
	const [toast, setToast] = useToast(4200);

	async function credit(p: PendingPayment) {
		if (busy.includes(p.id)) return;
		setBusy((b) => [...b, p.id]);
		const r = await post<{ error?: string }>(
			`/api/clients/movements/${p.id}/credit`,
			{},
		).catch(offline);
		setBusy((b) => b.filter((x) => x !== p.id));
		if (!r.ok) {
			setToast(requestError(r.status, r.data, CREDIT_ERROR));
			// A 409 means someone else already credited or voided it: show the truth.
			if (r.status === 409 || r.status === 404) void refetch();
			return;
		}
		setLeaving((l) => [...l, p.id]);
		setToast(`Pago de ${formatMoney(p.amount)} de ${p.clientName} acreditado.`);
		setTimeout(() => {
			queryClient.setQueryData<PendingPayment[]>(["pending-payments"], (list) =>
				list?.filter((x) => x.id !== p.id),
			);
			setLeaving((l) => l.filter((x) => x !== p.id));
		}, LEAVE_MS);
		void queryClient.invalidateQueries({ queryKey: ["clients"] });
		void queryClient.invalidateQueries({ queryKey: ["client"] });
	}

	let body: React.ReactNode = (
		<p className="k-empty" role="status">
			Cargando…
		</p>
	);
	if (isError) {
		body = (
			<div className="k-state">
				<p>No pudimos cargar los pagos.</p>
				<button type="button" className="k-btn" onClick={() => refetch()}>
					Probar de nuevo
				</button>
			</div>
		);
	} else if (data && data.length === 0) {
		body = (
			<div className="k-state">
				<span className="k-state__ic">
					<Icon>
						<path d="M5 12l5 5L20 7" />
					</Icon>
				</span>
				<p>No hay pagos por acreditar.</p>
				<small>Cuando registres uno, aparece acá para acreditarlo.</small>
			</div>
		);
	} else if (data) {
		body = (
			<ul className="k-cl-pays">
				{data.map((p) => (
					<Pay
						key={p.id}
						p={p}
						leaving={leaving.includes(p.id)}
						busy={busy.includes(p.id)}
						onCredit={() => void credit(p)}
					/>
				))}
			</ul>
		);
	}

	return (
		<div className="k-frame">
			<div className="k-app">
				<Rail name={name} current="pending" />
				<main className="k-main k-main--cl" aria-busy={isPending}>
					<div>
						<h1 className="k-cl-h1">Pendientes</h1>
						<p className="k-set__lead">
							Tildá cada pago cuando veas la plata en el banco y cargá las señas
							que faltan.
						</p>
					</div>
					<section className="k-cl-card" aria-labelledby="k-cl-pp">
						<div className="k-cl-card__h">
							<h2 id="k-cl-pp">Pagos por acreditar</h2>
							{data && data.length > 0 && (
								<span className="k-cl-cnt">{data.length}</span>
							)}
						</div>
						{body}
					</section>
					<DepositsSection />
				</main>
			</div>
			<Toast message={toast} />
		</div>
	);
}
