import { ApiOutlined, WarningFilled } from '@ant-design/icons';
import { Tooltip } from 'antd';
import { useCampaignLinkContext } from '@/hooks/use-campaign-link';

import './campaign-status.scss';

/**
 * How many others are connected to the user's Warehouse campaign, and anything wrong with the connection (hover or tap to read it); nothing without a Warehouse.
 */
export const CampaignStatus = () => {
	const link = useCampaignLinkContext();
	if (!link || !link.active) {
		return null;
	}

	const words = `${link.others === 1 ? 'other' : 'others'} connected`;
	const text = `${link.others} ${words}`;
	return (
		<Tooltip title={link.error ? `${text}. ${link.error}` : `${text} to your campaign`} trigger={[ 'hover', 'click' ]}>
			<span className='campaign-status' role='status' aria-label={text}>
				{link.error ? <WarningFilled className='campaign-status-warning' aria-label={link.error} /> : <ApiOutlined />}
				<span>{link.others}</span>
				<span className='campaign-status-words'>{words}</span>
			</span>
		</Tooltip>
	);
};
