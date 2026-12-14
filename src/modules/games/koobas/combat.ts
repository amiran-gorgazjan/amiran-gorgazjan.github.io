import { canEntitySeeTarget, distance, sameTile, seesPlayer, type Monster, type Position } from './entities'
import type { DamageSource, GameEvent, Run } from './game'
import { CAVE } from './enums'
import { getValueAt } from './layers'
import { cannotCarry, items, sight } from './items'
import { indexOf, steps, walk } from './paths'
import { randomAt } from './random'

function collectLoot(run: Run, monster: Monster, item: keyof Monster['inventory']) {
    const count = monster.inventory[item]
    if (!count) return 0
    if (!cannotCarry(run.player, item)) {
        run.player.inventory[item] += count
        return count
    }

    // Keep overflow reachable even if the creature was standing on another find.
    const { distances } = walk(run.cave.layer, monster.position)
    let nearest = -1
    for (let tile = 0; tile < distances.length; tile++) {
        if (distances[tile] < 0 || (nearest >= 0 && distances[tile] >= distances[nearest])) continue
        if (run.traps.has(tile) || run.ground.has(tile) || run.chest?.tile === tile || run.merchant?.tile === tile ||
            tile === indexOf(run.cave.end) || tile === indexOf(run.player.position)) continue
        nearest = tile
    }
    if (nearest >= 0) run.ground.set(nearest, { item, count })
    return 0
}

function kill(run: Run, monster: Monster, events: GameEvent[]) {
    const { player, monsters } = run
    monsters.splice(monsters.indexOf(monster), 1)
    run.kills++
    const gold = collectLoot(run, monster, 'gold-coin')
    const apples = collectLoot(run, monster, 'apple')
    events.push({ type: 'kill', target: monster.kind, gold, apples })

    if (player.relics.includes('fang') && ++player.fangKills === items.fang.kills) {
        player.fangKills = 0
        const healed = Math.min(items.fang.heal, player.maxHealth - player.health)
        if (healed) {
            player.health += healed
            events.push({ type: 'fang', healed })
        }
    }
}

const spikeDamage = 2

function triggerSpikes(run: Run, monster: Monster, events: GameEvent[]) {
    if (!run.traps.delete(indexOf(monster.position))) return
    const damage = Math.min(monster.health, spikeDamage)
    monster.health -= damage
    events.push({ type: 'spikes', target: monster.kind, damage })
    if (!monster.health) kill(run, monster, events)
}

export function hitMonster(run: Run, target: Monster, damage: number, events: GameEvent[]) {
    target.health = Math.max(0, target.health - damage)
    target.distracted = 0
    if (target.kind === 'seer' && target.warning.length) {
        target.warning.length = 0
        target.recovering = true
    }
    if (!target.health) kill(run, target, events)
    else events.push({ type: 'attack', target: target.kind, damage })
}

export function strike(run: Run, direction: Position, events: GameEvent[]) {
    const { player, monsters, cave } = run
    const { weapon, position } = player
    const ahead = (steps: number) => ({
        x: position.x + direction.x * steps, y: position.y + direction.y * steps,
    })
    let target = monsters.find(m => sameTile(m.position, ahead(1)))
    if (!target && weapon === 'spear') target = monsters.find(m => sameTile(m.position, ahead(items.spear.reach)))
    if (!target) return false

    let damage = weapon ? items[weapon].damage : player.damage
    if (weapon === 'dagger' && (!target.lastSeen || target.distracted)) damage += items.dagger.bonus
    if (player.relics.includes('heart')) damage *= items.heart.factor
    hitMonster(run, target, damage, events)
    if (target.health && weapon === 'hammer' && target.kind !== 'golem' &&
        randomAt(~run.seed, run.turn) < items.hammer.knockback) {
        const back = ahead(2)
        if (getValueAt(cave.layer, back.x, back.y) === CAVE &&
            !sameTile(back, cave.end) && indexOf(back) !== run.merchant?.tile &&
            !monsters.some(m => sameTile(m.position, back))) {
            target.position = back
            target.warning.length = 0
            target.stunned = true
            triggerSpikes(run, target, events)
        }
    }
    return true
}

function move(run: Run, monster: Monster, occupied: Set<number>, retreat: boolean, events: GameEvent[]) {
    const { position, lastSeen } = monster
    if (!lastSeen) return
    const { layer, start } = run.cave
    let { distances } = walk(layer, lastSeen, { blocked: occupied, stop: retreat ? undefined : position })
    // Queue behind an ally if a narrow passage has no open detour.
    if (!retreat && distances[indexOf(position)] < 0) {
        distances = walk(layer, lastSeen, { stop: position }).distances
    }
    const here = distances[indexOf(position)]
    if (here < 0 || (!retreat && here === 0)) return

    for (const step of steps) {
        const tile = { x: position.x + step.x, y: position.y + step.y }
        const index = indexOf(tile)
        if (occupied.has(index) || distances[index] !== here + (retreat ? 1 : -1)) continue
        if (monster.kind === 'spider' && !run.traps.has(indexOf(position))) {
            if (monster.webCooldown) monster.webCooldown--
            else if (!sameTile(position, start)) {
                run.webs.add(indexOf(position))
                monster.webCooldown = 2
            }
        }
        monster.position = tile
        triggerSpikes(run, monster, events)
        return
    }
}

function hurt(run: Run, events: GameEvent[], source: DamageSource, amount: number) {
    const damage = Math.min(amount, run.player.health)
    run.player.health -= damage
    events.push({ type: 'hit', source, damage })
    if (!run.player.health) events.push({ type: 'death', source })
}

function attack(run: Run, monster: Monster, events: GameEvent[]) {
    const { player } = run
    if (monster.kind === 'goblin' && !monster.hasStolen && player.inventory['gold-coin']) {
        const gold = Math.min(3, player.inventory['gold-coin'])
        player.inventory['gold-coin'] -= gold
        monster.inventory['gold-coin'] += gold
        events.push({ type: 'steal', gold })
        monster.hasStolen = true
        monster.fleeing = 4
        return
    }

    if (player.armour && ++player.armourHits >= items[player.armour].blockEvery) {
        player.armourHits = 0
        events.push({ type: 'block', source: monster.kind })
        return
    }
    hurt(run, events, monster.kind, monster.damage)
    if (!player.health) return
    if (player.relics.includes('crown')) {
        monster.health -= items.crown.reflect
        events.push({ type: 'reflect', source: monster.kind })
        if (monster.health <= 0) {
            kill(run, monster, events)
            return
        }
    }
    if (monster.kind === 'bat') {
        monster.fleeing = 1
        monster.recovering = true
    }
    if (monster.kind === 'spider' && !player.poison) {
        player.poison = 2
        events.push({ type: 'poison' })
    }
}

function golemTurn(run: Run, monster: Monster, occupied: Set<number>, events: GameEvent[]) {
    const { warning, position, lastSeen } = monster
    if (warning.length) {
        events.push({ type: 'slam' })
        if (warning.includes(indexOf(run.player.position))) attack(run, monster, events)
        warning.length = 0
        if (!seesPlayer(monster, run.player, run.cave.layer)) monster.lastSeen = undefined
        monster.recovering = monster.health > monster.maxHealth / 2
        return
    }
    if (monster.recovering) {
        monster.recovering = false
        return
    }
    if (!lastSeen) return
    const dx = Math.sign(lastSeen.x - position.x)
    const dy = Math.sign(lastSeen.y - position.y)
    if (sameTile(position, lastSeen)) {
        monster.lastSeen = undefined
        return
    }
    if ((!dx || !dy) && distance(position, lastSeen) <= 3) {
        for (let i = 1; i <= 3; i++) {
            const tile = { x: position.x + dx * i, y: position.y + dy * i }
            if (getValueAt(run.cave.layer, tile.x, tile.y) !== CAVE) break
            warning.push(indexOf(tile))
        }
        if (warning.includes(indexOf(lastSeen))) {
            events.push({ type: 'warning' })
            return
        }
        warning.length = 0
    }
    move(run, monster, occupied, false, events)
}

function windUp(run: Run, monster: Monster, sees: boolean, events: GameEvent[]) {
    const { warning, position, kind } = monster
    const target = run.player.position
    if (warning.length) {
        if (warning.includes(indexOf(target))) attack(run, monster, events)
        warning.length = 0
        monster.recovering = kind === 'seer'
        return true
    }
    if (monster.recovering) {
        monster.recovering = false
        return true
    }
    if (kind === 'seer' && sees && distance(position, target) > 1) {
        warning.push(indexOf(target))
    } else if (kind === 'knight' && distance(position, target) === 1) {
        for (const step of steps) {
            const x = position.x + step.x
            const y = position.y + step.y
            if (getValueAt(run.cave.layer, x, y) === CAVE) warning.push(indexOf({ x, y }))
        }
    } else return false
    events.push({ type: 'warning' })
    return true
}

function respond(run: Run, monster: Monster, occupied: Set<number>, noise: Int16Array | undefined, events: GameEvent[]) {
    const { player, cave } = run
    if (monster.stunned) {
        monster.stunned = false
        return
    }
    if (monster.distracted) {
        monster.distracted--
        move(run, monster, occupied, false, events)
        if (!monster.distracted) monster.lastSeen = undefined
        return
    }
    const sees = seesPlayer(monster, player, cave.layer)
    if (sees || (noise && noise[indexOf(monster.position)] >= 0)) {
        if (!monster.lastSeen && !monster.warning.length && !canEntitySeeTarget(player, monster, cave.layer, sight(player))) {
            const dx = monster.position.x - player.position.x
            const dy = monster.position.y - player.position.y
            const direction = Math.abs(dx) >= Math.abs(dy) ? dx < 0 ? 'left' : 'right' : dy < 0 ? 'up' : 'down'
            if (!events.some(e => e.type === 'noise')) events.push({ type: 'noise', direction })
        }
        monster.lastSeen = { ...player.position }
    }
    if (monster.kind === 'golem') return golemTurn(run, monster, occupied, events)
    if (!monster.lastSeen) return
    if ((monster.kind === 'seer' || monster.kind === 'knight') && windUp(run, monster, sees, events)) return

    const recovering = monster.recovering
    monster.recovering = false
    const avoidsLight = monster.kind === 'bat' && sees && player.lantern && player.oil > 0
    if (avoidsLight && distance(player.position, monster.position) < 4) {
        const before = monster.position
        move(run, monster, occupied, true, events)
        if (before !== monster.position) {
            if (monster.health) events.push({ type: 'recoil', target: monster.kind })
            return
        }
    }
    if (!monster.fleeing && distance(monster.position, player.position) === 1) {
        if (recovering) return
        attack(run, monster, events)
        if (!monster.fleeing) return
    }
    if (monster.fleeing) {
        move(run, monster, occupied, true, events)
        monster.fleeing--
    } else {
        const pounce = monster.kind === 'wolf' && sees && distance(monster.position, player.position) >= 3
        const rush = monster.kind === 'wraith' && !(player.lantern && player.oil)
        const speed = monster.kind === 'bat' || pounce || rush ? 2 : 1
        for (let i = 0; i < speed; i++) {
            if (!monster.health || sameTile(monster.position, monster.lastSeen)) break
            if (avoidsLight && distance(player.position, monster.position) <= 4) break
            move(run, monster, occupied, false, events)
        }
    }
    if (sameTile(monster.position, monster.lastSeen)) monster.lastSeen = undefined
}

export function resolveCombat(run: Run, events: GameEvent[]) {
    const { player, monsters, cave } = run
    if (events[0].type === 'step' && run.traps.delete(indexOf(player.position))) {
        hurt(run, events, 'trap', spikeDamage)
        if (!player.health) return
    }
    if (player.poison && --player.poison === 0) hurt(run, events, 'poison', 1)
    if (!player.health || sameTile(player.position, cave.end)) return

    // Noise travels along open passages, even around a blind corner.
    const action = events[0].type
    const radius = action === 'attack' || action === 'kill' ? 6
        : action === 'step' ? player.armour === 'heavy' ? 4 : 2 : 0
    const noise = radius ? walk(cave.layer, player.position, { radius }).distances : undefined

    // Resolve in spawn order. A later monster can follow into a vacated square.
    const occupied = new Set(monsters.map(m => indexOf(m.position)))
    occupied.add(indexOf(player.position))
    occupied.add(indexOf(cave.end))
    if (run.merchant) occupied.add(run.merchant.tile)
    // Reflected hits can remove the current attacker during this pass.
    for (const monster of [...monsters]) {
        occupied.delete(indexOf(monster.position))
        respond(run, monster, occupied, noise, events)
        if (!player.health) break
        if (monster.health > 0) occupied.add(indexOf(monster.position))
    }
}
