import type { SettingsView } from '../../src/shared/protocol';

// playerToken is per room and kept in localStorage so a refresh reattaches to the same seat.
const tokenKey = (roomId: string) => `holdem:token:${roomId}`;
const createKey = (roomId: string) => `holdem:create:${roomId}`;

export const storage = {
	getToken: (roomId: string) => localStorage.getItem(tokenKey(roomId)),
	setToken: (roomId: string, token: string) => localStorage.setItem(tokenKey(roomId), token),
	getNickname: () => localStorage.getItem('holdem:nickname') ?? '',
	setNickname: (n: string) => localStorage.setItem('holdem:nickname', n),

	/** Settings chosen in the lobby, applied when the creator joins the new room. */
	setPendingSettings: (roomId: string, s: SettingsView) =>
		sessionStorage.setItem(createKey(roomId), JSON.stringify(s)),
	takePendingSettings: (roomId: string): SettingsView | undefined => {
		const raw = sessionStorage.getItem(createKey(roomId));
		sessionStorage.removeItem(createKey(roomId));
		return raw ? (JSON.parse(raw) as SettingsView) : undefined;
	}
};
