const fieldsMap = {
    "Rabbit": {
        index: 'rabbits',
        field: 'rabbitField',
    },
    "Wolf": {
        index: 'wolves',
        field: 'wolfField',
    }
};

function addCreature(world, creature) {
    if (world.grass[creature.x][creature.y] === grassBarrier) {
        return;
    }

    const name = creature.constructor.name;
    const field = world[fieldsMap[name].field];
    const index = world[fieldsMap[name].index];
    if (field[creature.x][creature.y] !== null) {
        return;
    }
    field[creature.x][creature.y] = creature;
    index.push(creature);
}
