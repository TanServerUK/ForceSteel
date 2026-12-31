/**
 * Says this device is here, to the others using the same Warehouse campaign.
 */
export interface CampaignHello {
	kind: 'hello';
	version: number;
	/** Which device (or window) this is, for as long as its page is open; it stays the same when it reconnects */
	clientID: string;
	/** Whether to say hello back, to show the connection still works */
	reply: boolean;
}

/**
 * What devices using the same Warehouse campaign say to each other. There's no director: every device is the same.
 */
export type CampaignMessage = CampaignHello;
