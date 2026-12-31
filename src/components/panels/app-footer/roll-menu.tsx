import { Button, Popover, Space } from 'antd';
import { DiceColor, DiceMarkingsColor } from '@/components/controls/dice-color/dice-color';
import { useDataManager, useOptions } from '@/contexts/data-context';
import { DiceThrow } from '@/components/panels/dice-throw/dice-throw';
import { DiceType } from '@/components/controls/dice-type/dice-type';
import { DieResult } from '@/models/die-result';
import { DieType } from '@/enums/die-type';
import { Expander } from '@/components/controls/expander/expander';
import { Hero } from '@/models/hero';
import { Options } from '@/models/options';
import { Random } from '@/utils/random';
import { ThunderboltOutlined } from '@ant-design/icons';
import { Toggle } from '@/components/controls/toggle/toggle';
import { Utils } from '@/utils/utils';
import { useSendRoll } from '@/hooks/use-campaign-rolls';
import { useState } from 'react';

const rolls: { label: string, die: DieType, sides: number, count: number }[] = [
	{ label: '2d10', die: DieType.D10, sides: 10, count: 2 },
	{ label: '1d10', die: DieType.D10, sides: 10, count: 1 },
	{ label: '1d3', die: DieType.D3, sides: 3, count: 1 },
	{ label: '1d6', die: DieType.D6, sides: 6, count: 1 }
];

interface Props {
	compact: boolean;
	// The hero on screen, if there is one: the roll is then theirs, and the rest of the user's campaign sees it
	hero: Hero | null;
}

/**
 * Bare dice, from anywhere in the app: the menu throws them and closes, and the dice themselves are the result.
 * (So the footer only shows it with the 3D dice option on: there's nowhere else here to show what was rolled.)
 */
export const RollMenu = (props: Props) => {
	const [ open, setOpen ] = useState<boolean>(false);
	const [ dice, setDice ] = useState<DieResult[] | null>(null);
	// (Not a copy: the footer is always there, and the settings can be changed elsewhere)
	const options = useOptions();
	const { sendRoll } = useSendRoll();

	const dataManager = useDataManager();
	const saveOptions = (options: Options) => {
		dataManager.saveOptions(options);
	};

	const roll = (label: string, die: DieType, sides: number, count: number) => {
		const dice = Array.from({ length: count }, () => ({ type: die, value: Random.die(sides) }));
		setDice(dice);
		sendRoll(props.hero, { kind: 'dice', label: label, dice: dice.map(d => ({ sides: sides, value: d.value })) });
		setOpen(false);
	};

	const setDiceType = (value: Options['diceStyle'] | '') => {
		const copy = Utils.copy(options);
		if (value === '') {
			copy.show3DDice = false;
		} else {
			copy.show3DDice = true;
			copy.diceStyle = value;
		}
		saveOptions(copy);
	};

	const setDiceColor = (value: string) => {
		const copy = Utils.copy(options);
		copy.diceColor = value;
		saveOptions(copy);
	};

	const setDiceMarkingsColor = (value: string | null) => {
		const copy = Utils.copy(options);
		copy.diceMarkingsColor = value;
		saveOptions(copy);
	};

	const setDiceSound = (value: boolean) => {
		const copy = Utils.copy(options);
		copy.diceSound = value;
		saveOptions(copy);
	};

	return (
		<>
			<Popover
				trigger='hover'
				// Long enough to come back from a list that opened beyond the menu's edge
				mouseLeaveDelay={0.6}
				open={open}
				onOpenChange={setOpen}
				content={
					<Space orientation='vertical' style={{ width: '100%' }}>
						<Space>
							{rolls.map(r => <Button key={r.label} data-for-dice={true} onClick={() => roll(r.label, r.die, r.sides, r.count)}>{r.label}</Button>)}
						</Space>
						<Expander title='Settings'>
							<DiceType value={options.diceStyle} markings={options.diceMarkingsColor} onChange={setDiceType} />
							<DiceColor value={options.diceColor} onChange={setDiceColor} />
							<DiceMarkingsColor style={options.diceStyle} value={options.diceMarkingsColor} onChange={setDiceMarkingsColor} />
							<Toggle label='Dice sounds' value={options.diceSound} onChange={setDiceSound} />
						</Expander>
					</Space>
				}
			>
				{/* Hovering opens it (and so does a touch); this is for the keyboard. It only ever opens it: a click on it once hovering has opened it mustn't close it */}
				<Button type='text' icon={<ThunderboltOutlined />} title='Roll' onClick={() => setOpen(true)}>
					{props.compact ? null : 'Roll'}
				</Button>
			</Popover>
			{dice ? <DiceThrow dice={dice} onSettled={() => undefined} /> : null}
		</>
	);
};
