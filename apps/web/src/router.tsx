import {
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	redirect,
} from "@tanstack/react-router";
import { ArticleScreen } from "./article-screen";
import { ArticlesScreen } from "./articles";
import { authClient } from "./auth";
import { SignInScreen } from "./screens";
import { SettingsScreen } from "./settings-screen";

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

const articleRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/articulos/$id",
	beforeLoad: requireUser,
	component: function Article() {
		return (
			<ArticleScreen
				id={articleRoute.useParams().id}
				name={articleRoute.useRouteContext().user.name}
			/>
		);
	},
});

const settingsRoute = createRoute({
	getParentRoute: () => rootRoute,
	path: "/ajustes",
	beforeLoad: requireUser,
	component: function Settings() {
		return <SettingsScreen name={settingsRoute.useRouteContext().user.name} />;
	},
});

export const router = createRouter({
	routeTree: rootRoute.addChildren([
		signInRoute,
		homeRoute,
		articleRoute,
		settingsRoute,
	]),
});

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
