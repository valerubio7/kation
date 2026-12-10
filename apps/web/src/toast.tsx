import { useEffect, useState } from "react";
import { Icon } from "./icon";

// A message at the bottom that goes away by itself.
export function useToast(ms = 3600) {
	const [toast, setToast] = useState("");
	useEffect(() => {
		if (!toast) return;
		const t = setTimeout(() => setToast(""), ms);
		return () => clearTimeout(t);
	}, [toast, ms]);
	return [toast, setToast] as const;
}

export function Toast({ message }: { message: string }) {
	return (
		<div className="k-toast" role="status" data-on={!!message}>
			{message && (
				<>
					<Icon>
						<path d="M20 6 9 17l-5-5" />
					</Icon>
					<span>{message}</span>
				</>
			)}
		</div>
	);
}
