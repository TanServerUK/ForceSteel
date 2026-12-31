import { CampaignHello, CampaignRoll } from '@/logic/campaign-dice-protocol';
import { ConnectionSettings } from '@/models/connection-settings';

/** For how long a roll is sent to anyone who connects, in case they were there but had lost their connection when it was made */
const RECENT_MS = 20000;

/** A roll this device has made */
export interface SentRoll {
	roll: CampaignRoll;
	sentAt: number;
}

/** What a connection said when it said hello */
export interface CampaignClient {
	client: CampaignHello['client'];
	id: string;
}

/**
 * The link between devices using the same Warehouse campaign, as plain functions.
 */
export class CampaignLinkLogic {
	/**
	 * The Warehouse key that everyone in the campaign shares, or null if a Warehouse isn't being used.
	 */
	static getKey = (settings: ConnectionSettings) => {
		return settings.useManualWarehouse ? (settings.warehouseToken.trim() || null) : null;
	};

	/**
	 * How many other devices are connected (not counting anything that only passes rolls on to another app).
	 * One that has reconnected can be there twice for a while, as its old connection goes, but is only counted once.
	 *
	 * @param clients each connection that has said hello, by peer ID
	 */
	static getOthersCount = (clients: Record<string, CampaignClient>, ownClientID: string) => {
		return new Set(Object.values(clients).filter(c => (c.client === 'app') && (c.id !== ownClientID)).map(c => c.id)).size;
	};

	/**
	 * Remember a roll that's being sent, so that it can be sent to anyone who connects soon after. Only the latest revision of each is kept.
	 */
	static addRecentRoll = (recent: SentRoll[], roll: CampaignRoll, now: number): SentRoll[] => {
		return [ ...CampaignLinkLogic.getRecentRolls(recent, now).filter(r => r.roll.rollId !== roll.rollId), { roll: roll, sentAt: now } ];
	};

	/**
	 * The rolls to send to someone who has just connected.
	 */
	static getRecentRolls = (recent: SentRoll[], now: number) => recent.filter(r => (now - r.sentAt) <= RECENT_MS);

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
