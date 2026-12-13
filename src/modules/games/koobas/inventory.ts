import { canDrop, cannotBuy, canUseSupply, type Action, type Run } from './game'
import { effect, equipped, items, pack, packSize, type ItemName } from './items'
import type { WindowAction, WindowEntry, WindowPage } from './window'

function preview(run: Run, id: ItemName) {
    const { kind } = items[id]
    const current = kind === 'weapon' || kind === 'armour' ? run.player[kind] : undefined
    if (current && current !== id) return `${effect(id)}\n${items[current].name} · ${effect(current)}`
    return effect(id)
}

export function inventoryPage(run: Run, commit: (action: Action) => void, aim: () => void): WindowPage {
    const { player } = run
    const carried = pack(player)
    const worn = equipped(player)
    const full = carried.length >= packSize
    const menu: WindowEntry[] = [...carried, ...worn].map(item => {
        const { glyph, name, kind } = items[item]
        const active = worn.includes(item)
        const count = player.inventory[item]
        const verb = active ? 'Remove' : kind !== 'supply' ? 'Equip' : item === 'stone' ? 'Throw' : 'Use'
        const disabled = kind === 'supply' ? !canUseSupply(run, item) : active && full
        const actions: WindowAction[] = [{
            key: 'Enter', label: `Enter ${verb}`, disabled,
            run: item === 'stone' ? aim : () => commit({ type: 'use', item }),
        }]
        if (!active) actions.push({
            key: 'd', label: 'D Drop', run: () => commit({ type: 'drop', item }),
            disabled: !canDrop(run, item),
        })
        return {
            label: `${glyph} ${name}`,
            value: active ? 'Equipped' : count > 1 ? `×${count}` : '',
            detail: preview(run, item) + (active && full ? '\nPack full' : ''),
            actions,
        }
    })
    return {
        title: `Pack ${carried.length}/${packSize}`,
        rows: menu.length ? [] : [['·', 'Empty']],
        menu,
    }
}

export function merchantPage(run: Run, commit: (action: Action) => void): WindowPage {
    const gold = run.player.inventory['gold-coin']
    const menu: WindowEntry[] = (run.merchant?.stock ?? []).map(item => {
        const { glyph, name, price } = items[item]
        const reason = cannotBuy(run, item)
        return {
            label: `${glyph} ${name}`,
            value: `${price} gold`,
            detail: preview(run, item) + (reason ? `\n${reason}` : ''),
            actions: [{
                key: 'Enter', label: 'Enter Buy', disabled: !!reason,
                run: () => commit({ type: 'buy', item }),
            }],
        }
    })
    return { title: `${gold} gold`, rows: menu.length ? [] : [['·', 'Sold out']], menu }
}
