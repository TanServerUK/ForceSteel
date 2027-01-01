// Checks the relays that campaign dice can use: whether each one passes a message from one connection to another, and how fast.
// Usage: node scripts/check-relays.mjs [rounds] [relay address ...]
// Needs Node 22 or later. It sends the same kind of short-lived message that Trystero does, with made-up contents.
import { createHash, randomBytes } from 'node:crypto';
import { schnorr } from '@noble/secp256k1';

const CURRENT = [ 'wss://nostr.chaima.info', 'wss://yabu.me', 'wss://relay.nostr.com', 'wss://relay.nostr.net', 'wss://relay.masize.com' ];
// Your own relay only accepts browsers from your sites, so say we're one
const ORIGIN = 'https://forgesteel.tanserver.uk';
const TIMEOUT_MS = 5000;
const GAP_MS = 3000;

const args = process.argv.slice(2);
const rounds = /^\d+$/.test(args[0] ?? '') ? Number(args.shift()) : 10;
const relays = args.length > 0 ? args : CURRENT;

const hex = bytes => Buffer.from(bytes).toString('hex');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

const createEvent = async topic => {
	const { secretKey, publicKey } = schnorr.keygen();
	const event = { kind: 20000 + Math.floor(Math.random() * 10000), tags: [ [ 'x', topic ] ], created_at: Math.floor(Date.now() / 1000), content: 'test', pubkey: hex(publicKey) };
	const id = createHash('sha256').update(JSON.stringify([ 0, event.pubkey, event.created_at, event.kind, event.tags, event.content ])).digest();
	return { ...event, id: hex(id), sig: hex(await schnorr.signAsync(id, secretKey)) };
};

const open = (url, onMessage) => new Promise((resolve, reject) => {
	const socket = new WebSocket(url, { headers: { origin: ORIGIN } });
	socket.onopen = () => resolve(socket);
	socket.onerror = () => reject(new Error('could not connect'));
	socket.onmessage = e => onMessage(JSON.parse(e.data), socket);
});

// One message, from a sender to a listener, each with its own connection; the time it took, or an error
const tryOnce = async url => {
	const sockets = [];
	let timer;
	try {
		const event = await createEvent(hex(randomBytes(16)));
		const passed = (async () => {
			let heard, ready;
			const arrived = new Promise((resolve, reject) => {
				heard = m => {
					if ((m[0] === 'EVENT') && (m[2].id === event.id)) {
						resolve();
					} else if (m[0] === 'CLOSED') {
						reject(new Error(m[2] || 'refused to listen'));
					} else if ((m[0] === 'OK') && !m[2]) {
						reject(new Error(m[3] || 'refused the message'));
					}
				};
			});
			arrived.catch(() => undefined);
			const listening = new Promise(resolve => ready = resolve);
			const listener = await open(url, m => m[0] === 'EOSE' ? ready() : heard(m));
			sockets.push(listener);
			const sender = await open(url, m => heard(m));
			sockets.push(sender);
			listener.send(JSON.stringify([ 'REQ', 'test', { kinds: [ event.kind ], since: event.created_at - 60, '#x': [ event.tags[0][1] ] } ]));
			await Promise.race([ listening, arrived ]);
			const start = performance.now();
			sender.send(JSON.stringify([ 'EVENT', event ]));
			await arrived;
			return performance.now() - start;
		})();
		passed.catch(() => undefined);
		const timeout = new Promise((_, reject) => timer = setTimeout(() => reject(new Error('timed out')), TIMEOUT_MS));
		return { ms: await Promise.race([ passed, timeout ]) };
	} catch (err) {
		return { error: err.message };
	} finally {
		clearTimeout(timer);
		sockets.forEach(s => s.close());
	}
};

const results = await Promise.all(relays.map(async url => {
	const tries = [];
	for (let n = 0; n < rounds; ++n) {
		tries.push(await tryOnce(url));
		if (n < rounds - 1) {
			await pause(GAP_MS);
		}
	}
	const times = tries.filter(t => t.ms !== undefined).map(t => t.ms).sort((a, b) => a - b);
	return {
		relay: url,
		worked: `${times.length}/${rounds}`,
		'typical ms': times.length > 0 ? Math.round(times[Math.floor(times.length / 2)]) : '-',
		'slowest ms': times.length > 0 ? Math.round(times[times.length - 1]) : '-',
		problem: [ ...new Set(tries.filter(t => t.error).map(t => t.error)) ].join('; ')
	};
}));
console.table(results.sort((a, b) => parseInt(b.worked) - parseInt(a.worked) || (Number(a['typical ms']) || 1e9) - (Number(b['typical ms']) || 1e9)));
