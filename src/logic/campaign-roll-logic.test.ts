import { describe, expect, test } from 'vitest';
import { CampaignLinkLogic } from '@/logic/campaign-link-logic';
import { CampaignRoll } from '@/models/campaign-message';
import { CampaignRollLogic } from '@/logic/campaign-roll-logic';
import { DieType } from '@/enums/die-type';
import { FactoryLogic } from '@/logic/factory-logic';
import { Monster } from '@/models/monster';
import { RollState } from '@/enums/roll-state';

const data = {
	label: 'Fire Bolt',
	dice: [ { type: DieType.D10, value: 7 }, { type: DieType.D10, value: 8 } ],
	bonuses: [ 2, 0 ],
	tier: 3 as const,
	critical: false,
	rollState: RollState.Standard,
	rerolled: false
};
const keth = { ...FactoryLogic.createHero(), name: ' Keth ' };
const roll = CampaignRollLogic.createRoll('r1', keth, data) as CampaignRoll;

describe('CampaignRollLogic', () => {
	test('only a hero\'s rolls are shared', () => {
		expect(roll).toEqual({ ...data, id: 'r1', hero: 'Keth', bonuses: [ 2 ], total: 17 });
		const monster = FactoryLogic.createMonster({ id: 'm1', name: 'Goblin' } as Parameters<typeof FactoryLogic.createMonster>[0]) as Monster;
		expect(CampaignRollLogic.createRoll('r2', monster, data)).toBeNull();
		expect(CampaignRollLogic.createRoll('r3', null, data)).toBeNull();
	});

	test('a plain roll of some dice has no tier, and every die is sent, however many there are', () => {
		const plain = CampaignRollLogic.createRoll('r1', keth, { label: 'Gain Piety', dice: Array.from({ length: 8 }, () => ({ type: DieType.D3, value: 2 })), bonuses: [ 1 ] });
		expect(plain).toMatchObject({ total: 17, tier: null, critical: false, rerolled: false });
		expect(plain!.dice).toHaveLength(8);
		expect(CampaignRollLogic.checkRoll(plain)).toEqual(plain);
	});

	test('whatever a hero or ability is called, their roll can be shared', () => {
		[ '', '  ', 'x'.repeat(500), `${'x'.repeat(99)} y` ].forEach(name => {
			const named = CampaignRollLogic.createRoll('r1', { ...keth, name: name }, { ...data, label: name });
			expect(CampaignRollLogic.checkRoll(named)).toEqual(named);
		});
	});

	test('a roll comes through as it was sent, without anything else that was sent with it', () => {
		const message = CampaignLinkLogic.createRollMessage(roll);
		expect(CampaignLinkLogic.checkMessage(JSON.parse(JSON.stringify(message)))).toEqual(message);
		expect(CampaignRollLogic.checkRoll({ ...roll, extra: 1, dice: roll.dice.map(d => ({ ...d, extra: 1 })) })).toEqual(roll);
		expect(CampaignLinkLogic.checkMessage({ ...message, version: CampaignLinkLogic.VERSION + 1 })).toBeNull();
	});

	test('a roll is ignored if any of it doesn\'t make sense', () => {
		const die = (type: unknown, value: unknown) => ({ dice: [ { type: type, value: value } ], bonuses: [], total: value });
		const many = Array.from({ length: 21 }, () => ({ type: DieType.D3, value: 1 }));
		[
			null,
			'roll',
			[],
			{},
			...[
				{ id: '' },
				{ id: 5 },
				{ id: 'x'.repeat(65) },
				{ hero: '' },
				{ hero: '  ' },
				{ hero: { name: 'Keth' } },
				{ hero: 'x'.repeat(101) },
				{ label: null },
				{ label: 'x'.repeat(101) },
				{ dice: 'dice' },
				{ dice: [], total: 2 },
				{ dice: [ null ] },
				{ dice: many, total: 23 },
				die(DieType.D10, 0),
				die(DieType.D10, 11),
				die(DieType.D6, 7),
				die(DieType.D3, 4),
				die(DieType.D10, 1.5),
				die(DieType.D10, '5'),
				die(DieType.D10, NaN),
				die('d20', 5),
				die('toString', 5),
				{ bonuses: null },
				{ bonuses: [ '2' ] },
				{ bonuses: [ 1e9 ], total: 1e9 + 15 },
				{ bonuses: Array(11).fill(0), total: 15 },
				{ total: 18 },
				{ total: '17' },
				{ tier: 0 },
				{ tier: 4 },
				{ tier: '3' },
				{ tier: undefined },
				{ critical: 1 },
				{ rerolled: 'yes' },
				{ rollState: 'Triple Edge' }
			].map(changes => ({ ...roll, ...changes }))
		].forEach(bad => expect(CampaignRollLogic.checkRoll(bad), JSON.stringify(bad)).toBeNull());
	});

	test('it says how a roll came out', () => {
		expect(CampaignRollLogic.formatTotal(roll)).toBe('7 + 8 + 2 = 17');
		expect(CampaignRollLogic.formatTotal({ ...roll, bonuses: [ 2, -3 ], total: 14 })).toBe('7 + 8 + 2 - 3 = 14');
		expect(CampaignRollLogic.formatTotal({ ...roll, dice: [ roll.dice[0] ], bonuses: [], total: 7 })).toBe('7');
		expect(CampaignRollLogic.getNotes(roll)).toEqual([ 'Tier 3' ]);
		expect(CampaignRollLogic.getNotes({ ...roll, tier: null, rerolled: true })).toEqual([ 'Rerolled' ]);
		expect(CampaignRollLogic.getNotes({ ...roll, rollState: RollState.DoubleEdge })).toEqual([ 'Double Edge', 'Tier 3' ]);
		expect(CampaignRollLogic.getNotes({ ...roll, rollState: RollState.DoubleBane, critical: true })).toEqual([ 'Critical', 'Tier 3' ]);
	});
});
