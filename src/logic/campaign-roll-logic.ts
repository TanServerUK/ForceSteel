import { CAMPAIGN_DICE_VERSION, CampaignRoll, MAX_HERO_NAME_LENGTH, MAX_LABEL_LENGTH } from '@/logic/campaign-dice-protocol';
import { Collections } from '@/utils/collections';
import { CreatureLogic } from '@/logic/creature-logic';
import { DieResult } from '@/models/die-result';
import { Hero } from '@/models/hero';
import { Monster } from '@/models/monster';
import { RollLogic } from '@/logic/roll-logic';

/** What there is to say about a plain roll of some dice; an ability's or a test's also has a tier, for example */
export type CampaignRollData = Pick<CampaignRoll, 'kind' | 'label' | 'dice'> & Partial<Pick<CampaignRoll, 'modifier' | 'tier' | 'critical' | 'outcome' | 'rerolled'>>;

/**
 * The rolls that devices using the same Warehouse campaign show each other, as plain functions.
 */
export class CampaignRollLogic {
	/**
	 * A roll to send to the campaign; null if it isn't to be sent, which is any that isn't a hero's.
	 */
	static createRoll = (rollID: string, creature: Hero | Monster | null, data: CampaignRollData): CampaignRoll | null => {
		if (!CreatureLogic.isHero(creature)) {
			return null;
		}

		const modifier = data.modifier ?? 0;
		return {
			v: CAMPAIGN_DICE_VERSION,
			type: 'roll',
			rollId: rollID,
			revision: 0,
			heroId: creature.id,
			heroName: CampaignRollLogic.tidyText(creature.name, MAX_HERO_NAME_LENGTH) || 'Unnamed Hero',
			kind: data.kind,
			label: CampaignRollLogic.tidyText(data.label, MAX_LABEL_LENGTH) || 'Roll',
			dice: data.dice,
			modifier: modifier,
			total: Collections.sum(data.dice, d => d.value) + modifier,
			tier: data.tier ?? null,
			critical: data.critical ?? false,
			outcome: data.outcome ?? null,
			rerolled: data.rerolled ?? false
		};
	};

	/**
	 * A roll whose dice haven't been thrown again, but which might come out differently now (its edge or bane has changed, say).
	 *
	 * @param roll the roll as it was last sent
	 * @param latest what it comes to now
	 * @returns its next revision; null if it still comes to the same
	 */
	static getRevision = (roll: CampaignRoll, latest: CampaignRoll): CampaignRoll | null => {
		if ((latest.heroId !== roll.heroId) || ((latest.total === roll.total) && (latest.tier === roll.tier) && (latest.critical === roll.critical))) {
			return null;
		}
		return { ...roll, revision: roll.revision + 1, modifier: latest.modifier, total: latest.total, tier: latest.tier, critical: latest.critical, outcome: latest.outcome };
	};

	// (An emoji is two characters, so one that's cut in half goes too)
	private static tidyText = (text: string, maxLength: number) => text.trim().slice(0, maxLength).replace(/[\uD800-\uDBFF]$/, '').trim();

	/**
	 * A roll's dice, to be thrown; null if there are any that there isn't a model of.
	 */
	static getDice = (dice: CampaignRoll['dice']): DieResult[] | null => {
		const results: DieResult[] = [];
		for (const die of dice) {
			const type = RollLogic.getDieType(die.sides);
			if (!type) {
				return null;
			}
			results.push({ type: type, value: die.value });
		}
		return results;
	};

	/**
	 * How the total was arrived at, eg '7 + 8 + 2 = 17'.
	 */
	static formatTotal = (roll: CampaignRoll) => {
		const dice = roll.dice.map(d => d.value).join(' + ');
		const modifier = roll.modifier ? ` ${roll.modifier < 0 ? '-' : '+'} ${Math.abs(roll.modifier)}` : '';
		return ((roll.dice.length > 1) || modifier) ? `${dice}${modifier} = ${roll.total}` : dice;
	};

	/**
	 * What else there is to say about a roll, eg 'Tier 3'.
	 */
	static getNotes = (roll: CampaignRoll) => {
		return [
			roll.tier !== null ? `Tier ${roll.tier}` : null,
			roll.outcome === 'success' ? 'Success' : roll.outcome === 'failure' ? 'Failure' : null,
			roll.critical ? 'Critical' : null,
			roll.rerolled ? 'Rerolled' : null
		].filter(note => note !== null);
	};

	/**
	 * Whether a roll is worth marking: a critical hit, or a tier 3 result.
	 */
	static getFlourish = (roll: CampaignRoll) => {
		return roll.critical ? 'crit' : (roll.tier === 3) ? 'high' : null;
	};
}
