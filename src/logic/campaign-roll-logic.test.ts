import { describe, expect, test } from 'vitest';
import { CampaignRoll } from '@/logic/campaign-dice-protocol';
import { CampaignRollLogic } from '@/logic/campaign-roll-logic';
import { DieType } from '@/enums/die-type';
import { FactoryLogic } from '@/logic/factory-logic';
import { checkCampaignMessage } from '@/logic/campaign-dice-protocol';

const data = {
	kind: 'power-roll' as const,
	label: 'Mind Spike',
	dice: [ { sides: 10, value: 7 }, { sides: 10, value: 8 } ],
	modifier: 2,
	tier: 3 as const
};
const keth = { ...FactoryLogic.createHero(), id: 'keth', name: ' Keth ' };
const roll = CampaignRollLogic.createRoll('r1', keth, data) as CampaignRoll;

describe('CampaignRollLogic', () => {
	test('only a hero\'s rolls are sent', () => {
		expect(roll).toMatchObject({ rollId: 'r1', revision: 0, heroId: 'keth', heroName: 'Keth', total: 17, tier: 3, critical: false, outcome: null, rerolled: false });
		expect(checkCampaignMessage(roll)).toEqual(roll);
		const monster = FactoryLogic.createMonster({ id: 'm1', name: 'Goblin' } as Parameters<typeof FactoryLogic.createMonster>[0]);
		expect(CampaignRollLogic.createRoll('r2', monster, data)).toBeNull();
		expect(CampaignRollLogic.createRoll('r3', null, data)).toBeNull();
	});

	test('whatever a hero or ability is called, their roll can be sent', () => {
		[ '', '  ', 'x'.repeat(500), `${'x'.repeat(59)} y`, `${'x'.repeat(59)}🎲` ].forEach(name => {
			const named = CampaignRollLogic.createRoll('r1', { ...keth, name: name }, { ...data, label: name });
			expect(checkCampaignMessage(named)).toEqual(named);
			expect(JSON.stringify(named)).not.toContain('\\ud83c');
		});
	});

	test('there\'s a new revision only if the total, the tier or a critical has changed', () => {
		expect(CampaignRollLogic.getRevision(roll, roll)).toBeNull();
		// A double bane: the tier moves, but the total doesn't
		const tier2 = CampaignRollLogic.getRevision(roll, { ...roll, tier: 2 })!;
		expect(tier2).toEqual({ ...roll, revision: 1, tier: 2 });
		const edge = CampaignRollLogic.getRevision(tier2, { ...roll, modifier: 4, total: 19 })!;
		expect(edge).toEqual({ ...roll, revision: 2, modifier: 4, total: 19 });
		expect(CampaignRollLogic.getRevision({ ...roll, rerolled: true }, { ...roll, tier: 2 })!.rerolled).toBe(true);
	});

	test('dice are thrown only if there are models of them all', () => {
		expect(CampaignRollLogic.getDice([ { sides: 3, value: 1 }, { sides: 6, value: 2 }, { sides: 10, value: 3 } ])).toEqual([ { type: DieType.D3, value: 1 }, { type: DieType.D6, value: 2 }, { type: DieType.D10, value: 3 } ]);
		expect(CampaignRollLogic.getDice([ { sides: 6, value: 2 }, { sides: 8, value: 3 } ])).toBeNull();
	});

	test('it says how a roll came out', () => {
		expect(CampaignRollLogic.formatTotal(roll)).toBe('7 + 8 + 2 = 17');
		expect(CampaignRollLogic.formatTotal({ ...roll, modifier: -3, total: 12 })).toBe('7 + 8 - 3 = 12');
		expect(CampaignRollLogic.formatTotal({ ...roll, dice: [ roll.dice[0] ], modifier: 0, total: 7 })).toBe('7');
		expect(CampaignRollLogic.getNotes(roll)).toEqual([ 'Tier 3' ]);
		expect(CampaignRollLogic.getNotes({ ...roll, critical: true, rerolled: true })).toEqual([ 'Tier 3', 'Critical', 'Rerolled' ]);
		expect(CampaignRollLogic.getNotes({ ...roll, tier: null, outcome: 'failure' })).toEqual([ 'Failure' ]);
	});
});
