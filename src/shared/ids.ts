/** 128-bit random id, base64url (22 chars). Used for roomId, playerId and playerToken. */
export function randomId(bytes = 16): string {
	const buf = new Uint8Array(bytes);
	crypto.getRandomValues(buf);
	let bin = '';
	for (const b of buf) bin += String.fromCharCode(b);
	return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const ROOM_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;
