import { CampaignRoll } from '@/logic/campaign-dice-protocol';

/** A roll that has waited longer than this isn't worth showing: everyone will have moved on */
const MAX_WAIT_MS = 20000;
/** One that has waited longer than this only has its card shown, to catch up before any have to be dropped */
const MAX_THROW_WAIT_MS = 10000;
/** How long this user's own dice are left alone once they've landed */
const OWN_DICE_MS = 1500;
/** The most rolls that wait their turn; any more, and the oldest go */
const MAX_WAITING = 20;
/** How many rolls to remember having had, so that none is shown twice */
const MAX_SEEN = 200;

interface ReceivedRoll {
	roll: CampaignRoll;
	/** When it got here, by this device's clock (another device's could be wrong) */
	receivedAt: number;
	/** Whether it's only a new revision of a roll that has been shown, so its dice aren't thrown again */
	isUpdate: boolean;
}

/**
 * The rolls from the rest of the campaign that this device is showing, or is about to.
 */
export interface CampaignDiceState {
	/** The roll being shown, if any */
	current: (ReceivedRoll & {
		/** Whether its dice are thrown; if not, there's only its card */
		thrown: boolean;
		/** Whether its dice have come to rest, so that its card can be shown */
		settled: boolean;
	}) | null;
	/** The rolls waiting their turn, in the order they got here */
	waiting: ReceivedRoll[];
	/** The rolls there have been, and whether each was to be shown when it got here */
	seen: { rollID: string, revision: number, shown: boolean }[];
}

/**
 * Shows the rest of the campaign's rolls one at a time, as plain functions: each takes the state and returns what it becomes.
 */
export class CampaignDiceLogic {
	static createState = (): CampaignDiceState => ({ current: null, waiting: [], seen: [] });

	private static isTooOld = (received: ReceivedRoll, now: number) => (now - received.receivedAt) > MAX_WAIT_MS;

	/**
	 * A roll has arrived. A new one waits its turn; a new revision changes what's said about the one there has been.
	 *
	 * @param show whether this user wants to see other people's rolls; if not, it's only remembered, so that it isn't shown later
	 */
	static add = (state: CampaignDiceState, roll: CampaignRoll, now: number, show: boolean): CampaignDiceState => {
		const last = state.seen.find(s => s.rollID === roll.rollId);
		if (last && (last.revision >= roll.revision)) {
			return state;
		}

		const next: CampaignDiceState = {
			...state,
			seen: [ ...state.seen.filter(s => s !== last), { rollID: roll.rollId, revision: roll.revision, shown: last ? last.shown : show } ].slice(-MAX_SEEN)
		};
		if (!show || (last && !last.shown)) {
			return next;
		}

		if (last && state.current && (state.current.roll.rollId === roll.rollId)) {
			// (The dice are the same ones, so that they aren't thrown again)
			next.current = { ...state.current, roll: { ...roll, dice: state.current.roll.dice }, receivedAt: now };
			return next;
		}
		if (last && state.waiting.some(r => r.roll.rollId === roll.rollId)) {
			next.waiting = state.waiting.map(r => r.roll.rollId === roll.rollId ? { ...r, roll: roll } : r);
			return next;
		}
		next.waiting = [ ...state.waiting, { roll: roll, receivedAt: now, isUpdate: !!last } ].slice(-MAX_WAITING);
		return next;
	};

	/**
	 * Show the next roll that's still worth showing, if nothing is being shown and it's a good time.
	 *
	 * @param view.hidden whether the page is hidden: nothing is drawn then, so dice would never land, and nobody would see the card
	 * @param view.ownDiceAt when this user's own dice were last in the air, if they have been; theirs come first
	 * @param view.canThrow whether this device can throw a roll's dice; if not, there's only its card
	 */
	static start = (state: CampaignDiceState, now: number, view: { hidden: boolean, ownDiceAt: number | null, canThrow: (roll: CampaignRoll) => boolean }): CampaignDiceState => {
		if (state.current || view.hidden || (state.waiting.length === 0)) {
			return state;
		}

		const waiting = state.waiting.filter(r => !CampaignDiceLogic.isTooOld(r, now));
		if (waiting.length === 0) {
			return { ...state, waiting: [] };
		}

		const next = waiting[0];
		const thrown = !next.isUpdate && ((now - next.receivedAt) <= MAX_THROW_WAIT_MS) && view.canThrow(next.roll);
		if (thrown && (view.ownDiceAt !== null) && ((now - view.ownDiceAt) < OWN_DICE_MS)) {
			return waiting.length === state.waiting.length ? state : { ...state, waiting: waiting };
		}
		return { ...state, current: { ...next, thrown: thrown, settled: !thrown }, waiting: waiting.slice(1) };
	};

	/**
	 * A roll's dice have come to rest (or have been given up on).
	 */
	static settle = (state: CampaignDiceState, rollID: string): CampaignDiceState => {
		return state.current && (state.current.roll.rollId === rollID) && !state.current.settled ? { ...state, current: { ...state.current, settled: true } } : state;
	};

	/**
	 * A roll has been shown for long enough.
	 */
	static finish = (state: CampaignDiceState, rollID: string): CampaignDiceState => {
		return state.current?.roll.rollId === rollID ? { ...state, current: null } : state;
	};

	/**
	 * The user has come back to the page: if they were away so long that the roll being shown is no use any more, it goes.
	 */
	static comeBack = (state: CampaignDiceState, now: number): CampaignDiceState => {
		return state.current && CampaignDiceLogic.isTooOld(state.current, now) ? { ...state, current: null } : state;
	};

	/**
	 * The user doesn't want to see other people's rolls any more: the one being shown goes, and so do any that are waiting.
	 */
	static clear = (state: CampaignDiceState): CampaignDiceState => ({ current: null, waiting: [], seen: state.seen });
}
