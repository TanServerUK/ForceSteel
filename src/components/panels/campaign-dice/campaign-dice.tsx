import { useEffect, useState } from 'react';
import { CampaignDiceLogic } from '@/logic/campaign-dice-logic';
import { CampaignRollLogic } from '@/logic/campaign-roll-logic';
import { DiceStage } from '@/graphics/dice/dice-stage';
import { DiceThrow } from '@/components/panels/dice-throw/dice-throw';
import { useCampaignLinkContext } from '@/hooks/use-campaign-link';
import { useOptions } from '@/contexts/data-context';

import './campaign-dice.scss';

// How long a roll's card is shown for
const CARD_MS = 5000;
// If dice haven't come to rest after this long, something has gone wrong; the card is shown anyway
const GIVE_UP_MS = 10000;
// How often to see whether this user's own dice are still in the air, and how long to leave them once they aren't
const CHECK_MS = 200;
const OWN_DICE_MS = 1500;
// How far down the page the dice are thrown from: where the card will be
const ORIGIN_TOP = 80;

/**
 * The rolls made for heroes by everyone else in the user's Warehouse campaign, one at a time: the dice are thrown, in this user's own style,
 * and once they land a card says whose roll it was and what it came to. The pointer goes through both to the page beneath.
 */
export const CampaignDice = () => {
	// (Turned off, whatever is being shown goes too, along with anything waiting)
	return useOptions().shareDiceRolls ? <SharedRolls /> : null;
};

const SharedRolls = () => {
	const link = useCampaignLinkContext();
	const show = useOptions().show3DDice;
	const [ state, setState ] = useState(CampaignDiceLogic.createState);
	const [ hidden, setHidden ] = useState(document.hidden);

	const subscribeRolls = link?.subscribeRolls;
	useEffect(() => {
		return subscribeRolls?.(roll => setState(current => CampaignDiceLogic.add(current, roll, Date.now())));
	}, [ subscribeRolls ]);

	useEffect(() => {
		const onVisibilityChange = () => setHidden(document.hidden);
		document.addEventListener('visibilitychange', onVisibilityChange);
		return () => document.removeEventListener('visibilitychange', onVisibilityChange);
	}, []);

	const current = state.current;
	// Nothing is drawn while the page is hidden, so dice would never land
	const canThrow = show && !hidden;

	// This user's own dice come first: the next roll's aren't thrown until they've landed
	const isWaiting = !current && (state.waiting.length > 0);
	useEffect(() => {
		if (!isWaiting) {
			return;
		}
		const start = () => setState(current => CampaignDiceLogic.start(current, Date.now(), canThrow));
		if (!canThrow || !DiceStage.isBusy()) {
			start();
			return;
		}
		let busyAt = Date.now();
		const timer = setInterval(() => {
			if (DiceStage.isBusy()) {
				busyAt = Date.now();
			} else if (Date.now() - busyAt >= OWN_DICE_MS) {
				clearInterval(timer);
				start();
			}
		}, CHECK_MS);
		return () => clearInterval(timer);
	}, [ isWaiting, canThrow ]);

	const id = current ? current.roll.id : null;
	const settled = !!current && current.settled;
	useEffect(() => {
		if ((id === null) || settled) {
			return;
		}
		const timer = setTimeout(() => setState(current => CampaignDiceLogic.settle(current, id)), canThrow ? GIVE_UP_MS : 0);
		return () => clearTimeout(timer);
	}, [ id, settled, canThrow ]);

	// While the page is hidden nobody has seen the card, so it's kept until they're back (unless that's so long that it's no use any more)
	useEffect(() => {
		if (!current || !settled || hidden) {
			return;
		}
		const timer = setTimeout(
			() => setState(state => CampaignDiceLogic.finish(state, current.roll.id)),
			CampaignDiceLogic.isTooOld(current, Date.now()) ? 0 : CARD_MS
		);
		return () => clearTimeout(timer);
	}, [ current, settled, hidden ]);

	const roll = current ? current.roll : null;
	const thrown = !!current && current.thrown && show;

	return (
		<>
			{
				roll && thrown ?
					<DiceThrow
						dice={roll.dice}
						origin={{ x: window.innerWidth / 2, y: ORIGIN_TOP }}
						onSettled={() => setState(current => CampaignDiceLogic.settle(current, roll.id))}
						getFlourish={() => CampaignRollLogic.getFlourish(roll)}
					/>
					: null
			}
			<div className='campaign-dice' role='status'>
				{
					roll && settled ?
						<div className='campaign-dice-card'>
							<div className='campaign-dice-title'><b>{roll.hero}</b>: {roll.label}</div>
							<div>{[ CampaignRollLogic.formatTotal(roll), ...CampaignRollLogic.getNotes(roll) ].join(', ')}</div>
						</div>
						: null
				}
			</div>
		</>
	);
};
