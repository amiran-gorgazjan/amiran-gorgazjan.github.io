function mod(n, m) {
    return ((n % m) + m) % m;
}

function fast_mod(n, m) {
    if (n < 0) {
        return m + n;
    }

    if (n >= m) {
        return n - m;
    }

    return n;
}

function isBlockedMove(grass, x, y, nextX, nextY) {
    return grass[nextX][nextY] === grassBarrier || (grass[x][nextY] === grassBarrier && grass[nextX][y] === grassBarrier);
}

function mutateTrait(value, range = settings.mutationRate) {
    return keep(value + (Math.random() - 0.5) * range).between(0, 1);
}

function randomise(value, rate) {
    return value + (value * ((0.5 - Math.random()) * (rate || settings.mutationRate)));
}

function keep(value) {
    return {
        between(min, max) {
            return Math.max(Math.min(value, max), min);
        }
    };
}

let nextCreatureId = 1;

class Creature {
    constructor(pos, { energyGiven, birthingEnergy, minEatEnergy, moveProbability }, parent) {
        const species = this.constructor.name;

        // GENETICS
        // How much energy is given to an offspring
        this.energyGiven = settings.evolve.value ? randomise(energyGiven) : settings.genetics[species].energyGiven.value; 
        // How much energy should have a parent have to give birth
        this.birthingEnergy = settings.evolve.value ? randomise(birthingEnergy) : settings.genetics[species].birthingEnergy.value;
        const cooldown = settings.genetics[species].breedingCooldown;
        this.breedingCooldown = settings.evolve.value
            ? Math.max(cooldown.min, randomise(parent?.breedingCooldown ?? cooldown.value))
            : cooldown.value;
        // How likely the creature is going to move to a new position
        this.moveProbability = settings.evolve.value ? keep(randomise(moveProbability)).between(0, 1) : settings.genetics[species].moveProbability.value;

        if (this instanceof Rabbit) {
            // How much energy should a plant have to move towards it
            this.minEatEnergy = settings.evolve.value ? randomise(minEatEnergy) : settings.genetics[species].minEatEnergy.value;
        }

        this.id = nextCreatureId++;
        this.parentId = parent?.id ?? null;

        // PHYSICS (cannot be changed by evolution)
        this.x = pos.x;
        this.y = pos.y;

        this.energy = energyGiven;
        this.age = 0;
        this.dead = false;
        this.nextBreedingAge = 0;
        this.maxAge = settings.biology[species].maxAge.value;
        this.baseMoveEnergy = 0.1;
        this.bmr = 0.015;
        this.minEnergy = 0.05;
        this.grassEatEfficiency = 0.6;
        this.canBirthPredator = false;

        // Cached randomness pointer
        this.pointer = ~~(Math.random() * config.random.length);
    }

    increasePointer() {
        this.pointer += 1;
        if (this.pointer >= config.random.length) {
            this.pointer = 0;
        }
    }

    step(fields) {
        const { ownField } = fields;
        this.increasePointer();

        this.age += 1;
        const metabolicLoss = this.energy * this.bmr;
        this.energy -= metabolicLoss;

        if (this.energy <= this.minEnergy || this.age > this.maxAge) {
            return this.die(ownField);
        }

        if (this.tryGiveBirth(fields)) {
            if (this.energy <= this.minEnergy) {
                return this.die(ownField);
            }

            return;
        }

        if (this instanceof Rabbit ? this.tryGraze(fields) : this.tryCatchCreatureAtCurrentPosition(fields)) {
            return;
        }

        this.tryMove(fields, metabolicLoss);
    }

    tryGiveBirth(fields) {
        const { ownIndex, ownField, predatorField, predatorIndex, recordPredatorBirth } = fields;
        if (this.age < this.nextBreedingAge) {
            return false;
        }

        if (this.energy >= this.birthingEnergy && this.energy - this.energyGiven >= 0) {
            const pos = this.getFreePosition(fields);

            if (pos) {
                if (
                    this.canBirthPredator && settings.mutateToPredator.value &&
                    !predatorField[pos.x][pos.y] && Math.random() > 1 - settings.mutateToPredatorProbability
                ) {
                    const offspring = new Wolf(pos, {
                        energyGiven: this.energyGiven,
                        birthingEnergy: this.birthingEnergy,
                        moveProbability: this.moveProbability,
                    }, this);

                    predatorIndex.push(offspring);
                    predatorField[pos.x][pos.y] = offspring;
                    recordPredatorBirth();
                } else {
                    const offspring = new this.constructor(pos, {
                        energyGiven: this.energyGiven,
                        birthingEnergy: this.birthingEnergy,
                        moveProbability: this.moveProbability,
                        minEatEnergy: this.minEatEnergy,
                    }, this);

                    ownIndex.push(offspring);
                    ownField[pos.x][pos.y] = offspring;
                }

                this.energy -= this.energyGiven;
                this.nextBreedingAge = this.age + Math.round(this.breedingCooldown);

                return true;
            }
        }

        return false;
    }

    tryCatchCreatureAtCurrentPosition({ ownField, eatField, grassField, toughness }) {
        const prey = eatField[this.x][this.y];
        if (!(prey instanceof Rabbit) || prey.energy >= this.energy || prey.isHidden(grassField, toughness)) {
            return false;
        }

        const speedAdvantage = prey.moveProbability - this.moveProbability;
        const fleeChance = keep(0.35 + 0.6 * speedAdvantage).between(0.05, 0.95);
        if (Math.random() < fleeChance) {
            const exit = prey.getFreePosition({ ownField: eatField, eatField: grassField, grassField, toughness }, ownField);
            if (exit) {
                prey.moveTo(exit, eatField);
                return true;
            }
        }

        this.energy += prey.energy;
        prey.die(eatField);
        return true;
    }

    tryMove(fields, metabolicLoss) {
        const { ownField, waste } = fields;
        const random = config.random[this.pointer];

        if (random > this.moveProbability) {
            return false;
        }

        // Dividing by energy === larger animals move more efficiently
        const moveEnergy = 1 / (this.energy * 1000);

        // Don't move if there's not enough energy to move
        if (this.energy <= moveEnergy) {
            return false;
        }

        const isRabbit = this instanceof Rabbit;
        const scent = waste?.foxScent;
        const respondToScent = scent?.size && Math.random() < (isRabbit ? 0.6 : 0.15);
        const pos = this.getFreePosition(fields, null, respondToScent ? scent : null);

        // Don't move if there's no available grid spot to move to
        if (!pos) {
            return false;
        }

        if (waste && Math.random() < 0.2) {
            waste.deposit(this, isRabbit ? 'rabbit' : 'fox', metabolicLoss);
        }
        this.moveTo(pos, ownField);
        this.energy -= moveEnergy;

        return true;
    }

    getFreePosition(fields, avoidField, scent) {
        if (!avoidField && !scent) {
            return this.findUnscentedPosition(fields);
        }

        // Fleeing rabbits avoid foxes. Scent-aware moves score every candidate
        // until they find food without a penalty.
        const { ownField, eatField, grassField, toughness } = fields;
        const width = ownField.length;
        const height = ownField[0].length;

        const isRabbit = this instanceof Rabbit;
        const offsets = config.r1Offsets.length;
        const randomNum = config.random[this.pointer];
        const start = ~~(randomNum * offsets);
        let bestX = -1, bestY = -1;
        let bestScore = -Infinity;

        for (let i = 0; i < offsets; i += 1) {
            const index = fast_mod(start + i, offsets);
            const offset = config.r1Offsets[index];

            const x = fast_mod(this.x + offset[0], width);
            const y = fast_mod(this.y + offset[1], height);

            if (ownField[x][y] !== null || avoidField?.[x][y] || isBlockedMove(grassField, this.x, this.y, x, y)) {
                continue;
            }

            const hasFood = isRabbit
                ? grassField[x][y] * this.foodMatch(toughness[x][y]) >= this.minEatEnergy
                : eatField[x][y] !== null && !eatField[x][y].isHidden(grassField, toughness);
            let score = hasFood ? 2 : 0;
            if (scent) {
                const cell = x + y * width;
                if (isRabbit) {
                    score -= 3 * scent.counts[cell];
                } else if (!hasFood && scent.owners[cell] && scent.owners[cell] !== this.id) {
                    score = 1;
                }
            }

            if (score === 2) {
                return { x, y };
            }
            if (score > bestScore || (score === bestScore && !hasFood)) {
                bestScore = score;
                bestX = x;
                bestY = y;
            }
        }

        return bestX < 0 ? false : { x: bestX, y: bestY };
    }

    moveTo(pos, ownField) {
        ownField[this.x][this.y] = null;

        this.x = pos.x;
        this.y = pos.y;

        ownField[this.x][this.y] = this;
    }

    die(field) {
        this.dead = true;
        field[this.x][this.y] = null;
    }
}

class Rabbit extends Creature {
    constructor(pos, genetics, parent) {
        super(pos, genetics, parent);
        this.digestion = settings.evolve.value && parent
            ? mutateTrait(parent.digestion, settings.mutationRate / 4)
            : settings.genetics.Rabbit.digestion.value;
        this.adjacentGrazingProbability = settings.evolve.value && parent
            ? mutateTrait(parent.adjacentGrazingProbability)
            : settings.genetics.Rabbit.adjacentGrazingProbability.value;
        this.ancestry = { parent: parent?.ancestry ?? null, lineageId: 0, streak: 0 };
        this.lineageId = parent?.lineageId ?? 0;
        this.canBirthPredator = true;
        this.familiarity = 0;
    }

    findUnscentedPosition(fields) {
        const { ownField, grassField, toughness } = fields;
        const offsets = config.r1Offsets;
        const start = Math.floor(config.random[this.pointer] * offsets.length);
        let lastX = -1, lastY;
        for (let i = 0; i < offsets.length; i++) {
            const offset = offsets[fast_mod(start + i, offsets.length)];
            const x = fast_mod(this.x + offset[0], ownField.length);
            const y = fast_mod(this.y + offset[1], ownField[0].length);
            if (ownField[x][y] || isBlockedMove(grassField, this.x, this.y, x, y)) continue;
            if (grassField[x][y] * this.foodMatch(toughness[x][y]) >= this.minEatEnergy) return { x, y };
            lastX = x;
            lastY = y;
        }
        return lastX < 0 ? false : { x: lastX, y: lastY };
    }

    foodMatch(toughness) {
        return 1 / (1 + ((toughness - this.digestion) / 0.25) ** 2);
    }

    canGraze({ eatField, toughness }, { x, y }) {
        return eatField[x][y] * this.foodMatch(toughness[x][y]) >= this.minEatEnergy;
    }

    tryGraze(fields) {
        if (this.adjacentGrazingProbability > 0 && Math.random() < this.adjacentGrazingProbability) {
            const neighbor = this.getFreePosition(fields);
            if (neighbor && this.canGraze(fields, neighbor)) {
                const fox = fields.predatorField[this.x][this.y];
                if (fox && fox.energy > this.energy) {
                    return false;
                }
                return this.eatGrass(fields, neighbor, 0.25);
            }
        }
        return this.canGraze(fields, this) && this.eatGrass(fields, this, 0.5);
    }

    eatGrass({ eatField, toughness }, { x, y }, limit) {
        const grassEnergy = eatField[x][y];
        const match = this.foodMatch(toughness[x][y]);
        const bite = Math.min(grassEnergy, this.energy * limit);
        this.energy += bite * this.grassEatEfficiency * match;
        eatField[x][y] -= bite;
        return true;
    }

    concealment(grass, toughness) {
        const shelter = grassShelter(grass[this.x][this.y], toughness[this.x][this.y]);
        return 0.85 * shelter * this.familiarity;
    }

    isHidden(grass, toughness) {
        const chance = this.concealment(grass, toughness);
        return chance > 0 && Math.random() < chance;
    }

    moveTo(pos, ownField) {
        super.moveTo(pos, ownField);
        this.familiarity = 0;
    }

    step(fields) {
        this.familiarity += 0.3 * (1 - this.familiarity);
        super.step(fields);
    }
}

class Wolf extends Creature {
    findUnscentedPosition(fields) {
        const { ownField, eatField, grassField, toughness } = fields;
        const offsets = config.r1Offsets;
        const start = Math.floor(config.random[this.pointer] * offsets.length);
        // Inspect only prey in forward order. Hidden checks consume randomness.
        for (let i = 0; i < offsets.length; i++) {
            const offset = offsets[fast_mod(start + i, offsets.length)];
            const x = fast_mod(this.x + offset[0], ownField.length);
            const y = fast_mod(this.y + offset[1], ownField[0].length);
            const prey = eatField[x][y];
            if (prey && !ownField[x][y] && !isBlockedMove(grassField, this.x, this.y, x, y)
                && !prey.isHidden(grassField, toughness)) return { x, y };
        }
        // A tie without food picks the last free position.
        for (let i = offsets.length - 1; i >= 0; i--) {
            const offset = offsets[fast_mod(start + i, offsets.length)];
            const x = fast_mod(this.x + offset[0], ownField.length);
            const y = fast_mod(this.y + offset[1], ownField[0].length);
            if (!ownField[x][y] && !isBlockedMove(grassField, this.x, this.y, x, y)) return { x, y };
        }
        return false;
    }
}
