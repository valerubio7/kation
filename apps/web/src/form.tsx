import { Icon } from "./icon";

export const rise = (i: number) => ({ "--i": i }) as React.CSSProperties;

export function FieldError({ id, message }: { id: string; message?: string }) {
	return (
		<p className="k-err" id={id} aria-live="polite">
			{message && (
				<>
					<Icon>
						<circle cx="12" cy="12" r="10" />
						<path d="M12 8v4M12 16h.01" />
					</Icon>
					<span>{message}</span>
				</>
			)}
		</p>
	);
}

export async function post<T>(url: string, body: unknown) {
	const res = await fetch(url, {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify(body),
	});
	const data = await res.json().catch(() => ({}));
	return { ok: res.ok, status: res.status, data: data as T };
}
