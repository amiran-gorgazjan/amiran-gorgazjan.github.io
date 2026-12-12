function stepWorld(world) {
    world.tick += 1;
    if (world.tick % 2 === 0) {
        updateGrass(world, settings);
    }

    const { rabbits, wolves, rabbitField, wolfField, grass, toughness, waste } = world;
    updateCreatures(rabbits, {
        ownIndex: rabbits, ownField: rabbitField, eatField: grass,
        predatorField: wolfField, predatorIndex: wolves, recordPredatorBirth: world.recordPredatorBirth,
        grassField: grass, toughness, waste,
    });
    updateCreatures(wolves, {
        ownIndex: wolves, ownField: wolfField, eatField: rabbitField,
        grassField: grass, toughness, waste,
    });

    // Foxes can kill rabbits after the rabbit pass. Keep survivor and birth order
    // stable because it determines which animal gets first choice of a cell.
    compact(rabbits);
    compact(wolves);
    waste.advance(world);
}

function updateCreatures(animals, fields) {
    // Offspring wait until the next pass of their own species.
    const count = animals.length;
    for (let i = 0; i < count; i++) {
        animals[i].step(fields);
    }
}

function compact(animals) {
    let count = 0;
    for (let i = 0; i < animals.length; i++) {
        if (!animals[i].dead) {
            if (count !== i) animals[count] = animals[i];
            count++;
        }
    }
    animals.length = count;
}
