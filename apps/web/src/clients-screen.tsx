// Clientas list in the style of Artículos' "Lista" (S50): same toolbar, same
// rows. Search, filters and the cuenta of each clienta.
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Rail } from "./articles";
import {
	balanceView,
	type Client,
	FILTERS,
	type Filter,
	formatPhone,
	initialOf,
} from "./clients";
import { getJson } from "./form";
import { Icon } from "./icon";
import { NewClientDialog } from "./new-client-dialog";
import { formatMoney } from "./settings";
import { tintFor } from "./tint";
import { Toast, useToast } from "./toast";

function Row({ c }: { c: Client }) {
	const b = balanceView(c.balance);
	return (
		<li>
			<Link
				to="/clientas/$id"
				params={{ id: c.id }}
				className="k-item k-item--cl"
			>
				<span
					className="k-thumb k-thumb--cl"
					style={{ background: tintFor(c.id) }}
					aria-hidden="true"
				>
					{initialOf(c.name)}
				</span>
				<span className="k-item__meta">
					<span className="k-item__code">
						{formatPhone(c.phone)} · @{c.tiktokUser}
					</span>
					<span className="k-item__name">{c.name}</span>
				</span>
				<span className="k-item__bal" data-tone={b.tone}>
					<small>{b.label}</small>
					{formatMoney(b.amount)}
				</span>
				<Icon>
					<path d="M9 18l6-6-6-6" />
				</Icon>
			</Link>
		</li>
	);
}

export function ClientsScreen({ name }: { name: string }) {
	const queryClient = useQueryClient();
	const [text, setText] = useState("");
	const [search, setSearch] = useState("");
	const [filter, setFilter] = useState<Filter>("all");
	// The server filters; typing waits a moment before asking.
	useEffect(() => {
		const t = setTimeout(() => setSearch(text.trim()), 200);
		return () => clearTimeout(t);
	}, [text]);
	const { data, isError, isPending, refetch } = useQuery({
		queryKey: ["clients", search, filter],
		queryFn: () =>
			getJson<Client[]>(
				`/api/clients?${new URLSearchParams({ search, filter })}`,
			),
		placeholderData: (previous) => previous,
	});
	const [opener, setOpener] = useState<HTMLElement | null>(null);
	const [open, setOpen] = useState(false);
	const [toast, setToast] = useToast();
	const openDialog = (button: HTMLElement) => {
		setOpener(button);
		setOpen(true);
	};

	const newClient = (
		<button
			type="button"
			className="k-btn k-btn--sm k-btn--push"
			data-new-client
			aria-haspopup="dialog"
			onClick={(e) => openDialog(e.currentTarget)}
		>
			<Icon>
				<path d="M12 5v14M5 12h14" />
			</Icon>
			Nueva clienta
		</button>
	);
	const none = data?.length === 0;
	const everyone = none && !search && filter === "all";
	let body: React.ReactNode = null;
	if (isError) {
		body = (
			<div className="k-state">
				<p>No pudimos cargar las clientas.</p>
				<button type="button" className="k-btn" onClick={() => refetch()}>
					Probar de nuevo
				</button>
			</div>
		);
	} else if (everyone) {
		body = (
			<div className="k-state">
				<span className="k-state__ic">
					<Icon>
						<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
						<circle cx="9" cy="7" r="4" />
					</Icon>
				</span>
				<p>Todavía no hay clientas.</p>
				{newClient}
			</div>
		);
	} else if (none) {
		body = (
			<div className="k-state">
				<p>No hay ninguna clienta con eso.</p>
			</div>
		);
	} else if (data) {
		body = (
			<ul className="k-items">
				{data.map((c) => (
					<Row key={c.id} c={c} />
				))}
			</ul>
		);
	}

	return (
		<div className="k-frame" data-view="list" data-section="clients">
			<div className="k-app">
				<Rail name={name} current="clients" />
				<main className="k-main" aria-busy={isPending}>
					<h1 className="k-sr">Clientas</h1>
					<p className="k-sr" aria-live="polite">
						{data
							? `${data.length} ${data.length === 1 ? "clienta" : "clientas"}`
							: ""}
					</p>
					<div className="k-bar k-bar--cl">
						<search className="k-search-wrap">
							<div className="k-search">
								<Icon>
									<circle cx="11" cy="11" r="7" />
									<path d="M21 21l-4.3-4.3" />
								</Icon>
								<input
									type="search"
									aria-label="Buscar clienta por nombre, teléfono o usuario de TikTok"
									placeholder="Buscá una clienta por nombre, teléfono o @usuario"
									autoComplete="off"
									value={text}
									onChange={(e) => setText(e.target.value)}
								/>
							</div>
						</search>
						{!everyone && (
							<>
								{/* biome-ignore lint/a11y/useSemanticElements: a fieldset brings its own border and legend */}
								<div className="k-views" role="group" aria-label="Filtrar">
									{FILTERS.map((f) => (
										<button
											key={f.value}
											type="button"
											className="k-f"
											aria-pressed={filter === f.value}
											onClick={() => setFilter(f.value)}
										>
											{f.label}
										</button>
									))}
								</div>
								{newClient}
							</>
						)}
					</div>
					<section aria-label="Lista de clientas" className="k-stage">
						{body}
					</section>
				</main>
			</div>
			<NewClientDialog
				open={open}
				opener={opener}
				onClose={() => setOpen(false)}
				onDone={(message) => {
					setOpen(false);
					setToast(message);
					void queryClient.invalidateQueries({ queryKey: ["clients"] });
					void queryClient.invalidateQueries({
						queryKey: ["pending-deposits"],
					});
				}}
			/>
			<Toast message={toast} />
		</div>
	);
}
