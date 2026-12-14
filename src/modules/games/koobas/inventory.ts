import { canDrop, cannotBuy, cannotSell, canUseItem, type Action, type Run } from './game'
import { bindShortcut, emberHealth, equipped, isGear, items, offers, pack, salePrice, shortcutFor, type ItemName, type Offer, type Weapon } from './items'
import type { WindowAction, WindowDetail, WindowEntry, WindowPage } from './window'

function modifier(item: typeof items[Weapon]) {
    if ('bonus' in item) return `+${item.bonus} Unaware`
    if ('reach' in item) return `Reach ${item.reach}`
    if ('knockback' in item) return `Knockback ${item.knockback * 100}%`
}

function stat(text: string, change = 0): WindowDetail {
    if (!change) return { text }
    return { text, tone: change > 0 ? 'gain' : 'loss' }
}

function preview({ player }: Run, id: Offer): WindowDetail[] {
    const item = offers[id]
    if (item.kind === 'upgrade') {
        if ('health' in item) return [stat(`Max HP +${emberHealth(player)}`, 1)]
        return [stat(`Pack ${item.capacity} slots`, item.capacity - player.packSize)]
    }
    if (item.kind === 'weapon') {
        const current = player.weapon && items[player.weapon]
        const stats = [stat(`ATK ${item.damage}`, item.damage - (current?.damage ?? player.damage))]
        const next = modifier(item)
        const old = current && modifier(current)
        if (next) stats.push(stat(next, next === old ? 0 : 1))
        if (old && old !== next) stats.push(stat(old, -1))
        return stats
    }
    if (item.kind === 'armour') {
        const current = player.armour && items[player.armour]
        const block = current ? current.blockEvery - item.blockEvery : 1
        const stats = [stat(`Block 1 in ${item.blockEvery}`, block)]
        const sight = item.sight - (current?.sight ?? 0)
        if (item.sight || sight) stats.push(stat(`Sight ${item.sight}`, sight))
        return stats
    }
    if (item.kind === 'relic') {
        const gain = player.relics.some(relic => relic === id) ? 0 : 1
        if ('kills' in item) return [stat(`HP +${item.heal} / ${item.kills} kills`, gain)]
        if ('reflect' in item) return [stat(`Reflect ${item.reflect} damage`, gain)]
        return [stat(`ATK ×${item.factor}`, gain), stat(`Max HP ÷${item.factor}`, -gain)]
    }
    if ('effect' in item) return [stat(item.effect)]
    if ('range' in item) return [stat(`ATK ${item.damage} · Distraction`)]
    if ('sight' in item) return [stat(`Sight +${item.sight} · ${item.turns} turns`)]
    return [stat(`HP +${item.heal}`)]
}

export function inventoryPage(
    run: Run, commit: (action: Action) => void, useItem: (item: ItemName) => void, render: () => void,
): WindowPage {
    const { player } = run
    const carried = pack(player)
    const worn = equipped(player)
    const full = carried.length >= player.packSize
    const menu: WindowEntry[] = [...carried, ...worn].map(item => {
        const { glyph, name, kind } = items[item]
        const active = worn.includes(item)
        const count = player.inventory[item]
        const verb = active ? 'Remove' : isGear(item) ? 'Equip' : item === 'stone' ? 'Throw' : 'Use'
        const disabled = isGear(item) ? active && full : !canUseItem(run, item)
        const fullHealth = disabled && 'heal' in items[item] && kind === 'supply'
        const cap = player.relics.includes('heart') ? ' · Glass Heart' : ''
        const actions: WindowAction[] = []
        if (item !== 'gold-coin') actions.push({
            key: ' ', label: `Space ${verb}`, disabled,
            run: () => useItem(item),
        })
        if (!active) actions.push({
            key: 'd', label: 'D Drop', run: () => commit({ type: 'drop', item }),
            disabled: !canDrop(run, item),
        })
        return {
            id: item,
            label: `${glyph} ${name}`,
            get value() {
                if (active) return 'Equipped'
                const slot = shortcutFor(player, item)
                const quantity = kind === 'resource' || count > 1 ? `×${count}` : ''
                return [slot && `[${slot}]`, quantity].filter(Boolean).join(' ')
            },
            onKey(key) {
                if (!bindShortcut(player, key, item)) return false
                render()
                return true
            },
            detail: preview(run, item),
            note: active && full ? 'Pack full' : fullHealth ? `Full HP ${player.health}/${player.maxHealth}${cap}` : undefined,
            actions,
        }
    })
    return {
        title: `Pack ${carried.length}/${player.packSize}`,
        rows: menu.length ? [] : [['·', 'Empty']],
        menu,
    }
}

export function merchantPage(run: Run, commit: (action: Action) => void): WindowPage {
    const { player, merchant } = run
    const carried = pack(player)
    const stock = new Map<Offer, number>()
    for (const item of merchant?.stock ?? []) stock.set(item, (stock.get(item) ?? 0) + 1)

    function entry(action: Extract<Action, { type: 'buy' | 'sell' }>, count: number): WindowEntry {
        const { item, type } = action
        const { glyph, name } = offers[item]
        const price = action.type === 'buy' ? offers[item].price : salePrice(action.item)
        const reason = action.type === 'buy' ? cannotBuy(run, item) : cannotSell(run, action.item)
        return {
            id: `${type}-${item}`,
            label: `${glyph} ${name}${count > 1 ? ` ×${count}` : ''}`,
            value: reason === 'Equipped' ? reason : `${price} gold`,
            detail: preview(run, item),
            note: reason === 'Equipped' ? undefined : reason,
            actions: [{
                key: ' ', label: type === 'buy' ? 'Space Buy' : 'Space Sell', disabled: !!reason,
                run: () => commit(action),
            }],
        }
    }

    const menu = Array.from(stock, ([item, count]) => entry({ type: 'buy', item }, count))
    for (const item of [...carried, ...equipped(player)]) {
        if (item !== 'gold-coin') menu.push(entry({ type: 'sell', item }, player.inventory[item]))
    }
    return {
        title: `${player.inventory['gold-coin']} gold`,
        rows: [],
        menu,
        columns: [
            { title: 'Buy', empty: 'Sold out', start: 0 },
            { title: `Sell · Pack ${carried.length}/${player.packSize}`, empty: 'Empty', start: stock.size },
        ],
    }
}
