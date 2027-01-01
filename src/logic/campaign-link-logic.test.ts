import { describe, expect, test } from 'vitest';
import { CampaignLinkLogic } from '@/logic/campaign-link-logic';
import { CampaignRoll } from '@/logic/campaign-dice-protocol';
import { FactoryLogic } from '@/logic/factory-logic';

describe('CampaignLinkLogic', () => {
	test('there\'s only a key while a Warehouse is in use', () => {
		const settings = { ...FactoryLogic.createConnectionSettings(), useManualWarehouse: true, warehouseToken: ' key ' };
		expect(CampaignLinkLogic.getKey(settings)).toBe('key');
		expect(CampaignLinkLogic.getKey({ ...settings, useManualWarehouse: false })).toBeNull();
		expect(CampaignLinkLogic.getKey({ ...settings, warehouseToken: '  ' })).toBeNull();
	});

	test('each app is counted once, however many connections it has; bridges and this device aren\'t', () => {
		const app = (id: string) => ({ client: 'app' as const, id: id });
		expect(CampaignLinkLogic.getOthersCount({}, 'me')).toBe(0);
		expect(CampaignLinkLogic.getOthersCount({ p1: app('ann'), p2: app('bob'), p3: app('ann'), p4: app('me'), p5: { client: 'bridge', id: 'p5' } }, 'me')).toBe(2);
	});

	test('someone who connects is sent the latest revision of each recent roll', () => {
		const roll = (id: string, revision: number) => ({ rollId: id, revision: revision }) as CampaignRoll;
		let recent = CampaignLinkLogic.addRecentRoll([], roll('a', 0), 0);
		recent = CampaignLinkLogic.addRecentRoll(recent, roll('b', 0), 10000);
		recent = CampaignLinkLogic.addRecentRoll(recent, roll('b', 1), 12000);
		expect(CampaignLinkLogic.getRecentRolls(recent, 15000).map(r => r.roll)).toEqual([ roll('a', 0), roll('b', 1) ]);
		expect(CampaignLinkLogic.getRecentRolls(recent, 25000).map(r => r.roll)).toEqual([ roll('b', 1) ]);
		expect(CampaignLinkLogic.getRecentRolls(recent, 60000)).toEqual([]);
	});
});
