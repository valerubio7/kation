import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { authClient } from "./auth";

function Logo() {
	return (
		<h1 style={{ margin: 0, lineHeight: 0 }}>
			<img
				className="k-screen__logo k-screen__logo--day"
				src="/kation-logo.svg"
				alt="Kation"
			/>
			<img
				className="k-screen__logo k-screen__logo--night"
				src="/kation-logo-sobre-noche.svg"
				alt="Kation"
			/>
		</h1>
	);
}

const alertIcon = (
	<svg
		width="24"
		height="24"
		viewBox="0 0 24 24"
		aria-hidden="true"
		fill="none"
		stroke="currentColor"
		strokeWidth="2.2"
		strokeLinecap="round"
		strokeLinejoin="round"
	>
		<circle cx="12" cy="12" r="9" />
		<path d="M12 8v5M12 16.5v.01" />
	</svg>
);

// One-color Google "G" (currentColor → on-brand).
const googleMark = (
	<svg
		className="k-btn__mark"
		viewBox="0 0 24 24"
		aria-hidden="true"
		fill="currentColor"
	>
		<path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
		<path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
		<path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
		<path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
	</svg>
);

export function SignInScreen({ error }: { error?: string }) {
	const [pending, setPending] = useState(false);
	const [failed, setFailed] = useState(false);

	async function signIn() {
		setPending(true);
		setFailed(false);
		const { error } = await authClient.signIn.social({
			provider: "google",
			callbackURL: "/",
			errorCallbackURL: "/sign-in",
		});
		// On success the browser is redirected to Google; keep the loading state.
		if (error) {
			setPending(false);
			setFailed(true);
		}
	}

	const rejected = error === "signup_disabled";
	const alert = rejected ? (
		<>
			<b>Sin acceso</b>
			<br />
			Tu cuenta de Google no tiene acceso a Kation. Pedile a la administradora
			que te dé de alta.
		</>
	) : error || failed ? (
		"No pudimos abrir Google. Probá de nuevo."
	) : null;

	return (
		<main className="k-screen">
			<Logo />
			{alert && (
				<div className="k-alert k-alert--danger" role="alert">
					{alertIcon}
					<div>{alert}</div>
				</div>
			)}
			<button
				type="button"
				className="k-btn k-btn--lg k-btn--primary"
				disabled={pending}
				onClick={signIn}
			>
				{googleMark}
				<span>{pending ? "Abriendo Google…" : "Entrar con Google"}</span>
			</button>
		</main>
	);
}

// TEMPORARY: placeholder until the first protected screen is designed.
export function HomeScreen({ name }: { name: string }) {
	const navigate = useNavigate();
	return (
		<main className="k-screen">
			<Logo />
			<p className="k-screen__line">Entraste como {name}.</p>
			<button
				type="button"
				className="k-btn k-btn--ghost"
				onClick={async () => {
					await authClient.signOut();
					await navigate({ to: "/sign-in" });
				}}
			>
				Salir
			</button>
		</main>
	);
}
