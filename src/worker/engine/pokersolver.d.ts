declare module 'pokersolver' {
	export interface SolvedHand {
		name: string;
		descr: string;
		rank: number;
	}
	const pokersolver: {
		Hand: {
			solve(cards: string[], game?: string, canDisqualify?: boolean): SolvedHand;
			winners(hands: SolvedHand[]): SolvedHand[];
		};
	};
	export default pokersolver;
}
