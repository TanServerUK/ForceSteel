import { CampaignRoll } from '@/models/campaign-message';

/** A roll that's too old to be worth showing: everyone will have moved on */
const MAX_AGE_MS = 60000;
/** The most rolls that wait their turn; any more, and the oldest go */
const MAX_WAITING = 20;
/** How many rolls to remember having had, so that none is shown twice */
const MAX_SEEN = 200;

interface ReceivedRoll {
	roll: CampaignRoll;
	/** When it got here, by this device's clock (another device's could be wrong) */
	receivedAt: number;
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
	/** The IDs of the rolls there have been, shown or not */
	seen: string[];
}

/**
 * Shows the rest of the campaign's rolls one at a time, as plain functions: each takes the state and returns what it becomes.
 */
export class CampaignDiceLogic {
	static createState = (): CampaignDiceState => ({ current: null, waiting: [], seen: [] });

	static isTooOld = (received: ReceivedRoll, now: number) => (now - received.receivedAt) > MAX_AGE_MS;

	/**
	 * A roll has arrived: it waits its turn, unless it's been here before.
	 */
	static add = (state: CampaignDiceState, roll: CampaignRoll, now: number): CampaignDiceState => {
		if (state.seen.includes(roll.id)) {
			return state;
		}
		return {
			...state,
			waiting: [ ...state.waiting, { roll: roll, receivedAt: now } ].slice(-MAX_WAITING),
			seen: [ ...state.seen, roll.id ].slice(-MAX_SEEN)
		};
	};

	/**
	 * Show the next roll that's still worth showing, if nothing is being shown.
	 *
	 * @param thrown whether to throw its dice; if not (this device doesn't show 3D dice, or its page is hidden, so they'd never land), there's only its card
	 */
	static start = (state: CampaignDiceState, now: number, thrown: boolean): CampaignDiceState => {
		if (state.current || (state.waiting.length === 0)) {
			return state;
		}
		const waiting = state.waiting.filter(r => !CampaignDiceLogic.isTooOld(r, now));
		return {
			...state,
			current: waiting.length > 0 ? { ...waiting[0], thrown: thrown, settled: !thrown } : null,
			waiting: waiting.slice(1)
		};
	};

	/**
	 * A roll's dice have come to rest (or have been given up on).
	 */
	static settle = (state: CampaignDiceState, id: string): CampaignDiceState => {
		return state.current && (state.current.roll.id === id) && !state.current.settled ? { ...state, current: { ...state.current, settled: true } } : state;
	};

	/**
	 * A roll has been shown for long enough.
	 */
	static finish = (state: CampaignDiceState, id: string): CampaignDiceState => {
		return state.current?.roll.id === id ? { ...state, current: null } : state;
	};
}
