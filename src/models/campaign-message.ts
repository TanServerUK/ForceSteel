import { DieResult } from '@/models/die-result';
import { RollState } from '@/enums/roll-state';

/**
 * Says this device is here, to the others using the same Warehouse campaign.
 */
export interface CampaignHello {
	kind: 'hello';
	version: number;
	/** Which device (or window) this is, for as long as its page is open; it stays the same when it reconnects */
	clientID: string;
	/** Whether to say hello back, to show the connection still works */
	reply: boolean;
}

/**
 * A roll made for a hero. It has everything needed to show it: the other devices never roll or work anything out for themselves.
 */
export interface CampaignRoll {
	/** Different for every roll (and every reroll), so that none is shown twice */
	id: string;
	/** The hero's name */
	hero: string;
	/** What was rolled for: an ability's name, a test or a saving throw */
	label: string;
	/** What each die came to */
	dice: DieResult[];
	/** What was added to the dice (or taken off them), including for an edge or a bane */
	bonuses: number[];
	total: number;
	/** Null if it isn't the sort of roll that has a tier */
	tier: 1 | 2 | 3 | null;
	critical: boolean;
	/** A double edge or double bane moves the tier without changing the total, so it's shown with them */
	rollState: RollState;
	/** Whether this is what an earlier roll became when one of its dice was rerolled */
	rerolled: boolean;
}

/**
 * Tells the others about a roll.
 */
export interface CampaignRollMessage {
	kind: 'roll';
	version: number;
	roll: CampaignRoll;
}

/**
 * What devices using the same Warehouse campaign say to each other. There's no director: every device is the same.
 */
export type CampaignMessage = CampaignHello | CampaignRollMessage;
