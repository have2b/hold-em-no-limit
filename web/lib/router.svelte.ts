// Tiny pathname router: "/" = lobby, "/r/:roomId" = table. No router library needed.
class Router {
	path = $state(location.pathname);

	constructor() {
		addEventListener('popstate', () => (this.path = location.pathname));
	}

	navigate(to: string): void {
		history.pushState(null, '', to);
		this.path = to;
	}

	get roomId(): string | null {
		const m = /^\/r\/([A-Za-z0-9_-]{16,64})\/?$/.exec(this.path);
		return m?.[1] ?? null;
	}
}

export const router = new Router();
