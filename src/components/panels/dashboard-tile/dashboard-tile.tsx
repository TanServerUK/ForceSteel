import { ConditionType } from '@/enums/condition-type';
import { HeaderText } from '@/components/controls/header-text/header-text';
import { HealthGauge } from '@/components/panels/health-gauge/health-gauge';
import { Hero } from '@/models/hero';
import { HeroLogic } from '@/logic/hero-logic';
import { SelectablePanel } from '@/components/controls/selectable-panel/selectable-panel';

import './dashboard-tile.scss';

interface Props {
	hero: Hero;
	onSelect?: () => void;
}

export const DashboardTile = (props: Props) => {
	const { hero } = props;
	const staminaMax = HeroLogic.getStamina(hero);
	const recoveriesMax = HeroLogic.getRecoveries(hero);

	return (
		// The portrait fills the tile faintly, as it does on the hero list
		<SelectablePanel className='dashboard-tile' watermark={hero.picture || undefined} onSelect={props.onSelect}>
			<HeaderText level={1} className='dashboard-tile-name'>
				{hero.name || 'Unnamed Hero'}
			</HeaderText>
			<div className='dashboard-tile-body'>
				<HealthGauge
					stamina={
						staminaMax !== 0 ?
							{
								staminaMax: staminaMax,
								staminaDamage: hero.state.staminaDamage,
								staminaMin: HeroLogic.getDeadThreshold(hero),
								state: HeroLogic.getCombatState(hero)
							}
							: undefined
					}
					staminaTemp={{
						staminaTemp: hero.state.staminaTemp
					}}
					recoveries={{
						recoveriesMax: recoveriesMax,
						recoveriesUsed: hero.state.recoveriesUsed
					}}
				/>
				<div className='dashboard-tile-badges'>
					{
						HeroLogic.getHeroicResources(hero).map(hr => (
							<div key={hr.id} className='dashboard-tile-badge' style={{ backgroundColor: 'var(--fs-vital-resource)' }}>
								{hr.name}: {hr.value}
							</div>
						))
					}
					<div className='dashboard-tile-badge' style={{ backgroundColor: 'var(--fs-vital-surges)' }}>
						Surges: {hero.state.surges}
					</div>
				</div>
				{
					hero.state.conditions.length > 0 ?
						<div className='dashboard-tile-conditions'>
							{
								hero.state.conditions.map(c => (
									<div key={c.id} className='dashboard-tile-condition'>
										<div className='dashboard-tile-condition-name'>
											{(c.type === ConditionType.Custom) || (c.type === ConditionType.Quick) ? c.text : c.type}
										</div>
										<div className='dashboard-tile-condition-ends'>{c.ends}</div>
									</div>
								))
							}
						</div>
						: null
				}
			</div>
		</SelectablePanel>
	);
};
