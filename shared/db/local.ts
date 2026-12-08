// The host a postgres.js URL really connects to, if it is not this machine.
export function nonLocalHost(url: string): string | undefined {
	const parsed = new URL(url);
	// postgres.js lets ?host= override the hostname.
	const host =
		parsed.searchParams.get("host") ||
		parsed.searchParams.get("hostaddr") ||
		parsed.hostname;
	return host === "127.0.0.1" || host === "localhost" ? undefined : host;
}
