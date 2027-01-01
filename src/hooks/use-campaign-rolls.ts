import { CampaignRollData, CampaignRollLogic } from '@/logic/campaign-roll-logic';
import { CampaignRoll } from '@/logic/campaign-dice-protocol';
import { Hero } from '@/models/hero';
import { Monster } from '@/models/monster';
import { Utils } from '@/utils/utils';
import { useCampaignLinkContext } from '@/hooks/use-campaign-link';
import { useRef } from 'react';

/**
 * Sends rolls to everyone else in the user's Warehouse campaign. A hero's rolls are always sent, whatever the user's settings are; nothing else ever is.
 * Nothing that goes wrong here affects the roll itself.
 */
export const useSendRoll = () => {
	const link = useCampaignLinkContext();
	// The last roll as it was sent
	const lastRef = useRef<CampaignRoll | null>(null);

	const send = (roll: CampaignRoll) => {
		lastRef.current = roll;
		link?.sendRoll(roll);
	};

	return {
		/** Dice have been rolled (or rerolled). Call this as they're thrown, not when they land */
		sendRoll: (creature: Hero | Monster | null, data: CampaignRollData) => {
			lastRef.current = null;
			const roll = CampaignRollLogic.createRoll(Utils.guid(), creature, data);
			if (roll) {
				send(roll);
			}
		},
		/** The last roll might come out differently now, with the same dice. It's only sent if it does, so this can be called at any time */
		reviseRoll: (creature: Hero | Monster | null, data: CampaignRollData) => {
			const latest = lastRef.current ? CampaignRollLogic.createRoll(lastRef.current.rollId, creature, data) : null;
			const revision = lastRef.current && latest ? CampaignRollLogic.getRevision(lastRef.current, latest) : null;
			if (revision) {
				send(revision);
			}
		}
	};
};
