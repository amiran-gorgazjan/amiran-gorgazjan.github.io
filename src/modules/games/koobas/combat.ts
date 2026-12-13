import { canEntitySeeTarget, distance, sameTile, type Kind, type Monster, type Position } from './entities'
import type { GameEvent, Run } from './game'
import { CAVE } from './enums'
import { getValueAt } from './layers'
import { cannotCarry, items } from './items'
import { indexOf, steps, walk } from './paths'

function kill(run: Run, monster: Monster, events: GameEvent[]) {
    const { player, monsters } = run
    monsters.splice(monsters.indexOf(monster), 1)
    run.kills++
    const gold = monster.inventory['gold-coin']
    const apples = cannotCarry(player, 'apple') ? 0 : monster.inventory.apple
    player.inventory['gold-coin'] += gold
    player.inventory.apple += apples
    events.push({ type: 'kill', target: monster.kind, gold, apples })
    const tile = indexOf(monster.position)
    if (!apples && monster.inventory.apple && !run.ground.has(tile) && run.chest?.tile !== tile) {
        run.ground.set(tile, 'apple')
    }

    if (player.relics.includes('fang') && ++player.fangKills === items.fang.kills) {
        player.fangKills = 0
        const healed = Math.min(items.fang.heal, player.maxHealth - player.health)
        if (healed) {
            player.health += healed
            events.push({ type: 'fang', healed })
        }
    }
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
    target.health = Math.max(0, target.health - damage)
    target.distracted = 0
    if (!target.health) kill(run, target, events)
    else {
        events.push({ type: 'attack', target: target.kind, damage })
        const back = ahead(2)
        if (weapon === 'hammer' && getValueAt(cave.layer, back.x, back.y) === CAVE &&
            !sameTile(back, cave.end) && indexOf(back) !== run.merchant?.tile &&
            !monsters.some(m => sameTile(m.position, back))) {
            target.position = back
            target.stunned = true
        }
    }
    return true
}

function move(run: Run, monster: Monster, occupied: Set<number>, retreat: boolean) {
    const { position, lastSeen } = monster
    if (!lastSeen) return
    const { layer, start } = run.cave
    let { distances } = walk(layer, lastSeen, occupied, retreat ? undefined : position)
    // Queue behind an ally if a narrow passage has no open detour.
    if (!retreat && distances[indexOf(position)] < 0) {
        distances = walk(layer, lastSeen, undefined, position).distances
    }
    const here = distances[indexOf(position)]
    if (here < 0 || (!retreat && here === 0)) return

    for (const step of steps) {
        const tile = { x: position.x + step.x, y: position.y + step.y }
        const index = indexOf(tile)
        if (occupied.has(index) || distances[index] !== here + (retreat ? 1 : -1)) continue
        if (monster.kind === 'spider') {
            if (monster.webCooldown) monster.webCooldown--
            else if (!sameTile(position, start)) {
                run.webs.add(indexOf(position))
                monster.webCooldown = 2
            }
        }
        monster.position = tile
        return
    }
}

function hurt(run: Run, events: GameEvent[], source: Kind | 'poison', amount: number) {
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

function respond(run: Run, monster: Monster, occupied: Set<number>, events: GameEvent[]) {
    const { player, cave } = run
    if (monster.stunned) {
        monster.stunned = false
        return
    }
    if (monster.distracted) {
        monster.distracted--
        move(run, monster, occupied, false)
        if (!monster.distracted) monster.lastSeen = undefined
        return
    }
    const seesPlayer = canEntitySeeTarget(monster, player, cave.layer)
    if (seesPlayer) monster.lastSeen = { ...player.position }
    if (!monster.lastSeen) return

    const recovering = monster.recovering
    monster.recovering = false
    if (!monster.fleeing && distance(monster.position, player.position) === 1) {
        if (recovering) return
        attack(run, monster, events)
        if (!monster.fleeing) return
    }
    if (monster.fleeing) {
        move(run, monster, occupied, true)
        monster.fleeing--
    } else {
        const speed = monster.kind === 'bat' ? 2 : 1
        for (let i = 0; i < speed; i++) {
            if (sameTile(monster.position, monster.lastSeen)) break
            move(run, monster, occupied, false)
        }
    }
    if (sameTile(monster.position, monster.lastSeen)) monster.lastSeen = undefined
}

export function resolveCombat(run: Run, events: GameEvent[]) {
    const { player, monsters, cave } = run
    if (player.poison && --player.poison === 0) hurt(run, events, 'poison', 1)
    if (!player.health || sameTile(player.position, cave.end)) return

    // Resolve in spawn order. A later monster can follow into a vacated square.
    const occupied = new Set(monsters.map(m => indexOf(m.position)))
    occupied.add(indexOf(player.position))
    occupied.add(indexOf(cave.end))
    if (run.merchant) occupied.add(run.merchant.tile)
    // Reflected hits can remove the current attacker during this pass.
    for (const monster of [...monsters]) {
        occupied.delete(indexOf(monster.position))
        respond(run, monster, occupied, events)
        if (!player.health) break
        if (monster.health > 0) occupied.add(indexOf(monster.position))
    }
}
