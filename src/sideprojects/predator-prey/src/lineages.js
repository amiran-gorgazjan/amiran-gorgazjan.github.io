const minimumBranchSize = 30;
const minimumBranchShare = 0.02;
const requiredSeparatedSamples = 12;

class RabbitLineages {
    constructor() {
        this.sampleNumber = 0;
        this.nextLineageId = 1;
    }

    measure(rabbits) {
        this.sampleNumber += 1;
        const minimumCount = Math.max(minimumBranchSize, minimumBranchShare * rabbits.length);
        const records = new Map();
        const ancestors = [];

        for (const rabbit of rabbits) {
            for (let node = rabbit.ancestry; node && !records.has(node); node = node.parent) {
                ancestors.push(node);
            }
            // Insert ancestors before their descendants to allow two iterative passes.
            while (ancestors.length) {
                const node = ancestors.pop();
                const parent = records.get(node.parent);
                const record = {
                    node, parent, children: 0, count: 0,
                    energy: 0, energySquares: 0, digestion: 0, digestionSquares: 0,
                };
                records.set(node, record);
                if (parent) {
                    parent.children += 1;
                }
            }

            const record = records.get(rabbit.ancestry);
            record.rabbit = rabbit;
            record.count = 1;
            record.energy = rabbit.energyGiven;
            record.energySquares = rabbit.energyGiven ** 2;
            record.digestion = rabbit.digestion;
            record.digestionSquares = rabbit.digestion ** 2;
        }

        const branches = Array.from(records.values());
        for (let i = branches.length - 1; i >= 0; i--) {
            const { parent, count, energy, energySquares, digestion, digestionSquares } = branches[i];
            if (parent) {
                parent.count += count;
                parent.energy += energy;
                parent.energySquares += energySquares;
                parent.digestion += digestion;
                parent.digestionSquares += digestionSquares;
            }
        }

        const lineages = [];
        for (const branch of branches) {
            const { node, rabbit } = branch;
            if (branch.parent?.redundant) {
                branch.parent = branch.parent.parent;
                node.parent = branch.parent?.node ?? null;
            }

            // Preserve named ancestors and forks. A dead, unnamed ancestor with a
            // single surviving child contributes no information to future comparisons.
            branch.redundant = !rabbit && branch.children === 1 && !node.lineageId;
            if (!node.lineageId && !branch.redundant && this.isSeparated(branch, minimumCount)) {
                node.streak = node.lastSeparated === this.sampleNumber - 1 ? node.streak + 1 : 1;
                node.lastSeparated = this.sampleNumber;
                if (node.streak === requiredSeparatedSamples) {
                    node.lineageId = this.nextLineageId++;
                }
            }

            // Each rabbit belongs to its closest named branch. Use that same
            // membership when counting rabbits and measuring their traits.
            if (node.lineageId) {
                const means = Object.fromEntries(populationTraits.rabbits.map(key => [key, 0]));
                branch.lineage = { id: node.lineageId, count: 0, means };
                lineages.push(branch.lineage);
            } else {
                branch.lineage = branch.parent?.lineage;
            }
            if (rabbit) {
                const { lineage } = branch;
                rabbit.lineageId = lineage?.id ?? 0;
                if (lineage) {
                    lineage.count += 1;
                    for (const key of populationTraits.rabbits) {
                        lineage.means[key] += (traitValue(rabbit, key) - lineage.means[key]) / lineage.count;
                    }
                }
            }
        }
        return lineages.filter(({ count }) => count > 0);
    }

    isSeparated(branch, minimumCount) {
        const { parent, count } = branch;
        if (!parent || count < minimumCount || parent.count - count < minimumCount) {
            return false;
        }

        return this.traitSeparated(branch, 'energy', 'energySquares') ||
            this.traitSeparated(branch, 'digestion', 'digestionSquares');
    }

    traitSeparated(branch, key, squaresKey) {
        const { parent, count } = branch;
        const sum = branch[key];
        const peerCount = parent.count - count;
        const mean = sum / count;
        const peerMean = (parent[key] - sum) / peerCount;
        const spread = Math.sqrt(Math.max(0, branch[squaresKey] / count - mean ** 2));
        const peerSpread = Math.sqrt(Math.max(0, (parent[squaresKey] - branch[squaresKey]) / peerCount - peerMean ** 2));
        const minimumGap = Math.max(0.05, 0.18 * parent[key] / parent.count, 1.15 * (spread + peerSpread));
        return Math.abs(mean - peerMean) >= minimumGap;
    }
}
