import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { authClient } from "./auth";
import { Icon, shirt } from "./icon";
import { NewArticleDialog } from "./new-article-dialog";
import { articleToOpen } from "./search";
import { tintFor } from "./tint";

type Article = {
	id: string;
	code: string;
	name: string;
	photo: string | null;
	colors: { name: string; swatch: string }[];
};
type View = "grid" | "list";

const MAX_DOTS = 5;
const VIEW_KEY = "articlesView";

async function fetchArticles(q: string): Promise<Article[]> {
	const res = await fetch(
		`/api/stock/articles?${new URLSearchParams(q ? { q } : {})}`,
	);
	if (!res.ok) throw new Error(String(res.status));
	return res.json();
}

function Dots({ colors }: { colors: Article["colors"] }) {
	if (!colors.length)
		return <span className="k-dots__none">Sin colores aún</span>;
	const extra = colors.length - MAX_DOTS;
	return (
		<span
			className="k-dots"
			role="img"
			aria-label={`Colores: ${colors.map((c) => c.name).join(", ")}`}
		>
			{colors.slice(0, MAX_DOTS).map((c) => (
				<i key={c.name} style={{ background: c.swatch }} />
			))}
			{extra > 0 && <b>+{extra}</b>}
		</span>
	);
}

// No categories exist, so every article without a photo shows the same garment.
function Thumb({ a }: { a: Article }) {
	return a.photo ? (
		<img className="k-thumb" src={a.photo} alt="" loading="lazy" />
	) : (
		<span
			className="k-thumb"
			role="img"
			aria-label="Sin foto"
			style={{ background: tintFor(a.code) }}
		>
			<svg
				viewBox="0 0 24 24"
				fill="none"
				stroke="currentColor"
				strokeWidth="1.8"
				strokeLinecap="round"
				strokeLinejoin="round"
				aria-hidden="true"
			>
				{shirt}
			</svg>
		</span>
	);
}

function Item({ a }: { a: Article }) {
	return (
		<li>
			<Link to="/articulos/$id" params={{ id: a.id }} className="k-item">
				<Thumb a={a} />
				<span className="k-item__meta">
					<span className="k-item__code">{a.code}</span>
					<span className="k-item__name">{a.name}</span>
				</span>
				<Dots colors={a.colors} />
				<Icon>
					<path d="M9 18l6-6-6-6" />
				</Icon>
			</Link>
		</li>
	);
}

function UserMenu({ name }: { name: string }) {
	const [open, setOpen] = useState(false);
	const button = useRef<HTMLButtonElement>(null);
	const navigate = useNavigate();
	useEffect(() => {
		if (!open) return;
		const close = (e: KeyboardEvent) => {
			if (e.code !== "Escape") return;
			setOpen(false);
			button.current?.focus();
		};
		document.addEventListener("keydown", close);
		return () => document.removeEventListener("keydown", close);
	}, [open]);
	return (
		<div className="k-user">
			<button
				ref={button}
				type="button"
				className="k-user__btn"
				aria-haspopup="menu"
				aria-expanded={open}
				aria-label={`Cuenta de ${name}`}
				onClick={() => setOpen(!open)}
			>
				{name.charAt(0).toUpperCase()}
			</button>
			{open && (
				<div className="k-menu" role="menu" aria-label="Cuenta">
					<p className="k-menu__name">{name}</p>
					<button
						type="button"
						role="menuitem"
						className="k-menu__item"
						onClick={async () => {
							await authClient.signOut();
							await navigate({ to: "/sign-in" });
						}}
					>
						<Icon>
							<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
							<path d="m16 17 5-5-5-5" />
							<path d="M21 12H9" />
						</Icon>
						<span>Salir</span>
					</button>
				</div>
			)}
		</div>
	);
}

export function Rail({
	name,
	current = "articles",
}: {
	name: string;
	current?: "articles" | "clients" | "pending" | "settings";
}) {
	return (
		<aside className="k-side">
			<Link
				to="/"
				search={{}}
				className="k-side__mark"
				aria-label="Kation, inicio"
			>
				<img src="/kation-mark.svg" alt="" width="40" height="40" />
			</Link>
			<Link
				to="/"
				search={{}}
				className="k-nav"
				aria-current={current === "articles" ? "page" : undefined}
				aria-label="Artículos"
				data-tip="Artículos"
			>
				<Icon>
					<path d="M21 8l-9-5-9 5v8l9 5 9-5z" />
					<path d="M3 8l9 5 9-5M12 13v8" />
				</Icon>
			</Link>
			<Link
				to="/clientas"
				className="k-nav"
				aria-current={current === "clients" ? "page" : undefined}
				aria-label="Clientas"
				data-tip="Clientas"
			>
				<Icon>
					<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
					<circle cx="9" cy="7" r="4" />
					<path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
				</Icon>
			</Link>
			<Link
				to="/pendientes"
				className="k-nav"
				aria-current={current === "pending" ? "page" : undefined}
				aria-label="Pendientes"
				data-tip="Pendientes"
			>
				<Icon>
					<circle cx="12" cy="12" r="9" />
					<path d="M12 7v5l3 2" />
				</Icon>
			</Link>
			<span className="k-side__sp" />
			<Link
				to="/ajustes"
				className="k-nav"
				aria-current={current === "settings" ? "page" : undefined}
				aria-label="Ajustes"
				data-tip="Ajustes"
			>
				<Icon>
					<path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" />
					<circle cx="15" cy="6" r="2" />
					<circle cx="9" cy="12" r="2" />
					<circle cx="17" cy="18" r="2" />
				</Icon>
			</Link>
			<UserMenu name={name} />
		</aside>
	);
}

function Toolbar({
	q,
	view,
	onView,
	onOpen,
	showActions,
}: {
	q: string;
	view: View;
	onView: (v: View) => void;
	onOpen: (button: HTMLElement) => void;
	showActions: boolean;
}) {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [text, setText] = useState(q);
	const form = (
		<form
			className="k-search"
			onSubmit={async (e) => {
				e.preventDefault();
				const v = text.trim();
				if (!v) return;
				const results = await queryClient.fetchQuery({
					queryKey: ["articles", v],
					queryFn: () => fetchArticles(v),
				});
				const id = articleToOpen(results, v);
				if (id) void navigate({ to: "/articulos/$id", params: { id } });
			}}
		>
			<Icon>
				<circle cx="11" cy="11" r="7" />
				<path d="M21 21l-4.3-4.3" />
			</Icon>
			<input
				type="search"
				aria-label="Buscar artículos por código o nombre"
				placeholder="Buscar por código o nombre"
				autoComplete="off"
				value={text}
				onChange={(e) => {
					setText(e.target.value);
					const v = e.target.value.trim();
					void navigate({ to: "/", search: v ? { q: v } : {}, replace: true });
				}}
			/>
		</form>
	);
	return (
		<div className="k-bar">
			<search className="k-search-wrap">{form}</search>
			{showActions && <ViewSwitch view={view} onChange={onView} />}
			{showActions && <NewArticle onOpen={onOpen} />}
		</div>
	);
}

function ViewSwitch({
	view,
	onChange,
}: {
	view: View;
	onChange: (v: View) => void;
}) {
	return (
		// biome-ignore lint/a11y/useSemanticElements: a fieldset brings its own border and legend
		<div className="k-views" role="group" aria-label="Vista">
			<button
				type="button"
				className="k-f"
				aria-pressed={view === "grid"}
				onClick={() => onChange("grid")}
			>
				<Icon>
					<rect x="3" y="3" width="7" height="7" rx="1.5" />
					<rect x="14" y="3" width="7" height="7" rx="1.5" />
					<rect x="3" y="14" width="7" height="7" rx="1.5" />
					<rect x="14" y="14" width="7" height="7" rx="1.5" />
				</Icon>
				<span>Grilla</span>
			</button>
			<button
				type="button"
				className="k-f"
				aria-pressed={view === "list"}
				onClick={() => onChange("list")}
			>
				<Icon>
					<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
				</Icon>
				<span>Lista</span>
			</button>
		</div>
	);
}

const NewArticle = ({ onOpen }: { onOpen: (button: HTMLElement) => void }) => (
	<button
		type="button"
		className="k-btn k-btn--sm k-btn--push"
		data-new-article
		aria-haspopup="dialog"
		onClick={(e) => onOpen(e.currentTarget)}
	>
		<Icon>
			<path d="M12 5v14M5 12h14" />
		</Icon>
		<span>Nuevo artículo</span>
	</button>
);

export function ArticlesScreen({ name, q }: { name: string; q: string }) {
	const [view, setView] = useState<View>(() =>
		localStorage.getItem(VIEW_KEY) === "list" ? "list" : "grid",
	);
	const { data, isError, isPending, refetch } = useQuery({
		queryKey: ["articles", q],
		queryFn: () => fetchArticles(q),
		placeholderData: (previous) => previous,
	});
	const change = (v: View) => {
		localStorage.setItem(VIEW_KEY, v);
		setView(v);
	};

	const [opener, setOpener] = useState<HTMLElement | null>(null);
	const [open, setOpen] = useState(false);
	const [toast, setToast] = useState("");
	const openDialog = (button: HTMLElement) => {
		setOpener(button);
		setOpen(true);
	};
	useEffect(() => {
		if (!toast) return;
		const t = setTimeout(() => setToast(""), 3600);
		return () => clearTimeout(t);
	}, [toast]);

	let body: React.ReactNode = null;
	if (isError) {
		body = (
			<div className="k-state">
				<p>No pudimos cargar los artículos.</p>
				<button type="button" className="k-btn" onClick={() => refetch()}>
					Probar de nuevo
				</button>
			</div>
		);
	} else if (data && data.length === 0) {
		body = (
			<div className="k-state">
				<span className="k-state__ic">
					<Icon>{shirt}</Icon>
				</span>
				<p>
					{q ? `No encontramos nada para “${q}”.` : "Todavía no hay artículos."}
				</p>
				<NewArticle onOpen={openDialog} />
			</div>
		);
	} else if (data) {
		body = (
			<ul className="k-items">
				{data.map((a) => (
					<Item key={a.id} a={a} />
				))}
			</ul>
		);
	}

	const empty = !isError && data?.length === 0;
	return (
		<div className="k-frame" data-view={view}>
			<div className="k-app">
				<Rail name={name} />
				<main className="k-main" aria-busy={isPending}>
					<h1 className="k-sr">Artículos</h1>
					<p className="k-sr" aria-live="polite">
						{data
							? `${data.length} ${data.length === 1 ? "artículo" : "artículos"}`
							: ""}
					</p>
					<Toolbar
						q={q}
						view={view}
						onView={change}
						onOpen={openDialog}
						showActions={!empty}
					/>
					<section aria-label="Lista de artículos" className="k-stage">
						{body}
					</section>
				</main>
			</div>
			<NewArticleDialog
				open={open}
				opener={opener}
				onClose={() => setOpen(false)}
				onCreated={(code) => {
					setOpen(false);
					setToast(`Artículo ${code} creado.`);
				}}
			/>
			<div className="k-toast" role="status" data-on={!!toast}>
				{toast && (
					<>
						<Icon>
							<path d="M20 6 9 17l-5-5" />
						</Icon>
						<span>{toast}</span>
					</>
				)}
			</div>
		</div>
	);
}
