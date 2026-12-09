import {
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	redirect,
} from "@tanstack/react-router";
import { ArticlesScreen, PlaceholderScreen } from "./articles";
import { authClient } from "./auth";
import { SignInScreen } from "./screens";

const rootRoute = createRootRoute({ component: Outlet });

const getSession = async () => (await authClient.getSession()).data;

const requireUser = async () => {
	const session = await getSession();
	if (!session) throw redirect({ to: "/sign-in" });
	return { user: session.user };
};

const signInRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/sign-in",
	validateSearch: (s: Record<string, unknown>): { error?: string } =>
		typeof s.error === "string" ? { error: s.error } : {},
	beforeLoad: async () => {
		if (await getSession()) throw redirect({ to: "/" });
	},
	component: function SignIn() {
		return <SignInScreen error={signInRoute.useSearch().error} />;
	},
});

const homeRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/",
	validateSearch: (s: Record<string, unknown>): { q?: string } =>
		typeof s.q === "string" && s.q.trim() ? { q: s.q.trim() } : {},
	beforeLoad: requireUser,
	component: function Home() {
		return (
			<ArticlesScreen
				name={homeRoute.useRouteContext().user.name}
				q={homeRoute.useSearch().q ?? ""}
			/>
		);
	},
});

// TEMPORARY: both routes show a placeholder until their screens are designed.
const newArticleRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/articulos/nuevo",
	beforeLoad: requireUser,
	component: PlaceholderScreen,
});
const articleRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/articulos/$id",
	beforeLoad: requireUser,
	component: PlaceholderScreen,
});

export const router = createRouter({
	routeTree: rootRoute.addChildren([
		signInRoute,
		homeRoute,
		newArticleRoute,
		articleRoute,
	]),
});

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
