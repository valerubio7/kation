import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { authClient } from "./auth";
import { Icon } from "./icon";
import { NewArticleDialog } from "./new-article-dialog";
import { articleToOpen } from "./search";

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
		return (
			<span className="k-dots__none" role="img" aria-label="Sin colores">
				—
			</span>
		);
	const extra = colors.length - MAX_DOTS;
	return (
		<ul className="k-dots" aria-label="Colores">
			{colors.slice(0, MAX_DOTS).map((c) => (
				<li
					key={c.name}
					className="k-dot"
					role="img"
					aria-label={c.name}
					title={c.name}
					style={{ background: c.swatch }}
				/>
			))}
			{extra > 0 && (
				<li className="k-dots__more" aria-label={`y ${extra} más`}>
					+{extra}
				</li>
			)}
		</ul>
	);
}

function Item({ a }: { a: Article }) {
	return (
		<li className="k-item">
			<span className="k-item__photo">
				{a.photo ? (
					<img className="k-thumb" src={a.photo} alt="" loading="lazy" />
				) : (
					<span
						className="k-thumb k-thumb--none"
						role="img"
						aria-label="Sin foto"
					>
						<Icon>
							<path d="M4 8h3l2-3h6l2 3h3v11H4z" />
							<circle cx="12" cy="13" r="3.5" />
						</Icon>
					</span>
				)}
			</span>
			<span className="k-item__code k-num">{a.code}</span>
			<span className="k-item__name">
				<Link
					to="/articulos/$id"
					params={{ id: a.id }}
					className="k-item__link"
				>
					{a.name}
				</Link>
			</span>
			<Dots colors={a.colors} />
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
				onClick={() => setOpen(!open)}
			>
				<span className="k-user__av" aria-hidden="true">
					{name.charAt(0).toUpperCase()}
				</span>
				<span className="k-user__name">{name}</span>
				<svg
					className="k-user__chev"
					viewBox="0 0 24 24"
					fill="none"
					stroke="currentColor"
					strokeWidth="2.2"
					strokeLinecap="round"
					strokeLinejoin="round"
					aria-hidden="true"
				>
					<path d="m6 9 6 6 6-6" />
				</svg>
			</button>
			{open && (
				<div className="k-menu" role="menu" aria-label="Cuenta">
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

function TopBar({ name, q }: { name: string; q: string }) {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [text, setText] = useState(q);
	// Follow the URL when it changes elsewhere (e.g. "Ver todos").
	useEffect(() => setText(q), [q]);
	return (
		<header className="k-bar">
			<Link
				to="/"
				search={{}}
				className="k-bar__brand"
				aria-label="Kation, inicio"
			>
				<img className="k-bar__logo" src="/kation-logo.svg" alt="Kation" />
			</Link>
			<search className="k-search-wrap">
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
					<input
						type="search"
						aria-label="Buscar por código o nombre"
						placeholder="Buscá por código o nombre"
						value={text}
						onChange={(e) => {
							setText(e.target.value);
							const v = e.target.value.trim();
							void navigate({
								to: "/",
								search: v ? { q: v } : {},
								replace: true,
							});
						}}
					/>
					<Icon>
						<circle cx="11" cy="11" r="7" />
						<path d="m20 20-3.5-3.5" />
					</Icon>
				</form>
			</search>
			<UserMenu name={name} />
		</header>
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
		<div className="k-seg" role="group" aria-label="Vista">
			<button
				type="button"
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
		className="k-btn k-btn--primary k-btn--row"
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

const AllArticles = () => (
	<Link to="/" search={{}} className="k-btn k-btn--ghost k-btn--row">
		Ver todos los artículos
	</Link>
);

function Scroller({
	children,
	resetKey,
}: {
	children: React.ReactNode;
	resetKey: string;
}) {
	const el = useRef<HTMLDivElement>(null);
	const [scrolled, setScrolled] = useState(false);
	const [more, setMore] = useState(false);
	// Back to the top and re-measured when the content or the view changes.
	// biome-ignore lint/correctness/useExhaustiveDependencies: resetKey is the trigger
	useEffect(() => {
		const s = el.current;
		if (!s) return;
		const measure = () => {
			setScrolled(s.scrollTop > 0);
			setMore(s.scrollTop + s.clientHeight < s.scrollHeight - 1);
		};
		s.scrollTop = 0;
		measure();
		s.addEventListener("scroll", measure);
		window.addEventListener("resize", measure);
		return () => {
			s.removeEventListener("scroll", measure);
			window.removeEventListener("resize", measure);
		};
	}, [resetKey]);
	return (
		<section
			aria-label="Lista de artículos"
			className="k-scrollwrap"
			data-scrolled={scrolled}
			data-more={more}
		>
			<div ref={el} className="k-scroll">
				{children}
			</div>
		</section>
	);
}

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
				<button
					type="button"
					className="k-btn k-btn--ghost k-btn--row"
					onClick={() => refetch()}
				>
					Probar de nuevo
				</button>
			</div>
		);
	} else if (data && data.length === 0) {
		body = (
			<div className="k-state">
				<p>
					{q ? `No encontramos nada para “${q}”.` : "Todavía no hay artículos."}
				</p>
				<div className="k-state__acts">
					<NewArticle onOpen={openDialog} />
				</div>
			</div>
		);
	} else if (data) {
		body = (
			<>
				<div className="k-head">
					<p className="k-count">
						{data.length} {data.length === 1 ? "artículo" : "artículos"}
					</p>
					<div className="k-head__acts">
						{q && <AllArticles />}
						<ViewSwitch view={view} onChange={change} />
						<NewArticle onOpen={openDialog} />
					</div>
				</div>
				<Scroller resetKey={`${view}|${q}|${data.length}`}>
					<ul className="k-items">
						{data.map((a) => (
							<Item key={a.id} a={a} />
						))}
					</ul>
				</Scroller>
			</>
		);
	}

	return (
		<div className="k-app" data-view={view}>
			<TopBar name={name} q={q} />
			<main className="k-main" aria-busy={isPending}>
				<h1 className="k-sr">{q ? `Resultados para “${q}”` : "Artículos"}</h1>
				{body}
			</main>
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

// TEMPORARY: stand-in until the article screens are designed.
export function PlaceholderScreen() {
	return (
		<main className="k-screen">
			<p className="k-screen__line">Esta pantalla todavía no está diseñada.</p>
			<Link to="/" className="k-btn k-btn--ghost">
				Volver
			</Link>
		</main>
	);
}
