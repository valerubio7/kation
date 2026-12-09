// Test helper: sign in through the real Better Auth flow; only Google's token
// endpoint is stubbed.
type Requester = { request: (input: string, init?: RequestInit) => unknown };

const b64 = (o: unknown) =>
	Buffer.from(JSON.stringify(o)).toString("base64url");
let claims: Record<string, unknown> = {};
const realFetch = globalThis.fetch;

export function stubGoogleToken() {
	globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url =
			typeof input === "string"
				? input
				: input instanceof URL
					? input.href
					: input.url;
		if (url === "https://oauth2.googleapis.com/token")
			return Response.json({
				access_token: "a",
				token_type: "Bearer",
				expires_in: 3600,
				id_token: `${b64({ alg: "none" })}.${b64(claims)}.`,
			});
		return realFetch(input, init);
	}) as typeof fetch;
}

export function restoreFetch() {
	globalThis.fetch = realFetch;
}

export async function signInWithGoogle(
	app: Requester,
	c: Record<string, unknown>,
) {
	claims = c;
	const req = (input: string, init?: RequestInit) =>
		app.request(input, init) as Promise<Response>;
	const start = await req("/api/auth/sign-in/social", {
		method: "POST",
		headers: {
			"content-type": "application/json",
			origin: "http://localhost:3100",
		},
		body: JSON.stringify({ provider: "google", callbackURL: "/" }),
	});
	const { url } = (await start.json()) as { url: string };
	const state = new URL(url).searchParams.get("state");
	const cookie = start.headers
		.getSetCookie()
		.map((x) => x.split(";")[0])
		.join("; ");
	return req(`/api/auth/callback/google?code=x&state=${state}`, {
		headers: { cookie },
	});
}
