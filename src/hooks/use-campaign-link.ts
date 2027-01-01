import { CAMPAIGN_DICE_APP_ID, CAMPAIGN_DICE_RELAYS, CAMPAIGN_DICE_VERSION, CampaignHello, CampaignMessage, CampaignRoll, checkCampaignMessage, getCampaignRoomCode } from '@/logic/campaign-dice-protocol';
import { CampaignClient, CampaignLinkLogic, SentRoll } from '@/logic/campaign-link-logic';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { ConnectionSettings } from '@/models/connection-settings';
import { ReconnectLogic } from '@/logic/reconnect-logic';
import { TrysteroTransport } from '@/services/player-link/trystero-transport';
import { Utils } from '@/utils/utils';

// Which device (or window) this is, to the others; a new one each time the page loads
const CLIENT_ID = Utils.guid();

// How often to check on the connection
const CHECK_MS = 5000;
// If a check comes this late, the device has been asleep
const ASLEEP_MS = 20000;
// On waking up, how long the others have to answer before starting again with a fresh connection
const REPLY_MS = 5000;
// With nobody else there for this long, start again with a fresh connection, in case it's this end that has lost touch;
// each one that finds nobody waits twice as long before the next, up to the maximum
const RESTART_MS = 30000;
const RESTART_MAX_MS = 5 * 60000;
// How long an error is shown for, unless it happens again
const ERROR_MS = 2 * 60000;

const createHello = (reply: boolean): CampaignHello => ({ v: CAMPAIGN_DICE_VERSION, type: 'hello', client: 'app', clientId: CLIENT_ID, ...(reply ? { reply: true } : {}) });

/**
 * Connects this device to everyone else using the same Warehouse campaign (that is, the same Warehouse key), in the background.
 * There's no session, director or join code. Without a Warehouse, it does nothing.
 *
 * @param settings the connection settings in use; changing campaign leaves the old one's room and joins the new one's
 * @param active false in a window that shouldn't connect (a second screen)
 */
export const useCampaignLink = (settings: ConnectionSettings, active: boolean) => {
	const key = active ? CampaignLinkLogic.getKey(settings) : null;
	// Everyone who has said hello, by peer ID
	const [ clients, setClients ] = useState<Record<string, CampaignClient>>({});
	const [ error, setError ] = useState<string | null>(null);
	// Changing this starts a fresh connection
	const [ attempt, setAttempt ] = useState(0);
	// How many fresh connections in a row have found nobody
	const failuresRef = useRef(0);
	// Sends to everyone who's connected; null while there's no connection
	const sendRef = useRef<((message: CampaignMessage) => void) | null>(null);
	// This device's latest rolls, while there's a campaign to send them to. A roll made as the connection is being made again gets there this way
	const recentRef = useRef<SentRoll[] | null>(null);
	const rollHandlersRef = useRef(new Set<(roll: CampaignRoll) => void>());

	const sendRoll = useCallback((roll: CampaignRoll) => {
		if (!recentRef.current) {
			return;
		}
		recentRef.current = CampaignLinkLogic.addRecentRoll(recentRef.current, roll, Date.now());
		try {
			sendRef.current?.(roll);
		} catch (err) {
			console.error(err);
		}
	}, []);
	const subscribeRolls = useCallback((handler: (roll: CampaignRoll) => void) => {
		const handlers = rollHandlersRef.current;
		handlers.add(handler);
		return () => {
			handlers.delete(handler);
		};
	}, []);

	useEffect(() => {
		failuresRef.current = 0;
		recentRef.current = key ? [] : null;
		return () => {
			// (What was rolled in one campaign isn't sent to the next)
			recentRef.current = null;
			setError(null);
		};
	}, [ key ]);

	useEffect(() => {
		if (!key) {
			return;
		}

		let closed = false;
		let transport: TrysteroTransport<CampaignMessage> | null = null;
		let current: Record<string, CampaignClient> = {};
		let startedAt = Date.now();
		let checkedAt = Date.now();
		let heardAt = 0;
		let errorAt = 0;
		let replyTimer: ReturnType<typeof setTimeout> | null = null;
		const restartAfter = ReconnectLogic.getDelay(failuresRef.current, RESTART_MS, RESTART_MAX_MS);

		const updateClients = (next: Record<string, CampaignClient>) => {
			current = next;
			setClients(next);
		};

		const reportError = (code: string) => {
			const text = CampaignLinkLogic.getErrorText(code);
			if (text) {
				errorAt = Date.now();
				setError(text);
			}
		};

		const restart = () => {
			if (!closed) {
				setAttempt(n => n + 1);
			}
		};

		const start = (code: string) => {
			// (If the page has already left, or React is only trying the effect out, there's nothing to undo)
			if (closed) {
				return;
			}
			const link = new TrysteroTransport<CampaignMessage>(code, CAMPAIGN_DICE_APP_ID, true, CAMPAIGN_DICE_RELAYS);
			transport = link;
			sendRef.current = message => link.send(message);
			startedAt = Date.now();
			link.subscribe((received, from) => {
				const message = checkCampaignMessage(received);
				if (closed || !message) {
					return;
				}
				heardAt = Date.now();
				failuresRef.current = 0;
				setError(null);
				if (message.type === 'roll') {
					rollHandlersRef.current.forEach(handler => handler(message));
					return;
				}
				const id = message.clientId ?? from;
				if ((current[from]?.id !== id) || (current[from].client !== message.client)) {
					updateClients({ ...current, [from]: { client: message.client, id: id } });
				}
				if (message.reply) {
					link.send(createHello(false), from);
				}
			});
			link.subscribeEvents({
				onPeerJoin: peerID => {
					link.send(createHello(false), peerID);
					CampaignLinkLogic.getRecentRolls(recentRef.current ?? [], Date.now()).forEach(r => link.send(r.roll, peerID));
				},
				onPeerLeave: peerID => {
					if (!closed && current[peerID]) {
						updateClients(Object.fromEntries(Object.entries(current).filter(([ id ]) => id !== peerID)));
					}
				},
				onError: code => {
					if (!closed) {
						reportError(code);
					}
				}
			});
		};

		if (crypto.subtle) {
			getCampaignRoomCode(key)
				.then(start)
				// (What went wrong isn't logged, as it can have the room code in it)
				.catch(() => reportError('join-failed'));
		} else {
			reportError('insecure');
		}

		// The device has woken up, or is back online: if anyone is there they'll answer; if not, connect again
		const onWake = () => {
			if (closed || !transport || (document.visibilityState !== 'visible') || (Date.now() - startedAt < REPLY_MS)) {
				return;
			}
			const peerIDs = Object.keys(current);
			if (peerIDs.length === 0) {
				failuresRef.current = 0;
				restart();
			} else if (!replyTimer) {
				const askedAt = Date.now();
				transport.send(createHello(true), peerIDs);
				replyTimer = setTimeout(() => {
					replyTimer = null;
					if (heardAt < askedAt) {
						restart();
					}
				}, REPLY_MS);
			}
		};

		const timer = setInterval(() => {
			const now = Date.now();
			const asleep = (now - checkedAt) > ASLEEP_MS;
			checkedAt = now;
			if ((errorAt > 0) && (now - errorAt > ERROR_MS)) {
				errorAt = 0;
				setError(null);
			}
			if (asleep) {
				onWake();
			} else if (transport && (Object.keys(current).length === 0) && (now - startedAt > restartAfter)) {
				failuresRef.current += 1;
				restart();
			}
		}, CHECK_MS);

		// As the page closes, leave straight away, rather than leaving the others to find out the connection has gone
		const onPageHide = () => {
			transport?.close();
			transport = null;
			sendRef.current = null;
			updateClients({});
		};
		// A page that the browser kept, rather than loading it again
		const onPageShow = (event: PageTransitionEvent) => {
			if (event.persisted) {
				restart();
			}
		};
		document.addEventListener('visibilitychange', onWake);
		document.addEventListener('resume', onWake);
		window.addEventListener('online', onWake);
		window.addEventListener('pagehide', onPageHide);
		window.addEventListener('pageshow', onPageShow);

		return () => {
			closed = true;
			clearInterval(timer);
			if (replyTimer) {
				clearTimeout(replyTimer);
			}
			document.removeEventListener('visibilitychange', onWake);
			document.removeEventListener('resume', onWake);
			window.removeEventListener('online', onWake);
			window.removeEventListener('pagehide', onPageHide);
			window.removeEventListener('pageshow', onPageShow);
			transport?.close();
			sendRef.current = null;
			setClients({});
		};
	}, [ key, attempt ]);

	return {
		/** Whether this device is using a Warehouse campaign, so that it connects to others */
		active: !!key,
		/** How many other devices are connected */
		others: CampaignLinkLogic.getOthersCount(clients, CLIENT_ID),
		/** What's wrong with the connection, if anything is */
		error: error,
		/** Send a roll to everyone else in the campaign */
		sendRoll: sendRoll,
		/** Be told of each roll someone else in the campaign makes; returns a function that stops it */
		subscribeRolls: subscribeRolls
	};
};

export type CampaignLink = ReturnType<typeof useCampaignLink>;

export const CampaignLinkContext = createContext<CampaignLink | null>(null);

/**
 * The connection to everyone else using the same Warehouse campaign; null outside the app.
 */
export const useCampaignLinkContext = () => useContext(CampaignLinkContext);
