/** Players in clockwise order starting with the first seat strictly after `seat`. */
export function clockwiseFrom<T extends { seat: number }>(
	players: readonly T[],
	seat: number
): T[] {
	const sorted = [...players].sort((a, b) => a.seat - b.seat);
	const i = sorted.findIndex((p) => p.seat > seat);
	return i <= 0 ? sorted : [...sorted.slice(i), ...sorted.slice(0, i)];
}
