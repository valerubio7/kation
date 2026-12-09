import { afterAll, beforeAll, beforeEach, expect, test } from "bun:test";
import { existsSync, readdirSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";
import {
	restoreFetch,
	signInWithGoogle,
	stubGoogleToken,
} from "../../apps/api/test-auth";
import { nonLocalHost } from "../../shared/db/local";

const uploads = await mkdtemp(join(tmpdir(), "kation-uploads-"));
process.env.UPLOADS_DIR = uploads;
process.env.BETTER_AUTH_SECRET = "test-secret-for-kation-0123456789abcdef";
process.env.BETTER_AUTH_URL = "http://localhost:3100";
process.env.GOOGLE_CLIENT_ID = "test-client-id";
process.env.GOOGLE_CLIENT_SECRET = "test-client-secret";
const { app } = await import("../../apps/api/server");

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is not set");
if (nonLocalHost(url)) throw new Error("Tests only run on a local database.");
const sql = postgres(url);

// biome-ignore lint/suspicious/noExplicitAny: loose JSON in assertions
type Any = any;

const P = "ZT5";
const EMAIL = "photos-tester@example.com";
let cookie = "";

// Smallest headers the magic-byte check must accept.
const PNG = new Uint8Array([
	0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3,
]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const WEBP = new Uint8Array([
	0x52, 0x49, 0x46, 0x46, 4, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 9,
]);

const files = () => readdirSync(uploads);

async function clean() {
	await sql`delete from variants where article_id in (select id from articles where name like ${`${P}%`})`;
	await sql`delete from articles where name like ${`${P}%`}`;
	await sql`delete from sizes where name like ${`${P}%`}`;
	await sql`delete from colors where name like ${`${P}%`}`;
	await sql`delete from locations where name like ${`${P}%`}`;
	for (const f of files()) await rm(join(uploads, f), { force: true });
}

beforeAll(async () => {
	stubGoogleToken();
	await sql`delete from users where email = ${EMAIL}`;
	await sql`insert into users (name, email, email_verified) values ('Tester', ${EMAIL}, true)`;
	const res = await signInWithGoogle(app, {
		sub: "g-photos",
		email: EMAIL,
		email_verified: true,
		name: "Tester",
	});
	cookie = res.headers
		.getSetCookie()
		.map((x) => x.split(";")[0])
		.join("; ");
	await clean();
});
beforeEach(clean);
afterAll(async () => {
	await clean();
	await sql`delete from users where email = ${EMAIL}`;
	restoreFetch();
	await sql.end();
	await rm(uploads, { recursive: true, force: true });
});

async function json(method: string, path: string, body?: unknown) {
	const res = await app.request(`/api/stock${path}`, {
		method,
		headers: {
			cookie,
			...(body === undefined ? {} : { "content-type": "application/json" }),
		},
		body: body === undefined ? undefined : JSON.stringify(body),
	});
	return { status: res.status, body: (await res.json()) as Any };
}

async function form(
	method: string,
	path: string,
	fields: Record<string, string | Blob>,
	auth = true,
) {
	const fd = new FormData();
	for (const [k, v] of Object.entries(fields)) {
		if (typeof v === "string") fd.append(k, v);
		else fd.append(k, v, "x.png");
	}
	const res = await app.request(`/api/stock${path}`, {
		method,
		headers: auth ? { cookie } : {},
		body: fd,
	});
	return { status: res.status, body: (await res.json()) as Any };
}

const blob = (bytes: Uint8Array, type = "image/png") =>
	new Blob([bytes as BlobPart], { type });

async function setup() {
	const loc = (await json("POST", "/locations", { name: `${P}-loc` })).body;
	const m = (await json("POST", "/sizes", { name: `${P}M`, type: "letters" }))
		.body;
	const l = (await json("POST", "/sizes", { name: `${P}L`, type: "letters" }))
		.body;
	const red = (await json("POST", "/colors", { name: `${P}-red` })).body;
	const blue = (await json("POST", "/colors", { name: `${P}-blue` })).body;
	const art = (
		await json("POST", "/articles", {
			name: `${P} shirt`,
			sizeType: "letters",
			locationId: loc.id,
		})
	).body;
	await json("POST", `/articles/${art.id}/entries`, { quantity: 20 });
	for (const [size, color, description] of [
		[m, red, "stripes"],
		[l, red, "Stripes"],
		[m, red, ""],
		[m, blue, "stripes"],
	] as const)
		await json("POST", `/articles/${art.id}/classify`, {
			sizeId: size.id,
			colorId: color.id,
			description,
			quantity: 1,
		});
	return { art, red, blue };
}

const fileOf = (photoUrl: string) => photoUrl.split("/").pop() as string;

test("every new route needs a session", async () => {
	const id = "00000000-0000-4000-8000-000000000000";
	const calls: [string, string][] = [
		["PUT", `/articles/${id}/photo`],
		["DELETE", `/articles/${id}/photo`],
		["PUT", `/articles/${id}/color-photos`],
		["DELETE", `/articles/${id}/color-photos/${id}`],
		["GET", `/photos/${id}.png`],
	];
	for (const [method, path] of calls) {
		const res = await app.request(`/api/stock${path}`, { method });
		expect(res.status).toBe(401);
	}
});

test("article photo: upload, serve, replace, delete", async () => {
	const { art } = await setup();
	expect(art.photo).toBeNull();
	for (const [bytes, type, ext] of [
		[PNG, "image/png", "png"],
		[JPG, "image/jpeg", "jpg"],
		[WEBP, "image/webp", "webp"],
	] as const) {
		// The client content-type and name are ignored: only the bytes count.
		const up = await form("PUT", `/articles/${art.id}/photo`, {
			photo: blob(bytes, "application/octet-stream"),
		});
		expect(up.status).toBe(200);
		expect(up.body.id).toBe(art.id);
		expect(up.body.photo).toMatch(
			new RegExp(`^/api/stock/photos/[0-9a-f-]{36}\\.${ext}$`),
		);
		const name = fileOf(up.body.photo);
		expect(existsSync(join(uploads, name))).toBe(true);
		// Replacing deletes the previous file.
		expect(files()).toEqual([name]);
		const res = await app.request(up.body.photo, { headers: { cookie } });
		expect(res.status).toBe(200);
		expect(res.headers.get("content-type")).toBe(type);
		expect(res.headers.get("cache-control")).toBe(
			"private, max-age=31536000, immutable",
		);
		expect(new Uint8Array(await res.arrayBuffer())).toEqual(bytes);
		const detail = await json("GET", `/articles/${art.id}`);
		expect(detail.body.photo).toBe(up.body.photo);
	}
	const del = await json("DELETE", `/articles/${art.id}/photo`);
	expect(del.status).toBe(200);
	expect(del.body.photo).toBeNull();
	expect(files()).toEqual([]);
	// Idempotent.
	const again = await json("DELETE", `/articles/${art.id}/photo`);
	expect(again.status).toBe(200);
	expect(again.body.photo).toBeNull();
});

test("rejects bad uploads and writes nothing", async () => {
	const { art } = await setup();
	const text = await form("PUT", `/articles/${art.id}/photo`, {
		photo: new Blob(["not an image"], { type: "image/png" }),
	});
	expect(text.status).toBe(400);
	expect(text.body.error).toBe("Photo must be a JPG, PNG or WebP image");
	const big = new Uint8Array(10 * 1024 * 1024 + 1);
	big.set(PNG);
	const huge = await form("PUT", `/articles/${art.id}/photo`, {
		photo: blob(big),
	});
	expect(huge.status).toBe(413);
	expect(huge.body.error).toBe("Photo is larger than 10 MB");
	// Far over the limit: refused at the door, same answer.
	const way = await form("PUT", `/articles/${art.id}/photo`, {
		photo: blob(new Uint8Array(12 * 1024 * 1024)),
	});
	expect(way).toEqual({
		status: 413,
		body: { error: "Photo is larger than 10 MB" },
	});
	const missing = await form("PUT", `/articles/${art.id}/photo`, {});
	expect(missing.status).toBe(400);
	const notForm = await json("PUT", `/articles/${art.id}/photo`, {});
	expect(notForm.status).toBe(400);
	const unknown = await form(
		"PUT",
		"/articles/00000000-0000-4000-8000-000000000000/photo",
		{ photo: blob(PNG) },
	);
	expect(unknown.status).toBe(404);
	expect(unknown.body.error).toBe("Article not found");
	expect(files()).toEqual([]);
	expect((await json("GET", `/articles/${art.id}`)).body.photo).toBeNull();
});

test("color photos: upsert, variants, detail, delete", async () => {
	const { art, red, blue } = await setup();
	const put = (colorId: string, description: string, bytes = PNG) =>
		form("PUT", `/articles/${art.id}/color-photos`, {
			colorId,
			description,
			photo: blob(bytes),
		});
	const first = await put(red.id, "stripes");
	expect(first.status).toBe(200);
	expect(first.body.colorPhotos).toHaveLength(1);
	expect(files()).toHaveLength(1);
	// Same color + description up to case and spaces: replaced, not duplicated.
	const second = await put(red.id, "  STRIPES ", JPG);
	expect(second.status).toBe(200);
	expect(second.body.colorPhotos).toHaveLength(1);
	expect(second.body.colorPhotos[0].photo).toMatch(/\.jpg$/);
	expect(files()).toHaveLength(1);
	// No description is its own photo.
	const none = await form("PUT", `/articles/${art.id}/color-photos`, {
		colorId: red.id,
		photo: blob(WEBP),
	});
	expect(none.body.colorPhotos).toHaveLength(2);
	expect(files()).toHaveLength(2);

	const detail = (await json("GET", `/articles/${art.id}`)).body;
	const stripes = detail.colorPhotos.find(
		(p: Any) => p.description === "stripes",
	);
	expect(stripes).toEqual({
		id: expect.any(String),
		color: `${P}-red`,
		description: "stripes",
		photo: expect.stringMatching(/^\/api\/stock\/photos\/.+\.jpg$/),
	});
	const plain = detail.colorPhotos.find((p: Any) => p.description === "");
	for (const r of detail.variants) {
		const expected =
			r.color === `${P}-red` && r.description.toLowerCase() === "stripes"
				? stripes.photo
				: r.color === `${P}-red` && r.description === ""
					? plain.photo
					: null;
		expect(r.photo).toBe(expected);
	}
	// Both sizes of red + stripes share the photo.
	expect(
		detail.variants.filter((r: Any) => r.photo === stripes.photo),
	).toHaveLength(2);

	const unknownColor = await put("00000000-0000-4000-8000-000000000000", "");
	expect(unknownColor.status).toBe(404);
	expect(unknownColor.body.error).toBe("Color not found");
	const bad = await form("PUT", `/articles/${art.id}/color-photos`, {
		colorId: blue.id,
		photo: new Blob(["nope"]),
	});
	expect(bad.status).toBe(400);
	const noColor = await form("PUT", `/articles/${art.id}/color-photos`, {
		photo: blob(PNG),
	});
	expect(noColor.status).toBe(400);
	expect(files()).toHaveLength(2);

	const del = await json(
		"DELETE",
		`/articles/${art.id}/color-photos/${stripes.id}`,
	);
	expect(del.status).toBe(200);
	expect(del.body.colorPhotos).toHaveLength(1);
	expect(files()).toHaveLength(1);
	expect(existsSync(join(uploads, fileOf(stripes.photo)))).toBe(false);
	const gone = await json(
		"DELETE",
		`/articles/${art.id}/color-photos/${stripes.id}`,
	);
	expect(gone.status).toBe(404);
});

test("photo file names are strictly checked", async () => {
	const ok = "00000000-0000-4000-8000-000000000000";
	for (const name of [
		`${ok}.gif`,
		"..%2F..%2Fetc%2Fpasswd",
		"%2e%2e%2f%2e%2e%2fpackage.json",
		"..",
		"x.png",
		`${ok}.png/..`,
		`${ok}.PNG`,
	]) {
		const res = await app.request(`/api/stock/photos/${name}`, {
			headers: { cookie },
		});
		expect(res.status).toBe(404);
	}
	// Well-formed but missing.
	const res = await app.request(`/api/stock/photos/${ok}.png`, {
		headers: { cookie },
	});
	expect(res.status).toBe(404);
});
