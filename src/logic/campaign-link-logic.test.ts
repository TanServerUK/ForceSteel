import { describe, expect, test } from 'vitest';
import { CampaignLinkLogic } from '@/logic/campaign-link-logic';
import { FactoryLogic } from '@/logic/factory-logic';

describe('CampaignLinkLogic', () => {
	test('there\'s only a key while a Warehouse is in use', () => {
		const settings = { ...FactoryLogic.createConnectionSettings(), useManualWarehouse: true, warehouseToken: ' key ' };
		expect(CampaignLinkLogic.getKey(settings)).toBe('key');
		expect(CampaignLinkLogic.getKey({ ...settings, useManualWarehouse: false })).toBeNull();
		expect(CampaignLinkLogic.getKey({ ...settings, warehouseToken: '  ' })).toBeNull();
	});

	test('everyone with the same key gets the same room code, which doesn\'t give the key away', async () => {
		const code = await CampaignLinkLogic.getRoomCode('secret-key');
		// SHA-256 of 'forgesteel-campaign:secret-key'
		expect(code).toBe('d91d92df07630dcfa985fededa210bfc1b9eaececf1c4ba89b4b20ee6e66846f');
		expect(await CampaignLinkLogic.getRoomCode('  secret-key\n')).toBe(code);
		expect(await CampaignLinkLogic.getRoomCode('secret-kez')).not.toBe(code);
		expect(code).not.toContain('secret');
	});

	test('a hello is taken only if it\'s from the same version, and makes sense', () => {
		const hello = CampaignLinkLogic.createHello('ann', true);
		expect(CampaignLinkLogic.checkMessage(hello)).toEqual({ kind: 'hello', version: CampaignLinkLogic.VERSION, clientID: 'ann', reply: true });
		// Anything else sent with it is dropped
		expect(CampaignLinkLogic.checkMessage({ ...hello, reply: 'yes', extra: 1 })).toEqual({ ...hello, reply: false });
		[ null, 'hello', 5, [], {}, { ...hello, kind: 'other' }, { ...hello, version: CampaignLinkLogic.VERSION - 1 }, { ...hello, version: `${CampaignLinkLogic.VERSION}` }, { ...hello, clientID: 7 }, { ...hello, clientID: '' }, { ...hello, clientID: 'x'.repeat(65) } ]
			.forEach(message => expect(CampaignLinkLogic.checkMessage(message)).toBeNull());
	});

	test('each device is counted once, however many connections it has, and this one isn\'t', () => {
		expect(CampaignLinkLogic.getOthersCount({}, 'me')).toBe(0);
		expect(CampaignLinkLogic.getOthersCount({ p1: 'ann', p2: 'bob', p3: 'ann', p4: 'me' }, 'me')).toBe(2);
	});
});
