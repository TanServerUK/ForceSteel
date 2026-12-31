import { CampaignDiceLogic, CampaignDiceState } from '@/logic/campaign-dice-logic';
import { describe, expect, test } from 'vitest';
import { CampaignRoll } from '@/models/campaign-message';
import { DieType } from '@/enums/die-type';
import { RollState } from '@/enums/roll-state';

const roll = (id: string): CampaignRoll => ({
	id: id,
	hero: 'Keth',
	label: 'Might Test',
	dice: [ { type: DieType.D10, value: 5 } ],
	bonuses: [],
	total: 5,
	tier: 1,
	critical: false,
	rollState: RollState.Standard,
	rerolled: false
});
const add = (state: CampaignDiceState, ids: string[], now = 0) => ids.reduce((s, id) => CampaignDiceLogic.add(s, roll(id), now), state);

describe('CampaignDiceLogic', () => {
	test('rolls are shown one at a time, in the order they arrived', () => {
		let state = add(CampaignDiceLogic.createState(), [ 'a', 'b', 'c' ]);
		const shown: string[] = [];
		while (state.waiting.length > 0) {
			state = CampaignDiceLogic.start(state, 0, true);
			const id = state.current!.roll.id;
			shown.push(id);
			expect(state.current!.settled).toBe(false);
			// The next one waits for this one to finish
			expect(CampaignDiceLogic.start(state, 0, true)).toBe(state);
			state = CampaignDiceLogic.settle(state, id);
			expect(state.current!.settled).toBe(true);
			state = CampaignDiceLogic.finish(state, id);
		}
		expect(shown).toEqual([ 'a', 'b', 'c' ]);
	});

	test('a roll that arrives twice is shown once, even if it\'s been and gone', () => {
		let state = add(CampaignDiceLogic.createState(), [ 'a', 'a' ]);
		expect(state.waiting).toHaveLength(1);
		state = CampaignDiceLogic.start(state, 0, true);
		expect(add(state, [ 'a' ])).toBe(state);
		state = CampaignDiceLogic.finish(state, 'a');
		expect(add(state, [ 'a' ])).toBe(state);
	});

	test('while dice can\'t be thrown (the page is hidden, say) there\'s only the card', () => {
		const state = CampaignDiceLogic.start(add(CampaignDiceLogic.createState(), [ 'a' ]), 0, false);
		expect(state.current).toMatchObject({ thrown: false, settled: true });
	});

	test('rolls that are too old are dropped', () => {
		const state = add(add(CampaignDiceLogic.createState(), [ 'a', 'b' ], 0), [ 'c' ], 50000);
		expect(CampaignDiceLogic.start(state, 61000, true).current!.roll.id).toBe('c');
		expect(CampaignDiceLogic.start(state, 200000, true)).toMatchObject({ current: null, waiting: [] });
	});

	test('only so many rolls wait, and the newest are the ones kept', () => {
		const state = add(CampaignDiceLogic.createState(), Array.from({ length: 500 }, (_, n) => `r${n}`));
		expect(state.waiting).toHaveLength(20);
		expect(state.waiting[19].roll.id).toBe('r499');
		expect(state.seen.length).toBeLessThanOrEqual(200);
	});

	test('dice from a roll that has already gone don\'t affect the one being shown', () => {
		const state = CampaignDiceLogic.start(add(CampaignDiceLogic.createState(), [ 'b' ]), 0, true);
		expect(CampaignDiceLogic.settle(state, 'a')).toBe(state);
		expect(CampaignDiceLogic.finish(state, 'a')).toBe(state);
	});
});
