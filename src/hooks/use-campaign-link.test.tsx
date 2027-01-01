import { CAMPAIGN_DICE_APP_ID, CAMPAIGN_DICE_RELAYS, getCampaignRoomCode } from '@/logic/campaign-dice-protocol';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { FactoryLogic } from '@/logic/factory-logic';
import { TrysteroTransport } from '@/services/player-link/trystero-transport';
import { renderToString } from 'react-dom/server';
import { useCampaignLink } from '@/hooks/use-campaign-link';

const { joinRoom } = vi.hoisted(() => ({ joinRoom: vi.fn() }));
vi.mock('trystero', () => ({ joinRoom: joinRoom, clearUserIdentity: () => Promise.resolve() }));
// There's no page here, so effects wouldn't run
vi.mock('react', async load => ({ ...await load<typeof import('react')>(), useEffect: (effect: () => void) => effect() }));

beforeEach(() => {
	vi.useFakeTimers();
	vi.stubGlobal('localStorage', { getItem: () => null });
	vi.stubGlobal('window', new EventTarget());
	vi.stubGlobal('document', new EventTarget());
	joinRoom.mockReset().mockReturnValue({
		makeAction: () => ({ onMessage: () => undefined }),
		onError: () => undefined,
		onPeerJoin: () => undefined,
		onPeerLeave: () => undefined
	});
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('the relays that devices find each other through', () => {
	test('a campaign uses the fixed list', async () => {
		const settings = { ...FactoryLogic.createConnectionSettings(), useManualWarehouse: true, warehouseHost: 'https://example.test', warehouseToken: 'example-campaign-key' };
		const Campaign = () => {
			useCampaignLink(settings, true);
			return null;
		};
		renderToString(<Campaign />);
		await vi.waitFor(() => expect(joinRoom).toHaveBeenCalledOnce());

		const code = await getCampaignRoomCode('example-campaign-key');
		expect(joinRoom).toHaveBeenCalledWith(expect.objectContaining({ appId: CAMPAIGN_DICE_APP_ID, password: code, relayConfig: { urls: CAMPAIGN_DICE_RELAYS } }), code);
	});

	test('a session leaves it to Trystero', () => {
		// (This is how use-player-host and use-player-join connect)
		new TrysteroTransport('ABCDEF');
		expect(joinRoom).toHaveBeenCalledOnce();
		expect(joinRoom.mock.calls[0][0]).toMatchObject({ appId: 'forgesteel', password: 'ABCDEF' });
		expect(joinRoom.mock.calls[0][0]).not.toHaveProperty('relayConfig');
	});
});
