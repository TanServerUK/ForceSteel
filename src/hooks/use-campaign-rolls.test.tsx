import { CampaignLink, CampaignLinkContext } from '@/hooks/use-campaign-link';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { CampaignRoll } from '@/logic/campaign-dice-protocol';
import { DieRollPanel } from '@/components/panels/die-roll/die-roll-panel';
import { FactoryLogic } from '@/logic/factory-logic';
import { Hero } from '@/models/hero';
import { Monster } from '@/models/monster';
import { Options } from '@/models/options';
import { OptionsContext } from '@/contexts/data-context';
import { ReactNode } from 'react';
import { RollState } from '@/enums/roll-state';
import { renderToString } from 'react-dom/server';
import { useSendRoll } from '@/hooks/use-campaign-rolls';

// There's no page here, so nothing is drawn, and the buttons are pressed by calling what they call
const { buttons } = vi.hoisted(() => ({ buttons: [] as { children?: ReactNode, onClick?: () => void }[] }));
vi.mock('@/components/panels/dice-throw/dice-throw', () => ({ DiceThrow: () => null, MAX_DICE_THROWN: 5 }));
vi.mock('antd', async load => ({
	...await load<typeof import('antd')>(),
	Button: (props: { children?: ReactNode, onClick?: () => void }) => {
		buttons.push(props);
		return null;
	}
}));

const sent: CampaignRoll[] = [];
const link = { sendRoll: (roll: CampaignRoll) => sent.push(roll) } as unknown as CampaignLink;
const hero = { ...FactoryLogic.createHero(), id: 'keth', name: 'Keth' };
const monster = FactoryLogic.createMonster({ id: 'm1', name: 'Goblin', characteristics: [] } as unknown as Parameters<typeof FactoryLogic.createMonster>[0]);
const everythingOff: Partial<Options> = { showCampaignRolls: false, show3DDice: false, diceSound: false, motion: 'off' };

const render = (content: ReactNode, options: Partial<Options>) => renderToString(
	<OptionsContext value={{ ...FactoryLogic.createOptions(), ...options }}>
		<CampaignLinkContext value={link}>{content}</CampaignLinkContext>
	</OptionsContext>
);

const getSender = (options: Partial<Options>) => {
	let sender: ReturnType<typeof useSendRoll> | null = null;
	const Sender = () => {
		sender = useSendRoll();
		return null;
	};
	render(<Sender />, options);
	return sender!;
};

const pressRoll = (creature: Hero | Monster | null, options: Partial<Options>) => {
	render(<DieRollPanel type='Power Roll' label='Mind Spike' modifiers={[ 2 ]} rollState={RollState.Edge} creature={creature} onRollStateChange={() => undefined} />, options);
	buttons.find(b => b.children === 'Roll 2d10')!.onClick!();
};

beforeEach(() => {
	sent.length = 0;
	buttons.length = 0;
});

describe('useSendRoll', () => {
	test('a hero\'s roll is sent as it\'s made, whatever the user\'s settings are', () => {
		[ {}, { showCampaignRolls: false }, { show3DDice: false }, everythingOff ].forEach(options => {
			sent.length = 0;
			buttons.length = 0;
			pressRoll(hero, options);
			expect(sent).toHaveLength(1);
			expect(sent[0]).toMatchObject({ heroId: 'keth', kind: 'power-roll', label: 'Mind Spike', modifier: 4, revision: 0 });
			expect(sent[0].dice).toHaveLength(2);
			expect(sent[0].total).toBe(sent[0].dice[0].value + sent[0].dice[1].value + 4);
		});
	});

	test('every die is sent, however many there are', () => {
		const dice = [ 1, 2, 3, 3, 2, 1, 2 ].map(value => ({ sides: 3, value: value }));
		getSender(everythingOff).sendRoll(hero, { kind: 'gain', label: 'Gain Piety', dice: dice, modifier: 1 });
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({ dice: dice, total: 15 });
	});

	test('a monster\'s roll isn\'t sent, nor is one that isn\'t anyone\'s', () => {
		pressRoll(monster, {});
		buttons.length = 0;
		pressRoll(null, {});
		expect(sent).toEqual([]);
	});

	test('a roll that comes out differently is sent again once, and drawing it again sends nothing', () => {
		const sender = getSender({});
		const data = { kind: 'power-roll' as const, label: 'Mind Spike', dice: [ { sides: 10, value: 5 }, { sides: 10, value: 6 } ], modifier: 0, tier: 1 as const };
		sender.sendRoll(hero, data);
		sender.reviseRoll(hero, data);
		sender.reviseRoll(hero, data);
		expect(sent).toHaveLength(1);

		const withEdge = { ...data, modifier: 2, tier: 2 as const };
		sender.reviseRoll(hero, withEdge);
		sender.reviseRoll(hero, withEdge);
		expect(sent).toHaveLength(2);
		expect(sent[1]).toEqual({ ...sent[0], revision: 1, modifier: 2, total: 13, tier: 2 });

		// Rerolling is a new roll
		sender.sendRoll(hero, { ...withEdge, rerolled: true });
		expect(sent[2]).toMatchObject({ revision: 0, rerolled: true });
		expect(sent[2].rollId).not.toBe(sent[0].rollId);
	});
});
