import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import {
	useEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import {
	type ArticleDetail,
	type Classified,
	type Color,
	classifiedMessage,
	formatDate,
	type Group,
	groupId,
	groupLabel,
	groupVariants,
	photoFileError,
	photoStatus,
	type Selection,
	type Size,
	shownGroup,
	uploadErrorMessage,
	type Variant,
} from "./article";
import {
	LocationDialog,
	PricesDialog,
	VariantPopover,
} from "./article-action-dialogs";
import { priceLabel, variantLabel } from "./article-actions";
import { ClassifyDialog, EntryDialog } from "./article-dialogs";
import { Rail } from "./articles";
import { Icon, pencil, shirt } from "./icon";
import { prepareImage } from "./photo";
import { formatMoney } from "./settings";

async function getJson<T>(url: string): Promise<T> {
	const res = await fetch(url);
	if (!res.ok) throw new Error(String(res.status));
	return res.json();
}

const camera = (
	<>
		<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
		<circle cx="12" cy="13" r="4" />
	</>
);

type Upload = { phase: "idle" | "preparing" | "uploading"; error?: string };

const NARROW = "(max-width: 899px)";
function useNarrow() {
	return useSyncExternalStore(
		(notify) => {
			const m = window.matchMedia(NARROW);
			m.addEventListener("change", notify);
			return () => m.removeEventListener("change", notify);
		},
		() => window.matchMedia(NARROW).matches,
	);
}

// The photo of the shown color; upload / replace live here. On wide screens it sits in the
// noche column, on narrow ones inline under the color header (only one is rendered).
function PhotoPanel({
	group,
	swatch,
	upload,
	onFile,
	inline,
}: {
	group?: Group;
	swatch: string;
	upload: Upload;
	onFile: (file: File) => void;
	inline?: boolean;
}) {
	const input = useRef<HTMLInputElement>(null);
	const busy = upload.phase !== "idle";
	const label = group ? groupLabel(group) : "";
	const status =
		upload.phase === "preparing"
			? "Achicando la foto…"
			: upload.phase === "uploading"
				? "Subiendo la foto…"
				: undefined;
	return (
		<section
			className={inline ? "k-sphoto k-sphoto--inline" : "k-sphoto"}
			aria-live="polite"
			aria-label={group ? `Foto de ${label}` : "Foto de la variante"}
		>
			{group ? (
				<div
					// A new key replays the crossfade when the group or its photo changes.
					key={`${group.id}|${group.photo}`}
					className={`k-pimg${group.photo ? "" : " k-pimg--no"}`}
					style={{ "--t": swatch } as React.CSSProperties}
				>
					{group.photo ? (
						<img src={group.photo} alt={`Foto de ${label}`} />
					) : (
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
					)}
					<div className="k-pcap">
						<span>
							<b>{group.color}</b>
							{upload.error ? (
								<small className="k-pcap__err" role="alert">
									{upload.error}
								</small>
							) : (
								<small role="status">{status ?? photoStatus(group)}</small>
							)}
						</span>
						<button
							type="button"
							className="k-btn k-btn--sm"
							disabled={busy}
							aria-label={`${group.photo ? "Cambiar" : "Subir"} foto de ${label}`}
							onClick={() => input.current?.click()}
						>
							<Icon>{camera}</Icon>
							{busy ? "Subiendo…" : group.photo ? "Cambiar foto" : "Subir foto"}
						</button>
					</div>
					<input
						ref={input}
						className="k-sr"
						type="file"
						accept="image/jpeg,image/png,image/webp"
						tabIndex={-1}
						aria-hidden="true"
						onChange={(e) => {
							const file = e.target.files?.[0];
							e.target.value = "";
							if (file) onFile(file);
						}}
					/>
				</div>
			) : (
				<div className="k-pimg k-pimg--none">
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
				</div>
			)}
		</section>
	);
}

function VariantList({
	groups,
	shown,
	swatchOf,
	editing,
	inlinePhoto,
	onSelect,
	onEdit,
}: {
	groups: Group[];
	shown?: Group;
	swatchOf: (color: string) => string;
	editing?: string;
	inlinePhoto?: React.ReactNode;
	onSelect: (selection: Selection) => void;
	onEdit: (variantId: string) => void;
}) {
	if (!groups.length)
		return (
			<p className="k-empty k-empty--list">
				Todavía no hay variantes. Cuando clasifiques mercadería van a aparecer
				acá, agrupadas por color.
			</p>
		);
	return (
		<section
			className="k-list"
			aria-label="Variantes: tocá una para ver su foto"
		>
			{groups.map((g) => (
				<fieldset
					key={g.id}
					className={`k-lg${g.id === shown?.id ? " k-lg--on" : ""}`}
				>
					<legend className="k-sr">{groupLabel(g)}</legend>
					<button
						type="button"
						className="k-gh"
						aria-pressed={g.id === shown?.id}
						aria-label={`Ver la foto de ${groupLabel(g)}`}
						onClick={() => onSelect({ groupId: g.id })}
					>
						<i style={{ background: swatchOf(g.color) }} />
						<span className="k-gn">
							<b>{g.color}</b>
							{g.description && <em>{g.description}</em>}
						</span>
						<span className="k-gt k-num" title="Total del color">
							{g.total}
						</span>
					</button>
					{g.id === shown?.id && inlinePhoto}
					<ul>
						{g.variants.map((v) => (
							<li
								className={`k-gv${v.quantity === 0 ? " k-gv--z" : ""}`}
								key={v.id}
							>
								<button
									type="button"
									className="k-gv__btn"
									aria-label={`${variantLabel(v)}: ${v.quantity} a la venta. Ver la foto de ${g.color}`}
									onClick={() => onSelect({ groupId: g.id })}
								>
									<span className="k-gv__sz">
										{v.size}
										<small>{v.sizeEquivalents.join(" · ")}</small>
									</span>
									<span className="k-gv__q">
										<b className="k-num">{v.quantity}</b>
										<small>
											{v.quantity === 0 ? "Sin unidades" : "a la venta"}
										</small>
									</span>
								</button>
								<button
									type="button"
									className="k-gv__pen"
									data-pencil={v.id}
									disabled={v.quantity === 0}
									title={
										v.quantity === 0
											? "No hay unidades para pasar al outlet"
											: "Pasar al outlet"
									}
									aria-haspopup="dialog"
									aria-expanded={editing === v.id}
									aria-label={`Pasar al outlet ${variantLabel(v)}: ahora ${v.quantity}`}
									onClick={(e) => {
										e.stopPropagation();
										onEdit(v.id);
									}}
								>
									<Icon>{pencil}</Icon>
								</button>
							</li>
						))}
					</ul>
				</fieldset>
			))}
		</section>
	);
}

export function ArticleScreen({ id, name }: { id: string; name: string }) {
	const queryClient = useQueryClient();
	const article = useQuery({
		queryKey: ["article", id],
		queryFn: () => getJson<ArticleDetail>(`/api/stock/articles/${id}`),
		retry: false,
	});
	const { data: sizes = [] } = useQuery({
		queryKey: ["sizes"],
		queryFn: () => getJson<Size[]>("/api/stock/sizes"),
		staleTime: Number.POSITIVE_INFINITY,
	});
	const { data: colors = [] } = useQuery({
		queryKey: ["colors"],
		queryFn: () => getJson<Color[]>("/api/stock/colors"),
	});
	const data = article.data;
	const groups = useMemo(
		() =>
			groupVariants(
				data?.variants ?? [],
				sizes.map((s) => s.name),
			),
		[data, sizes],
	);
	const [selection, setSelection] = useState<Selection>();
	const narrow = useNarrow();
	const selected = shownGroup(groups, selection);
	const swatchOf = (color: string) =>
		colors.find((c) => c.name === color)?.swatch ?? "var(--line)";

	const [upload, setUpload] = useState<Upload>({ phase: "idle" });
	const [toast, setToast] = useState("");
	useEffect(() => {
		if (!toast) return;
		const t = setTimeout(() => setToast(""), 3600);
		return () => clearTimeout(t);
	}, [toast]);
	const [dialog, setDialog] = useState<
		"classify" | "entry" | "location" | "prices" | null
	>(null);
	const [editId, setEditId] = useState<string>();
	const [opener, setOpener] = useState<HTMLElement | null>(null);
	const open = (which: NonNullable<typeof dialog>, button: HTMLElement) => {
		setOpener(button);
		setDialog(which);
	};
	const refresh = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: ["article", id] }),
			queryClient.invalidateQueries({ queryKey: ["articles"] }),
		]);

	// After a save: close, refresh the article and the list, tell the user.
	const saved = async (message: string) => {
		setDialog(null);
		await refresh();
		setToast(message);
	};

	async function sendPhoto(file: File) {
		const colorId = colors.find((c) => c.name === selected?.color)?.id;
		const typeError = photoFileError(file.type);
		if (typeError) return setUpload({ phase: "idle", error: typeError });
		if (!selected || !colorId)
			return setUpload({
				phase: "idle",
				error: "No pudimos subir la foto. Probá de nuevo.",
			});
		setUpload({ phase: "preparing" });
		let blob: Blob;
		try {
			blob = await prepareImage(file);
		} catch {
			return setUpload({
				phase: "idle",
				error: "No pudimos leer la foto. Probá con otra.",
			});
		}
		setUpload({ phase: "uploading" });
		const form = new FormData();
		form.set("colorId", colorId);
		form.set("description", selected.description);
		form.set("photo", blob, "photo.jpg");
		const res = await fetch(`/api/stock/articles/${id}/color-photos`, {
			method: "PUT",
			body: form,
		}).catch(() => undefined);
		if (!res?.ok) {
			const body = await res?.json().catch(() => ({}));
			return setUpload({
				phase: "idle",
				error: uploadErrorMessage(res?.status ?? 0, body?.error ?? ""),
			});
		}
		await refresh();
		setUpload({ phase: "idle" });
		setToast("Foto guardada.");
	}

	if (article.isError || !data)
		return (
			<div className="k-frame">
				<div className="k-app">
					<Rail name={name} />
					<main
						className="k-main k-main--article"
						aria-busy={article.isPending}
					>
						{article.isError ? (
							<div className="k-state">
								<p>
									{article.error.message === "404"
										? "No encontramos este artículo."
										: "No pudimos cargar el artículo."}
								</p>
								<Link to="/" search={{}} className="k-btn">
									Volver a la lista
								</Link>
							</div>
						) : (
							<p className="k-empty" role="status">
								Cargando…
							</p>
						)}
					</main>
				</div>
			</div>
		);

	const un = data.unsortedQuantity;
	const nothing = un < 1;
	const photo = (
		<PhotoPanel
			group={selected}
			swatch={selected ? swatchOf(selected.color) : "var(--line)"}
			upload={upload}
			onFile={sendPhoto}
			inline={narrow}
		/>
	);
	return (
		<div className="k-frame">
			<div className="k-app">
				<Rail name={name} />
				<main className="k-main k-main--article">
					<h1 className="k-sr">{data.name}</h1>
					<div className="k-ab">
						<section className="k-dcol" aria-labelledby="k-dcol-h">
							<div className="k-idrow">
								<Link
									to="/"
									search={{}}
									className="k-dlg__x k-back"
									aria-label="Volver a la lista de artículos"
								>
									<Icon>
										<path d="M19 12H5M12 19l-7-7 7-7" />
									</Icon>
								</Link>
								<span className="k-tag">{data.code}</span>
							</div>
							<h2 className="k-display" id="k-dcol-h" title={data.name}>
								{data.name}
							</h2>
							<p className="k-dmeta">
								<button
									type="button"
									className="k-locb"
									data-location
									aria-haspopup="dialog"
									aria-label={`Cambiar la ubicación: ahora ${data.location}`}
									onClick={(e) => open("location", e.currentTarget)}
								>
									<span>
										Ubicación <b>{data.location}</b>
									</span>
									<Icon>{pencil}</Icon>
								</button>
								<span aria-hidden="true"> · </span>
								Ingresó {formatDate(data.enteredOn)}
							</p>
							<button
								type="button"
								className="k-prb"
								data-prices
								aria-haspopup="dialog"
								aria-label={`Cambiar los precios: lista ${priceLabel(data.listPrice)}, outlet ${priceLabel(data.outletPrice)}`}
								onClick={(e) => open("prices", e.currentTarget)}
							>
								{(
									[
										["Lista", data.listPrice],
										["Outlet", data.outletPrice],
									] as const
								).map(([label, price]) => (
									<span key={label}>
										<small>{label}</small>
										{price === null ? (
											<span className="k-prb__none">Sin precio</span>
										) : (
											<b className="k-num">{formatMoney(price)}</b>
										)}
									</span>
								))}
								<Icon>{pencil}</Icon>
								<span className="k-prb__all">
									Mismo precio en todas las variantes
								</span>
							</button>
							<div className="k-dact">
								<button
									type="button"
									className="k-btn k-btn--brand"
									data-classify
									aria-haspopup="dialog"
									aria-disabled={nothing}
									aria-describedby={nothing ? "k-nothing" : undefined}
									onClick={(e) => !nothing && open("classify", e.currentTarget)}
								>
									Clasificar
								</button>
								<button
									type="button"
									className="k-btn k-btn--outline"
									data-entry
									aria-haspopup="dialog"
									onClick={(e) => open("entry", e.currentTarget)}
								>
									Cargar ingreso
								</button>
							</div>
							{!narrow && photo}
							<div className="k-kv">
								<div className="k-kv__m">
									<small>Sin clasificar</small>
									<b className="k-num">{un}</b>
								</div>
								<div>
									<small>A la venta</small>
									<b className="k-num">{data.stock}</b>
								</div>
								<div className="k-kv__r">
									<small>Outlet</small>
									<b className="k-num">{data.outletQuantity}</b>
								</div>
							</div>
							{nothing && (
								<p className="k-dcol__muted" id="k-nothing">
									No hay nada sin clasificar. Cargá un ingreso para poder
									clasificar.
								</p>
							)}
						</section>
						<VariantList
							groups={groups}
							shown={selected}
							swatchOf={swatchOf}
							editing={editId}
							inlinePhoto={narrow && selected ? photo : undefined}
							onEdit={setEditId}
							onSelect={(next) => {
								setSelection(next);
								// Another group, another upload: drop the old error.
								setUpload((u) => (u.phase === "idle" ? { phase: "idle" } : u));
							}}
						/>
					</div>
				</main>
			</div>
			<ClassifyDialog
				open={dialog === "classify"}
				opener={opener}
				article={data}
				sizes={sizes}
				colors={colors}
				onClose={() => setDialog(null)}
				onDone={async (r: Classified) => {
					setDialog(null);
					await refresh();
					if ("color" in r)
						setSelection({ groupId: groupId(r.color, r.description) });
					setToast(classifiedMessage(r));
				}}
			/>
			<EntryDialog
				open={dialog === "entry"}
				opener={opener}
				article={data}
				onClose={() => setDialog(null)}
				onDone={async (quantity) => {
					setDialog(null);
					await refresh();
					setToast(`Cargaste ${quantity} sin clasificar.`);
				}}
			/>
			<LocationDialog
				open={dialog === "location"}
				opener={opener}
				article={data}
				onClose={() => setDialog(null)}
				onDone={saved}
			/>
			<PricesDialog
				open={dialog === "prices"}
				opener={opener}
				article={data}
				onClose={() => setDialog(null)}
				onDone={saved}
			/>
			<VariantPopover
				article={data}
				variant={data.variants.find((v) => v.id === editId)}
				swatch={swatchOf(
					data.variants.find((v) => v.id === editId)?.color ?? "",
				)}
				onClose={() => setEditId(undefined)}
				onDone={(message) => {
					setEditId(undefined);
					void saved(message);
				}}
			/>
			<div className="k-toast" role="status">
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
