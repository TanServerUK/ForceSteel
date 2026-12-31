import { CampaignMessage, CampaignRoll } from '@/models/campaign-message';
import { CampaignRollLogic } from '@/logic/campaign-roll-logic';
import { ConnectionSettings } from '@/models/connection-settings';

// Keeps the room code from being the hash of the key alone
const ROOM_PREFIX = 'forgesteel-campaign:';
const MAX_CLIENT_ID_LENGTH = 64;

/**
 * The link between devices using the same Warehouse campaign, as plain functions.
 */
export class CampaignLinkLogic {
	/** Devices only understand others on the same version; change this whenever the messages change */
	static readonly VERSION = 2;

	/**
	 * The Warehouse key that everyone in the campaign shares, or null if a Warehouse isn't being used.
	 */
	static getKey = (settings: ConnectionSettings) => {
		return settings.useManualWarehouse ? (settings.warehouseToken.trim() || null) : null;
	};

	/**
	 * The code of the room that devices with this key meet in: the same for all of them, but the key can't be worked out from it.
	 * It lets anyone who has it into the room, so (like the key) it's never shown, logged or sent.
	 */
	static getRoomCode = async (key: string) => {
		const bytes = new TextEncoder().encode(`${ROOM_PREFIX}${key.trim()}`);
		const hash = await crypto.subtle.digest('SHA-256', bytes);
		return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
	};

	static createHello = (clientID: string, reply: boolean): CampaignMessage => {
		return { kind: 'hello', version: CampaignLinkLogic.VERSION, clientID: clientID, reply: reply };
	};

	static createRollMessage = (roll: CampaignRoll): CampaignMessage => {
		return { kind: 'roll', version: CampaignLinkLogic.VERSION, roll: roll };
	};

	/**
	 * Check something another device sent; returns a tidy copy, or null if it should be ignored.
	 */
	static checkMessage = (message: unknown): CampaignMessage | null => {
		if (!message || (typeof message !== 'object')) {
			return null;
		}
		const m = message as Record<string, unknown>;
		if (m.version !== CampaignLinkLogic.VERSION) {
			return null;
		}
		if (m.kind === 'roll') {
			const roll = CampaignRollLogic.checkRoll(m.roll);
			return roll ? CampaignLinkLogic.createRollMessage(roll) : null;
		}
		if (m.kind !== 'hello') {
			return null;
		}
		if ((typeof m.clientID !== 'string') || (m.clientID.length === 0) || (m.clientID.length > MAX_CLIENT_ID_LENGTH)) {
			return null;
		}
		return CampaignLinkLogic.createHello(m.clientID, m.reply === true);
	};

	/**
	 * How many other devices are connected. One that has reconnected can be there twice for a while, as its old connection goes, but is only counted once.
	 *
	 * @param clients the client ID of each connection that has said hello, by peer ID
	 */
	static getOthersCount = (clients: Record<string, string>, ownClientID: string) => {
		return new Set(Object.values(clients).filter(id => id !== ownClientID)).size;
	};

	/**
	 * What to tell the user about a connection error; null for one that isn't worth telling them about.
	 */
	static getErrorText = (code: string) => {
		switch (code) {
			case 'insecure':
				return 'Your browser only allows connections to your campaign over https.';
			case 'relay-failed':
				return 'Can\'t reach the servers that connect you to your campaign.';
			case 'peer-connect-failed':
				return 'Couldn\'t connect to someone in your campaign; one of your networks may not allow it.';
			case 'join-failed':
			case 'identity-failed':
			case 'handshake-failed':
				return 'Couldn\'t connect to your campaign.';
		}
		return null;
	};
}
