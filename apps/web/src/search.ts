// What Enter in the search opens: the exact code match, or the only result.
export function articleToOpen(
	results: { id: string; code: string }[],
	text: string,
): string | undefined {
	const q = text.trim().toUpperCase();
	if (!q) return undefined;
	const exact = results.find((r) => r.code === q);
	if (exact) return exact.id;
	return results.length === 1 ? results[0].id : undefined;
}
