import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
	type ArticleDetail,
	type Classified,
	type Color,
	classifiedMessage,
	equivalentsText,
	formatDate,
	type Group,
	groupId,
	groupLabel,
	groupVariants,
	photoFileError,
	type Size,
	uploadErrorMessage,
} from "./article";
import { ClassifyDialog, EntryDialog } from "./article-dialogs";
import { Rail } from "./articles";
import { Icon, shirt } from "./icon";
import { prepareImage } from "./photo";
import { tintFor } from "./tint";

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

function PhotoBlock({
	article,
	group,
	swatch,
	upload,
	onFile,
}: {
	article: ArticleDetail;
	group?: Group;
	swatch: string;
	upload: Upload;
	onFile: (file: File) => void;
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
			className="k-ph"
			style={{ background: tintFor(article.code) }}
			aria-labelledby="k-ph-h"
		>
			<h2 className="k-sr" id="k-ph-h">
				Foto de la variante elegida
			</h2>
			<Link
				to="/"
				search={{}}
				className="k-dlg__x k-ph__back"
				aria-label="Volver a la lista de artículos"
			>
				<Icon>
					<path d="M19 12H5M12 19l-7-7 7-7" />
				</Icon>
			</Link>
			<div className="k-pbig" aria-live="polite">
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
									<small role="status">
										{status ??
											(group.description
												? `“${group.description}”`
												: group.photo
													? "Con foto"
													: "Sin foto")}
									</small>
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
								{busy
									? "Subiendo…"
									: group.photo
										? "Cambiar foto"
										: "Subir foto"}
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
			</div>
		</section>
	);
}

function Groups({
	groups,
	selected,
	swatchOf,
	onSelect,
}: {
	groups: Group[];
	selected?: Group;
	swatchOf: (color: string) => string;
	onSelect: (id: string) => void;
}) {
	if (!groups.length)
		return (
			<p className="k-empty">
				Todavía no hay variantes. Cuando clasifiques mercadería van a aparecer
				acá, agrupadas por color.
			</p>
		);
	return (
		<div className="k-groups">
			{groups.map((g) => {
				const on = g.id === selected?.id;
				return (
					<button
						type="button"
						key={g.id}
						className="k-gr"
						aria-pressed={on}
						onClick={() => onSelect(g.id)}
					>
						<span className="k-gh">
							<i style={{ background: swatchOf(g.color) }} />
							<span className="k-gn">
								{g.color}
								{g.description && <small>“{g.description}”</small>}
							</span>
						</span>
						{g.variants.map((v) => (
							<span className="k-gv" key={v.id}>
								<span className="k-gv__sz">
									{v.size}
									<span>{equivalentsText(v.sizeEquivalents)}</span>
								</span>
								<span className="k-gv__q k-num">{v.quantity}</span>
							</span>
						))}
					</button>
				);
			})}
		</div>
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
	const [selectedId, setSelectedId] = useState("");
	const selected = groups.find((g) => g.id === selectedId) ?? groups[0];
	const swatchOf = (color: string) =>
		colors.find((c) => c.name === color)?.swatch ?? "var(--line)";

	const [upload, setUpload] = useState<Upload>({ phase: "idle" });
	const [toast, setToast] = useState("");
	useEffect(() => {
		if (!toast) return;
		const t = setTimeout(() => setToast(""), 3600);
		return () => clearTimeout(t);
	}, [toast]);
	const [dialog, setDialog] = useState<"classify" | "entry" | null>(null);
	const [opener, setOpener] = useState<HTMLElement | null>(null);
	const open = (which: "classify" | "entry", button: HTMLElement) => {
		setOpener(button);
		setDialog(which);
	};
	const refresh = () =>
		Promise.all([
			queryClient.invalidateQueries({ queryKey: ["article", id] }),
			queryClient.invalidateQueries({ queryKey: ["articles"] }),
		]);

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
	return (
		<div className="k-frame">
			<div className="k-app">
				<Rail name={name} />
				<main className="k-main k-main--article">
					<h1 className="k-sr">{data.name}</h1>
					<div className="k-ab">
						<PhotoBlock
							article={data}
							group={selected}
							swatch={selected ? swatchOf(selected.color) : "var(--line)"}
							upload={upload}
							onFile={sendPhoto}
						/>
						<section className="k-dcol" aria-labelledby="k-dcol-h">
							<span className="k-tag">{data.code}</span>
							<h2 className="k-display" id="k-dcol-h">
								{data.name}
							</h2>
							<p className="k-dmeta">
								Ubicación {data.location} · Ingresó {formatDate(data.enteredOn)}
							</p>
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
							<p className="k-vt">
								Variantes
								<small>
									{data.variants.length}{" "}
									{data.variants.length === 1 ? "variante" : "variantes"}
								</small>
							</p>
							<Groups
								groups={groups}
								selected={selected}
								swatchOf={swatchOf}
								onSelect={(g) => {
									setSelectedId(g);
									// Another group, another upload: drop the old error.
									setUpload((u) =>
										u.phase === "idle" ? { phase: "idle" } : u,
									);
								}}
							/>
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
						</section>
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
					if ("color" in r) setSelectedId(groupId(r.color, r.description));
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
