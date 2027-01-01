import { CAMPAIGN_DICE_RELAYS, CAMPAIGN_DICE_VERSION, CampaignHello, CampaignRoll, checkCampaignMessage, getCampaignRoomCode } from '@/logic/campaign-dice-protocol';
import { describe, expect, test } from 'vitest';
import protocol from '@/logic/campaign-dice-protocol.md?raw';
import trystero from '../../node_modules/trystero/package.json';

const roll: CampaignRoll = {
	v: 1,
	type: 'roll',
	rollId: 'r1',
	revision: 0,
	heroId: 'h1',
	heroName: 'Keth',
	kind: 'power-roll',
	label: 'Mind Spike',
	dice: [ { sides: 10, value: 7 }, { sides: 10, value: 8 } ],
	modifier: 2,
	total: 17,
	tier: 3,
	critical: false,
	outcome: null,
	rerolled: false
};

describe('CAMPAIGN_DICE_RELAYS', () => {
	test('there are five different secure addresses, ours first', () => {
		expect(CAMPAIGN_DICE_RELAYS).toHaveLength(5);
		expect(new Set(CAMPAIGN_DICE_RELAYS).size).toBe(5);
		CAMPAIGN_DICE_RELAYS.forEach(url => expect(url).toMatch(/^wss:\/\/[a-z0-9.-]+$/));
		expect(CAMPAIGN_DICE_RELAYS[0]).toBe('wss://relay.tanserver.uk');
	});
});

describe('Trystero', () => {
	// The Owlbear bridge is in another repo and pins its own copy; the daily upstream sync runs this before it pushes
	test('the installed version is the one that campaign-dice-protocol.md names', () => {
		const documented = protocol.match(/\| Library \|.*\*\*(\d+\.\d+\.\d+)\*\*/)?.[1];
		expect(trystero.version, [
			`Trystero ${trystero.version} is installed, but campaign-dice-protocol.md says ${documented}.`,
			'Different versions might not connect to each other, so the Owlbear bridge could stop getting rolls.',
			`Check that campaign dice work with ${trystero.version}, then change the version in campaign-dice-protocol.md and in the bridge (forgesteel-obr-bridge) together.`
		].join(' ')).toBe(documented);
	});
});

describe('getCampaignRoomCode', () => {
	test('everyone with the same key gets the same room, which doesn\'t give the key away', async () => {
		// (The same made-up key as in campaign-dice-protocol.md)
		const code = await getCampaignRoomCode('example-campaign-key');
		expect(code).toBe('f6e07d6bbcec1bf431805f29940b78bf1835f41f04be81733c98e4f77e818e6b');
		expect(await getCampaignRoomCode('  example-campaign-key\n')).toBe(code);
		expect(await getCampaignRoomCode('example-campaign-kez')).not.toBe(code);
	});
});

describe('checkCampaignMessage', () => {
	test('a hello from either sort of client is taken, with or without the optional fields', () => {
		const hello: CampaignHello = { v: 1, type: 'hello', client: 'app' };
		expect(checkCampaignMessage(hello)).toEqual(hello);
		expect(checkCampaignMessage({ ...hello, client: 'bridge' })).toEqual({ ...hello, client: 'bridge' });
		expect(checkCampaignMessage({ ...hello, clientId: 'ann', reply: true })).toEqual({ ...hello, clientId: 'ann', reply: true });
		expect(checkCampaignMessage({ ...hello, reply: 'yes', extra: 1 })).toEqual(hello);
		[ { client: 'other' }, { client: undefined }, { clientId: 7 }, { clientId: '' }, { clientId: 'x'.repeat(101) }, { v: 2 }, { v: '1' }, { type: 'goodbye' } ]
			.forEach(changes => expect(checkCampaignMessage({ ...hello, ...changes })).toBeNull());
	});

	test('a roll of each kind comes through as it was sent', () => {
		const rolls: CampaignRoll[] = [
			roll,
			{ ...roll, revision: 3, rerolled: true, critical: true },
			{ ...roll, kind: 'saving-throw', dice: [ { sides: 10, value: 6 } ], modifier: 0, total: 6, tier: null, outcome: 'success' },
			{ ...roll, kind: 'gain', dice: Array.from({ length: 20 }, () => ({ sides: 8, value: 8 })), modifier: -1, total: 159, tier: null },
			{ ...roll, kind: 'expression', heroName: 'x'.repeat(60), label: 'x'.repeat(100) },
			{ ...roll, kind: 'dice', tier: null }
		];
		rolls.forEach(r => expect(checkCampaignMessage(JSON.parse(JSON.stringify(r)))).toEqual(r));
	});

	test('fields that aren\'t known are ignored, so either side can be updated first', () => {
		const later = { ...roll, colour: 'red', dice: roll.dice.map(d => ({ ...d, colour: 'red' })) };
		expect(checkCampaignMessage(later)).toEqual(roll);
	});

	test('anything that doesn\'t make sense is dropped', () => {
		const die = (sides: unknown, value: unknown) => ({ dice: [ { sides: sides, value: value } ], modifier: 0, total: value });
		const bad: unknown[] = [
			null,
			undefined,
			'roll',
			5,
			[],
			{},
			...[
				{ v: CAMPAIGN_DICE_VERSION + 1 },
				{ v: undefined },
				{ rollId: '' },
				{ rollId: 5 },
				{ rollId: 'x'.repeat(101) },
				{ revision: -1 },
				{ revision: 0.5 },
				{ revision: '0' },
				{ heroId: null },
				{ heroName: '' },
				{ heroName: '  ' },
				{ heroName: { name: 'Keth' } },
				{ heroName: 'x'.repeat(61) },
				{ label: null },
				{ label: 'x'.repeat(101) },
				{ kind: 'other' },
				{ dice: 'dice' },
				{ dice: [], total: 2 },
				{ dice: [ null ] },
				{ dice: Array.from({ length: 21 }, () => ({ sides: 3, value: 1 })), total: 23 },
				die(10, 0),
				die(10, 11),
				die(6, 7),
				die(10, 1.5),
				die(10, '5'),
				die(10, NaN),
				die('10', 5),
				die(0, 0),
				die(1e9, 5),
				{ modifier: '2' },
				{ modifier: 1e9, total: 1e9 + 15 },
				{ total: 18 },
				{ total: '17' },
				{ tier: 0 },
				{ tier: 4 },
				{ tier: undefined },
				{ critical: 1 },
				{ outcome: 'maybe' },
				{ outcome: undefined },
				{ rerolled: 'yes' }
			].map(changes => ({ ...roll, ...changes }))
		];
		bad.forEach(message => expect(checkCampaignMessage(message), JSON.stringify(message)).toBeNull());
	});
});
