import { MessageAction, Room, clearUserIdentity, joinRoom } from 'trystero';
import { PlayerTransport, PlayerTransportEvents } from '@/services/player-link/player-transport';
import { Config } from '@/utils/config';
import { PlayerMessage } from '@/models/player-message';

const APP_ID = 'forgesteel';
// In development only: if this is 'true' in local storage, devices connect only through the relay server
const RELAY_ONLY_KEY = 'forgesteel-relay-only';

/**
 * A PlayerTransport between devices, using peer-to-peer WebRTC connections (Trystero).
 *
 * Devices find each other through Nostr relays (the signalling servers), using the room code;
 * after that, messages go directly between devices. Where a network blocks direct connections (such as most mobile data),
 * they go through the relay (TURN) server, if one is set up (see Config.getRelayServer); without one, those devices can't connect.
 */
export class TrysteroTransport<TMessage extends { kind: string } | { type: string } = PlayerMessage> implements PlayerTransport<TMessage> {
	private readonly room: Room;
	private readonly action: MessageAction<string>;
	private readonly errorHandlers = new Set<(code: string, message: string) => void>();

	/**
	 * @param appID keeps rooms used for different things apart
	 * @param freshIdentity whether to join as if this were a new device, so that a page that has already been connected can connect again.
	 * (Trystero otherwise keeps the same peer ID until the page reloads. The relays repeat the last minute's messages to it when it joins,
	 * so it answers connection details from last time, and the real ones are ignored until those time out.)
	 * It applies to everything with this app ID, so it's not for one that has another connection open
	 * @param signallingUrls the Nostr relays to find other devices through; without this, Trystero picks from its own.
	 * (Nothing to do with the relay (TURN) server, which is for after they've found each other)
	 */
	constructor(code: string, appID = APP_ID, freshIdentity = false, signallingUrls?: string[]) {
		if (freshIdentity) {
			// (The new identity is used from here on; only tidying up the old one takes time)
			clearUserIdentity(appID).catch(err => console.error(err));
		}
		// The code doubles as the password, so the relays can't read the connection details that devices exchange
		const relay = Config.getRelayServer();
		// For testing the relay (see `npm run live -- --relay-only`): connect only through it, never directly
		const relayOnly = import.meta.env.DEV && (localStorage.getItem(RELAY_ONLY_KEY) === 'true');
		this.room = joinRoom({
			appId: appID,
			password: code,
			turnConfig: relay ? [ relay ] : undefined,
			rtcConfig: relayOnly ? { iceTransportPolicy: 'relay' } : undefined,
			...(signallingUrls ? { relayConfig: { urls: signallingUrls } } : {})
		}, code);
		this.action = this.room.makeAction<string>('message');
		this.room.onError(error => this.reportError(error.code, error.message));
	}

	private reportError(code: string, message: string) {
		console.error(`Player link: ${code}: ${message}`);
		this.errorHandlers.forEach(handler => handler(code, message));
	}

	send(message: TMessage, to?: string | string[]) {
		if (Array.isArray(to) && (to.length === 0)) {
			return Promise.resolve();
		}

		return this.action
			.send(JSON.stringify(message), { target: to ?? null })
			.catch(err => this.reportError('send-failed', `Couldn't send ${'type' in message ? message.type : message.kind}: ${err}`));
	}

	subscribe(handler: (message: TMessage, from: string) => void) {
		return this.action.onMessage((data, context) => {
			let message: TMessage;
			try {
				message = JSON.parse(data) as TMessage;
			} catch (err) {
				this.reportError('bad-message', `Couldn't read a message from ${context.peerId}: ${err}`);
				return;
			}
			handler(message, context.peerId);
		});
	}

	subscribeEvents(events: PlayerTransportEvents) {
		const unsubscribers: (() => void)[] = [];
		if (events.onPeerJoin) {
			const onPeerJoin = events.onPeerJoin;
			unsubscribers.push(this.room.onPeerJoin(context => onPeerJoin(context.peerId)));
		}
		if (events.onPeerLeave) {
			const onPeerLeave = events.onPeerLeave;
			unsubscribers.push(this.room.onPeerLeave(context => onPeerLeave(context.peerId)));
		}
		if (events.onError) {
			const onError = events.onError;
			this.errorHandlers.add(onError);
			unsubscribers.push(() => this.errorHandlers.delete(onError));
		}
		return () => unsubscribers.forEach(unsubscribe => unsubscribe());
	}

	close() {
		this.room.leave().catch(err => console.error(err));
	}
}
