import {
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	redirect,
} from "@tanstack/react-router";
import { authClient } from "./auth";
import { HomeScreen, SignInScreen } from "./screens";

const rootRoute = createRootRoute({ component: Outlet });

const getSession = async () => (await authClient.getSession()).data;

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
	beforeLoad: async () => {
		const session = await getSession();
		if (!session) throw redirect({ to: "/sign-in" });
		return { user: session.user };
	},
	component: function Home() {
		return <HomeScreen name={homeRoute.useRouteContext().user.name} />;
	},
});

export const router = createRouter({
	routeTree: rootRoute.addChildren([signInRoute, homeRoute]),
});

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
