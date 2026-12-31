import { DiceThrow, MAX_DICE_THROWN } from '@/components/panels/dice-throw/dice-throw';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CampaignDiceLogic } from '@/logic/campaign-dice-logic';
import { CampaignRollLogic } from '@/logic/campaign-roll-logic';
import { DiceStage } from '@/graphics/dice/dice-stage';
import { useCampaignLinkContext } from '@/hooks/use-campaign-link';
import { useOptions } from '@/contexts/data-context';

import './campaign-dice.scss';

// How long a roll's card is shown for, and how long if there are others waiting
const CARD_MS = 5000;
const CARD_BUSY_MS = 2000;
// If dice haven't come to rest after this long, something has gone wrong; the card is shown anyway
const GIVE_UP_MS = 10000;
// While rolls are waiting, how often to see whether it's their turn
const CHECK_MS = 200;
// How far down the page the dice are thrown from: where the card will be
const ORIGIN_TOP = 80;

/**
 * The rolls made for heroes by everyone else in the user's Warehouse campaign, one at a time: the dice are thrown, in this user's own style,
 * and once they land a card says whose roll it was and what it came to. The pointer goes through both to the page beneath.
 * With the option off nothing is shown; the user's own rolls are sent all the same.
 */
export const CampaignDice = () => {
	const link = useCampaignLinkContext();
	const options = useOptions();
	const show = options.showCampaignRolls;
	const show3DDice = options.show3DDice;
	const [ state, setState ] = useState(CampaignDiceLogic.createState);
	const [ hidden, setHidden ] = useState(document.hidden);
	const ownDiceAt = useRef<number | null>(null);

	const subscribeRolls = link?.subscribeRolls;
	useEffect(() => {
		const unsubscribe = subscribeRolls?.(roll => setState(current => CampaignDiceLogic.add(current, roll, Date.now(), show)));
		return () => {
			unsubscribe?.();
			setState(CampaignDiceLogic.clear);
		};
	}, [ subscribeRolls, show ]);

	useEffect(() => {
		const onVisibilityChange = () => {
			setHidden(document.hidden);
			if (!document.hidden) {
				setState(current => CampaignDiceLogic.comeBack(current, Date.now()));
			}
		};
		document.addEventListener('visibilitychange', onVisibilityChange);
		return () => document.removeEventListener('visibilitychange', onVisibilityChange);
	}, []);

	const current = state.current;
	const isWaiting = !current && (state.waiting.length > 0);
	useEffect(() => {
		if (!isWaiting) {
			return;
		}
		const start = () => {
			if (DiceStage.isBusy()) {
				ownDiceAt.current = Date.now();
			}
			setState(current => CampaignDiceLogic.start(current, Date.now(), {
				hidden: hidden,
				ownDiceAt: ownDiceAt.current,
				canThrow: roll => show3DDice && (roll.dice.length <= MAX_DICE_THROWN) && (CampaignRollLogic.getDice(roll.dice) !== null)
			}));
		};
		start();
		const timer = setInterval(start, CHECK_MS);
		return () => clearInterval(timer);
	}, [ isWaiting, hidden, show3DDice ]);

	// Dice don't land while the page is hidden
	const canLand = show3DDice && !hidden;
	const id = current ? current.roll.rollId : null;
	const settled = !!current && current.settled;
	useEffect(() => {
		if ((id === null) || settled) {
			return;
		}
		const timer = setTimeout(() => setState(current => CampaignDiceLogic.settle(current, id)), canLand ? GIVE_UP_MS : 0);
		return () => clearTimeout(timer);
	}, [ id, settled, canLand ]);

	// While the page is hidden nobody has seen the card, so it's kept until they're back
	const isBusy = state.waiting.length > 0;
	useEffect(() => {
		if (!current || !settled || hidden) {
			return;
		}
		const timer = setTimeout(() => setState(state => CampaignDiceLogic.finish(state, current.roll.rollId)), isBusy ? CARD_BUSY_MS : CARD_MS);
		return () => clearTimeout(timer);
	}, [ current, settled, hidden, isBusy ]);

	const roll = current ? current.roll : null;
	// (Each new array is a new throw; a new revision of the roll has the same one)
	const values = (current && current.thrown && show3DDice) ? current.roll.dice : null;
	const dice = useMemo(() => values ? CampaignRollLogic.getDice(values) : null, [ values ]);

	return (
		<>
			{
				roll && dice ?
					<DiceThrow
						dice={dice}
						origin={{ x: window.innerWidth / 2, y: ORIGIN_TOP }}
						onSettled={() => setState(current => CampaignDiceLogic.settle(current, roll.rollId))}
						getFlourish={() => CampaignRollLogic.getFlourish(roll)}
					/>
					: null
			}
			<div className='campaign-dice' role='status'>
				{
					roll && settled ?
						<div className='campaign-dice-card'>
							<div className='campaign-dice-title'><b>{roll.heroName}</b>: {roll.label}</div>
							<div>{[ CampaignRollLogic.formatTotal(roll), ...CampaignRollLogic.getNotes(roll) ].join(', ')}</div>
						</div>
						: null
				}
			</div>
		</>
	);
};
