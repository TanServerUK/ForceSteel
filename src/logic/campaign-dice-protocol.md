# Campaign dice protocol

Everyone using the same Warehouse key is in the same room, and every roll made for a hero is sent to everyone in it. There's no session, director or server: devices connect to each other directly.

[campaign-dice-protocol.ts](campaign-dice-protocol.ts) has the message types, the message checking and the room code. It has no imports, so it can be copied into another app as it is.

## Joining the room

| | |
|---|---|
| Library | [`trystero`](https://www.npmjs.com/package/trystero) **0.27.0**. Pin that exact version: others might not be able to connect to it |
| Strategy | Nostr: `import { joinRoom } from 'trystero'` |
| App ID | `forgesteel-campaign` (`CAMPAIGN_DICE_APP_ID`) |
| Room ID | the room code |
| Password | the room code again |
| Action name | `message` |
| Relays | `relayConfig: { urls: CAMPAIGN_DICE_RELAYS }`. Every app in the room must use this same list, so if it changes, change it in all of them. Without `relayConfig`, Trystero picks its own, which might not include any of these |

```ts
import { CAMPAIGN_DICE_APP_ID, CAMPAIGN_DICE_RELAYS, CampaignMessage, checkCampaignMessage, getCampaignRoomCode } from './campaign-dice-protocol';
import { joinRoom } from 'trystero';

const code = await getCampaignRoomCode(warehouseKey);
const room = joinRoom({ appId: CAMPAIGN_DICE_APP_ID, password: code, relayConfig: { urls: CAMPAIGN_DICE_RELAYS } }, code);
const action = room.makeAction<string>('message');

const hello: CampaignMessage = { v: 1, type: 'hello', client: 'bridge' };
room.onPeerJoin(context => action.send(JSON.stringify(hello), { target: context.peerId }));

action.onMessage((data, context) => {
	let message: CampaignMessage | null = null;
	try {
		message = checkCampaignMessage(JSON.parse(data));
	} catch {
		return;
	}
	if (message?.type === 'hello' && message.reply) {
		action.send(JSON.stringify(hello), { target: context.peerId });
	}
	if (message?.type === 'roll') {
		// Ignore it if this roll ID and revision (or a later one) has been seen; otherwise show it
	}
});
```

* **TURN server**: where a network blocks direct connections (such as most mobile data), a device needs a TURN server, given as `turnConfig` when joining. It's enough for one side of a connection to have one.
* **Joining again from the same page**: call `clearUserIdentity(CAMPAIGN_DICE_APP_ID)` just before `joinRoom`. Otherwise Trystero uses the same peer ID as last time, and the new connection can take a minute or more, as the relays repeat old messages to it.
* **HTTPS**: browsers only have the encryption this needs on `https` pages and `localhost`.

## The room code

The SHA-256 hash of the UTF-8 text `forgesteel-campaign:` followed by the key with any spaces around it trimmed, as 64 lowercase hex digits. Only the key is used, not the Warehouse's address.

To test it, this made-up key:

    example-campaign-key

gives this room code:

    f6e07d6bbcec1bf431805f29940b78bf1835f41f04be81733c98e4f77e818e6b

Anyone who has the room code can join the room, so treat it like the key: never show it, log it or send it.

## Messages

Each message is an object, turned into a string with `JSON.stringify` and sent as that string.

* `v` is the version, `1`. Messages in another version are ignored.
* Fields that aren't known are ignored, so a field can be added without a new version.
* Anything that isn't valid is dropped without a reply.

### Hello

Each side sends one to each device that connects. `client` is `app` for Forge Steel, and `bridge` for something that passes rolls on to another app. Only apps are counted in "N others connected".

```json
{ "v": 1, "type": "hello", "client": "bridge" }
```

There are two optional fields:

* `clientId` (text, up to 100 characters): which window this is. It stays the same when a window reconnects, so that it's only counted once.
* `reply` (`true`): asks for a hello back. Forge Steel sends this when a device wakes up, to see whether the connection still works; if nobody replies in 5 seconds, it connects again. A bridge should reply.

### Roll

| Field | |
|---|---|
| `rollId` | New for every throw, rerolls included. Up to 100 characters |
| `revision` | 0, then one more each time the total, tier or critical changes without the dice being thrown again |
| `heroId` | Up to 100 characters |
| `heroName` | Up to 60 characters |
| `kind` | `power-roll` (an ability or a test), `saving-throw`, `gain` (from the hero sheet), `expression` (a gain from the resources panel) or `dice` (from the footer) |
| `label` | What it was for. Up to 100 characters |
| `dice` | 1 to 20 dice, each with its `sides` (up to 1000) and the `value` it came to |
| `modifier` | Everything added to the dice, an edge or bane included. -1000 to 1000 |
| `total` | The dice plus the modifier. If it doesn't add up, the message is dropped |
| `tier` | 1, 2, 3 or `null`. A double edge or double bane changes this but not the total |
| `critical` | `true` or `false` |
| `outcome` | `success` or `failure` for a saving throw, otherwise `null` |
| `rerolled` | `true` if this is what an earlier roll became when one of its dice was rerolled |

Things to know:

* Rolls are sent as the dice are thrown, not when they land.
* **The same roll can arrive more than once.** A device sends its rolls from the last 20 seconds to anyone who connects, in case they had lost their connection. Ignore a roll ID and revision that has already been seen, and any revision older than the latest.
* A new revision has the same dice: change what's shown, but don't throw them again. Revision 0 might never arrive, if it was made before you connected.
* Device clocks differ, so messages have no time in them. Measure how old a roll is from when it arrived.
* Names and labels are typed by users. Show them as plain text.
* Everyone who has the key can send anything, so a roll is only as trustworthy as the people in the campaign.

An ability or a test:

```json
{ "v": 1, "type": "roll", "rollId": "b4c1", "revision": 0, "heroId": "h-keth", "heroName": "Keth", "kind": "power-roll", "label": "Mind Spike", "dice": [ { "sides": 10, "value": 7 }, { "sides": 10, "value": 8 } ], "modifier": 2, "total": 17, "tier": 3, "critical": false, "outcome": null, "rerolled": false }
```

The same roll, once the player remembers they had a bane:

```json
{ "v": 1, "type": "roll", "rollId": "b4c1", "revision": 1, "heroId": "h-keth", "heroName": "Keth", "kind": "power-roll", "label": "Mind Spike", "dice": [ { "sides": 10, "value": 7 }, { "sides": 10, "value": 8 } ], "modifier": 0, "total": 15, "tier": 2, "critical": false, "outcome": null, "rerolled": false }
```

A saving throw:

```json
{ "v": 1, "type": "roll", "rollId": "b4c2", "revision": 0, "heroId": "h-keth", "heroName": "Keth", "kind": "saving-throw", "label": "Saving throw", "dice": [ { "sides": 10, "value": 6 } ], "modifier": 0, "total": 6, "tier": null, "critical": false, "outcome": "success", "rerolled": false }
```

A gain from the hero sheet:

```json
{ "v": 1, "type": "roll", "rollId": "b4c3", "revision": 0, "heroId": "h-keth", "heroName": "Keth", "kind": "gain", "label": "Gain Clarity", "dice": [ { "sides": 3, "value": 2 } ], "modifier": 0, "total": 2, "tier": null, "critical": false, "outcome": null, "rerolled": false }
```

A gain from the resources panel, with its die rerolled:

```json
{ "v": 1, "type": "roll", "rollId": "b4c4", "revision": 0, "heroId": "h-keth", "heroName": "Keth", "kind": "expression", "label": "Gain Clarity", "dice": [ { "sides": 3, "value": 3 } ], "modifier": 1, "total": 4, "tier": null, "critical": false, "outcome": null, "rerolled": true }
```

Dice from the footer:

```json
{ "v": 1, "type": "roll", "rollId": "b4c5", "revision": 0, "heroId": "h-keth", "heroName": "Keth", "kind": "dice", "label": "2d10", "dice": [ { "sides": 10, "value": 4 }, { "sides": 10, "value": 6 } ], "modifier": 0, "total": 10, "tier": null, "critical": false, "outcome": null, "rerolled": false }
```
