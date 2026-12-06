import { legalActions, type Action, type HandState } from './hand';

/** What happens when the player to act runs out of time: check if legal, otherwise fold. */
export function timeoutAction(hand: HandState): Action | null {
	if (hand.result || hand.toAct === null) return null;
	return legalActions(hand, hand.toAct)?.check ? { type: 'check' } : { type: 'fold' };
}
