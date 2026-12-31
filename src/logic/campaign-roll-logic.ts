import { CampaignRoll } from '@/models/campaign-message';
import { Collections } from '@/utils/collections';
import { CreatureLogic } from '@/logic/creature-logic';
import { DieType } from '@/enums/die-type';
import { Hero } from '@/models/hero';
import { Monster } from '@/models/monster';
import { RollState } from '@/enums/roll-state';

const MAX_ID_LENGTH = 64;
const MAX_TEXT_LENGTH = 100;
const MAX_DICE = 20;
const MAX_BONUSES = 10;
const MAX_NUMBER = 1000;

/** What there is to say about a plain roll of some dice; an ability's or a test's also has a tier, for example */
export type CampaignRollOptions = Pick<CampaignRoll, 'label' | 'dice'> & Partial<Pick<CampaignRoll, 'bonuses' | 'tier' | 'critical' | 'rollState' | 'rerolled'>>;

/**
 * The rolls that devices using the same Warehouse campaign share, as plain functions.
 */
export class CampaignRollLogic {
	/**
	 * A roll to share with the campaign; null if it isn't to be shared, which is any that isn't a hero's.
	 */
	static createRoll = (id: string, creature: Hero | Monster | null, data: CampaignRollOptions): CampaignRoll | null => {
		if (!creature || CreatureLogic.isMonster(creature)) {
			return null;
		}

		const bonuses = (data.bonuses ?? []).filter(b => b !== 0);
		return {
			id: id,
			hero: CampaignRollLogic.tidyText(creature.name) || 'Unnamed Hero',
			label: CampaignRollLogic.tidyText(data.label) || 'Roll',
			dice: data.dice,
			bonuses: bonuses,
			total: CampaignRollLogic.getTotal(data.dice.map(d => d.value), bonuses),
			tier: data.tier ?? null,
			critical: data.critical ?? false,
			rollState: data.rollState ?? RollState.Standard,
			rerolled: data.rerolled ?? false
		};
	};

	private static tidyText = (text: string) => text.trim().slice(0, MAX_TEXT_LENGTH).trim();

	private static getTotal = (dice: number[], bonuses: number[]) => Collections.sum([ ...dice, ...bonuses ], n => n);

	private static isNumber = (value: unknown): value is number => Number.isInteger(value) && (Math.abs(value as number) <= MAX_NUMBER);

	private static isText = (value: unknown, maxLength: number): value is string => (typeof value === 'string') && (value.trim().length > 0) && (value.length <= maxLength);

	private static getSides = (type: unknown) => {
		switch (type) {
			case DieType.D3:
				return 3;
			case DieType.D6:
				return 6;
			case DieType.D10:
				return 10;
		}
		return 0;
	};

	/**
	 * Check a roll another device sent; returns a tidy copy, or null if any of it doesn't make sense.
	 */
	static checkRoll = (roll: unknown): CampaignRoll | null => {
		if (!roll || (typeof roll !== 'object')) {
			return null;
		}
		const r = roll as Record<string, unknown>;

		if (!CampaignRollLogic.isText(r.id, MAX_ID_LENGTH) || !CampaignRollLogic.isText(r.hero, MAX_TEXT_LENGTH) || !CampaignRollLogic.isText(r.label, MAX_TEXT_LENGTH)) {
			return null;
		}

		if (!Array.isArray(r.dice) || (r.dice.length === 0) || (r.dice.length > MAX_DICE)) {
			return null;
		}
		const dice = (r.dice as unknown[]).map(d => {
			const die = (d && (typeof d === 'object') ? d : {}) as Record<string, unknown>;
			const valid = CampaignRollLogic.isNumber(die.value) && (die.value >= 1) && (die.value <= CampaignRollLogic.getSides(die.type));
			return valid ? { type: die.type as DieType, value: die.value as number } : null;
		}).filter(d => d !== null);
		if (dice.length !== r.dice.length) {
			return null;
		}

		if (!Array.isArray(r.bonuses) || (r.bonuses.length > MAX_BONUSES) || !(r.bonuses as unknown[]).every(CampaignRollLogic.isNumber)) {
			return null;
		}
		const bonuses = [ ...r.bonuses as number[] ];
		if (r.total !== CampaignRollLogic.getTotal(dice.map(d => d.value), bonuses)) {
			return null;
		}

		if (![ 1, 2, 3, null ].includes(r.tier as number | null) || !Object.values(RollState).includes(r.rollState as RollState)) {
			return null;
		}
		if ((typeof r.critical !== 'boolean') || (typeof r.rerolled !== 'boolean')) {
			return null;
		}

		return {
			id: r.id,
			hero: r.hero,
			label: r.label,
			dice: dice,
			bonuses: bonuses,
			total: r.total as number,
			tier: r.tier as CampaignRoll['tier'],
			critical: r.critical,
			rollState: r.rollState as RollState,
			rerolled: r.rerolled
		};
	};

	/**
	 * How the total was arrived at, eg '7 + 8 + 2 = 17'.
	 */
	static formatTotal = (roll: CampaignRoll) => {
		const dice = roll.dice.map(d => d.value).join(' + ');
		const bonuses = roll.bonuses.map(b => ` ${b < 0 ? '-' : '+'} ${Math.abs(b)}`).join('');
		return (roll.dice.length + roll.bonuses.length > 1) ? `${dice}${bonuses} = ${roll.total}` : dice;
	};

	/**
	 * What else there is to say about a roll, eg 'Tier 3'.
	 */
	static getNotes = (roll: CampaignRoll) => {
		const notes: string[] = [];
		if (roll.critical) {
			// (A critical hit is tier 3 whatever the roll's state)
			notes.push('Critical');
		} else if ([ RollState.DoubleEdge, RollState.DoubleBane ].includes(roll.rollState)) {
			notes.push(roll.rollState);
		}
		if (roll.tier !== null) {
			notes.push(`Tier ${roll.tier}`);
		}
		if (roll.rerolled) {
			notes.push('Rerolled');
		}
		return notes;
	};

	/**
	 * Whether a roll is worth marking: a critical hit, or a tier 3 result.
	 */
	static getFlourish = (roll: CampaignRoll) => {
		return roll.critical ? 'crit' : (roll.tier === 3) ? 'high' : null;
	};
}
