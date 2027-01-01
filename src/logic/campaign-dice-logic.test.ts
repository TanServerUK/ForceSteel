import { CampaignDiceLogic, CampaignDiceState } from '@/logic/campaign-dice-logic';
import { describe, expect, test } from 'vitest';
import { CampaignRoll } from '@/logic/campaign-dice-protocol';

const roll = (id: string, changes: Partial<CampaignRoll> = {}): CampaignRoll => ({
	v: 1,
	type: 'roll',
	rollId: id,
	revision: 0,
	heroId: 'keth',
	heroName: 'Keth',
	kind: 'power-roll',
	label: 'Might test',
	dice: [ { sides: 10, value: 5 }, { sides: 10, value: 6 } ],
	modifier: 0,
	total: 11,
	tier: 1,
	critical: false,
	outcome: null,
	rerolled: false,
	...changes
});
const add = (state: CampaignDiceState, ids: string[], now = 0) => ids.reduce((s, id) => CampaignDiceLogic.add(s, roll(id), now, true), state);
const empty = CampaignDiceLogic.createState();
const view = { hidden: false, ownDiceAt: null, canThrow: () => true };

describe('CampaignDiceLogic', () => {
	test('rolls are shown one at a time, in the order they arrived', () => {
		let state = add(empty, [ 'a', 'b', 'c' ]);
		const shown: string[] = [];
		while (state.waiting.length > 0) {
			state = CampaignDiceLogic.start(state, 0, view);
			const id = state.current!.roll.rollId;
			shown.push(id);
			expect(state.current!.settled).toBe(false);
			// The next one waits for this one to finish
			expect(CampaignDiceLogic.start(state, 0, view)).toBe(state);
			state = CampaignDiceLogic.settle(state, id);
			expect(state.current!.settled).toBe(true);
			state = CampaignDiceLogic.finish(state, id);
		}
		expect(shown).toEqual([ 'a', 'b', 'c' ]);
	});

	test('a roll and revision that have been seen are ignored, and so is an older revision', () => {
		let state = add(empty, [ 'a', 'a' ]);
		expect(state.waiting).toHaveLength(1);
		state = CampaignDiceLogic.add(state, roll('a', { revision: 2, tier: 2 }), 0, true);
		expect(CampaignDiceLogic.add(state, roll('a', { revision: 1, tier: 3 }), 0, true)).toBe(state);
		state = CampaignDiceLogic.finish(CampaignDiceLogic.start(state, 0, view), 'a');
		expect(add(state, [ 'a' ])).toBe(state);
		expect(CampaignDiceLogic.add(state, roll('a', { revision: 2 }), 0, true)).toBe(state);
	});

	test('a new revision changes the card, and the dice aren\'t thrown again', () => {
		const revised = roll('a', { revision: 1, tier: 2 });
		// Before its dice are thrown
		expect(CampaignDiceLogic.add(add(empty, [ 'a' ]), revised, 0, true).waiting.map(r => r.roll.tier)).toEqual([ 2 ]);

		// While they're in the air: they carry on (the array being the same one is what keeps them from being thrown again)
		const thrown = CampaignDiceLogic.start(add(empty, [ 'a' ]), 0, view);
		const inTheAir = CampaignDiceLogic.add(thrown, revised, 0, true);
		expect(inTheAir.current).toMatchObject({ settled: false, roll: { tier: 2 } });
		expect(inTheAir.current!.roll.dice).toBe(thrown.current!.roll.dice);
		expect(CampaignDiceLogic.settle(inTheAir, 'a').current).toMatchObject({ settled: true, roll: { tier: 2 } });

		// After the card has gone: it comes back
		const gone = CampaignDiceLogic.add(CampaignDiceLogic.finish(thrown, 'a'), revised, 30000, true);
		expect(CampaignDiceLogic.start(gone, 30000, view).current).toMatchObject({ thrown: false, settled: true, roll: { tier: 2 } });
	});

	test('nothing is shown with the option off, nor what arrived then once it\'s on again', () => {
		const off = CampaignDiceLogic.add(empty, roll('a'), 0, false);
		expect(off).toMatchObject({ current: null, waiting: [] });
		expect(add(off, [ 'a' ])).toBe(off);
		expect(CampaignDiceLogic.add(off, roll('a', { revision: 1 }), 0, true).waiting).toEqual([]);
		expect(add(off, [ 'b' ]).waiting).toHaveLength(1);
	});

	test('turning the option off clears what\'s being shown and what\'s waiting', () => {
		const state = CampaignDiceLogic.clear(CampaignDiceLogic.start(add(empty, [ 'a', 'b' ]), 0, view));
		expect(state).toMatchObject({ current: null, waiting: [] });
		expect(add(state, [ 'a', 'b' ]).waiting).toEqual([]);
	});

	test('nothing starts while the page is hidden; what isn\'t too old is shown when the user comes back', () => {
		const state = add(empty, [ 'a' ]);
		expect(CampaignDiceLogic.start(state, 0, { ...view, hidden: true })).toBe(state);
		expect(CampaignDiceLogic.start(state, 15000, view).current!.roll.rollId).toBe('a');
		// One whose card was up when they left
		const shown = CampaignDiceLogic.settle(CampaignDiceLogic.start(state, 0, view), 'a');
		expect(CampaignDiceLogic.comeBack(shown, 15000)).toBe(shown);
		expect(CampaignDiceLogic.comeBack(shown, 21000).current).toBeNull();
	});

	test('this user\'s own dice come first', () => {
		const state = add(empty, [ 'a' ]);
		expect(CampaignDiceLogic.start(state, 5000, { ...view, ownDiceAt: 5000 })).toBe(state);
		expect(CampaignDiceLogic.start(state, 6000, { ...view, ownDiceAt: 5000 })).toBe(state);
		expect(CampaignDiceLogic.start(state, 6500, { ...view, ownDiceAt: 5000 }).current).toMatchObject({ thrown: true, settled: false });
		// A card alone isn't in their way
		expect(CampaignDiceLogic.start(state, 5000, { ...view, ownDiceAt: 5000, canThrow: () => false }).current).toMatchObject({ thrown: false, settled: true });
	});

	test('rolls that have waited too long are dropped', () => {
		const state = add(add(empty, [ 'a', 'b' ], 0), [ 'c' ], 15000);
		expect(CampaignDiceLogic.start(state, 20001, view).current!.roll.rollId).toBe('c');
		expect(CampaignDiceLogic.start(state, 60000, view)).toMatchObject({ current: null, waiting: [] });
	});

	test('when rolls are piling up, the ones that have waited a while only have their cards shown', () => {
		const state = add(empty, [ 'a' ]);
		expect(CampaignDiceLogic.start(state, 10000, view).current!.thrown).toBe(true);
		expect(CampaignDiceLogic.start(state, 10001, view).current).toMatchObject({ thrown: false, settled: true });
	});

	test('only so many rolls wait, and the newest are the ones kept', () => {
		const state = add(empty, Array.from({ length: 500 }, (_, n) => `r${n}`));
		expect(state.waiting).toHaveLength(20);
		expect(state.waiting[19].roll.rollId).toBe('r499');
		expect(state.seen.length).toBeLessThanOrEqual(200);
	});
});
