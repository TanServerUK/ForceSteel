/*
 * What devices using the same Warehouse campaign say to each other, and the room they meet in to say it.
 * It's explained in campaign-dice-protocol.md.
 *
 * This file is copied as it is into other apps that join the room, so it mustn't import anything.
 */

/** Messages in another version are ignored. Adding a field doesn't need a new version, as fields that aren't known are ignored too */
export const CAMPAIGN_DICE_VERSION = 1;
/** The Trystero app ID */
export const CAMPAIGN_DICE_APP_ID = 'forgesteel-campaign';
/**
 * The Nostr relays that devices find each other through, given to Trystero as its relayConfig.
 * Every app in the room must use this same list, as two devices with no working relay in common never find each other.
 * It's fixed here, rather than left to Trystero to pick, so that an update to Trystero can't change it.
 * One that doesn't answer doesn't stop the others working
 */
export const CAMPAIGN_DICE_RELAYS = [
	'wss://relay.tanserver.uk',
	'wss://relay.nostr.net',
	'wss://yabu.me',
	'wss://relay.snort.social',
	'wss://relay.primal.net'
];

const ROOM_PREFIX = 'forgesteel-campaign:';

const MAX_ID_LENGTH = 100;
export const MAX_HERO_NAME_LENGTH = 60;
export const MAX_LABEL_LENGTH = 100;
export const MAX_DICE = 20;
const MAX_NUMBER = 1000;

/** Sent to each device as it connects, by each side */
export interface CampaignHello {
	v: 1;
	type: 'hello';
	/** A Forge Steel window, or something that passes rolls on to another app */
	client: 'app' | 'bridge';
	/** Which window this is, for as long as its page is open: it stays the same when it reconnects, so that it's only counted once. Optional */
	clientId?: string;
	/** Asks for a hello back, to show that the connection still works. Optional */
	reply?: boolean;
}

export type CampaignRollKind = 'power-roll' | 'saving-throw' | 'gain' | 'expression' | 'dice';

/** Dice rolled for a hero. The values have already been rolled: whoever gets this only shows them */
export interface CampaignRoll {
	v: 1;
	type: 'roll';
	/** New for every throw, rerolls included */
	rollId: string;
	/** 0, and then one more each time the total, the tier or whether it's critical changes without the dice being thrown again */
	revision: number;
	heroId: string;
	heroName: string;
	kind: CampaignRollKind;
	/** What it was for: an ability's name, 'Might test', 'Saving throw' */
	label: string;
	dice: { sides: number, value: number }[];
	/** Everything added to the dice, an edge or a bane included */
	modifier: number;
	/** The dice and the modifier */
	total: number;
	tier: 1 | 2 | 3 | null;
	critical: boolean;
	/** For a saving throw only */
	outcome: 'success' | 'failure' | null;
	rerolled: boolean;
}

export type CampaignMessage = CampaignHello | CampaignRoll;

/**
 * The room for a Warehouse key: the same for everyone who has the key, but the key can't be worked out from it.
 * Anyone who has it can join the room, so (like the key) it's never shown, logged or sent.
 */
export const getCampaignRoomCode = async (key: string) => {
	const bytes = new TextEncoder().encode(`${ROOM_PREFIX}${key.trim()}`);
	const hash = await crypto.subtle.digest('SHA-256', bytes);
	return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
};

const isText = (value: unknown, maxLength: number): value is string => (typeof value === 'string') && (value.trim().length > 0) && (value.length <= maxLength);

const isWhole = (value: unknown, min: number, max: number): value is number => Number.isInteger(value) && ((value as number) >= min) && ((value as number) <= max);

const isOneOf = <T>(value: unknown, values: T[]): value is T => values.includes(value as T);

const checkHello = (m: Record<string, unknown>): CampaignHello | null => {
	if (!isOneOf<CampaignHello['client']>(m.client, [ 'app', 'bridge' ])) {
		return null;
	}
	if ((m.clientId !== undefined) && !isText(m.clientId, MAX_ID_LENGTH)) {
		return null;
	}

	const hello: CampaignHello = { v: CAMPAIGN_DICE_VERSION, type: 'hello', client: m.client };
	if (m.clientId !== undefined) {
		hello.clientId = m.clientId;
	}
	if (m.reply === true) {
		hello.reply = true;
	}
	return hello;
};

const checkRoll = (m: Record<string, unknown>): CampaignRoll | null => {
	if (!isText(m.rollId, MAX_ID_LENGTH) || !isWhole(m.revision, 0, Number.MAX_SAFE_INTEGER)) {
		return null;
	}
	if (!isText(m.heroId, MAX_ID_LENGTH) || !isText(m.heroName, MAX_HERO_NAME_LENGTH) || !isText(m.label, MAX_LABEL_LENGTH)) {
		return null;
	}
	if (!isOneOf<CampaignRollKind>(m.kind, [ 'power-roll', 'saving-throw', 'gain', 'expression', 'dice' ])) {
		return null;
	}

	if (!Array.isArray(m.dice) || (m.dice.length === 0) || (m.dice.length > MAX_DICE)) {
		return null;
	}
	const dice: CampaignRoll['dice'] = [];
	for (const item of m.dice as unknown[]) {
		const die = (item && (typeof item === 'object') ? item : {}) as Record<string, unknown>;
		if (!isWhole(die.sides, 1, MAX_NUMBER) || !isWhole(die.value, 1, die.sides)) {
			return null;
		}
		dice.push({ sides: die.sides, value: die.value });
	}

	if (!isWhole(m.modifier, -MAX_NUMBER, MAX_NUMBER)) {
		return null;
	}
	const total = dice.reduce((sum, d) => sum + d.value, m.modifier);
	if (m.total !== total) {
		return null;
	}

	if (!isOneOf<CampaignRoll['tier']>(m.tier, [ 1, 2, 3, null ]) || !isOneOf<CampaignRoll['outcome']>(m.outcome, [ 'success', 'failure', null ])) {
		return null;
	}
	if ((typeof m.critical !== 'boolean') || (typeof m.rerolled !== 'boolean')) {
		return null;
	}

	return {
		v: CAMPAIGN_DICE_VERSION,
		type: 'roll',
		rollId: m.rollId,
		revision: m.revision,
		heroId: m.heroId,
		heroName: m.heroName,
		kind: m.kind,
		label: m.label,
		dice: dice,
		modifier: m.modifier,
		total: total,
		tier: m.tier,
		critical: m.critical,
		outcome: m.outcome,
		rerolled: m.rerolled
	};
};

/**
 * Check something another device sent (once it's been parsed): it could be anything.
 * Returns a tidy copy, without any fields that aren't known, or null if it should be ignored.
 * (It doesn't know what's been sent before: a roll ID and revision that have already been seen should be ignored as well.)
 */
export const checkCampaignMessage = (message: unknown): CampaignMessage | null => {
	if (!message || (typeof message !== 'object')) {
		return null;
	}
	const m = message as Record<string, unknown>;
	if (m.v !== CAMPAIGN_DICE_VERSION) {
		return null;
	}

	switch (m.type) {
		case 'hello':
			return checkHello(m);
		case 'roll':
			return checkRoll(m);
	}
	return null;
};
