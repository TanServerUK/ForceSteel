import { CampaignRollLogic, CampaignRollOptions } from '@/logic/campaign-roll-logic';
import { Hero } from '@/models/hero';
import { Monster } from '@/models/monster';
import { Utils } from '@/utils/utils';
import { useCampaignLinkContext } from '@/hooks/use-campaign-link';
import { useOptions } from '@/contexts/data-context';

/**
 * Returns a function that shows a roll to everyone else in the user's Warehouse campaign, if the user wants that.
 * It does nothing for a roll that isn't a hero's.
 */
export const useShareRoll = () => {
	const link = useCampaignLinkContext();
	const share = useOptions().shareDiceRolls;

	return (creature: Hero | Monster | null, data: CampaignRollOptions) => {
		const roll = share ? CampaignRollLogic.createRoll(Utils.guid(), creature, data) : null;
		if (roll) {
			link?.sendRoll(roll);
		}
	};
};
