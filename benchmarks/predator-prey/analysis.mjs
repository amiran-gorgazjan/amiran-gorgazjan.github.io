// Lower tail of Binomial(n, 1/2), including k.
function tail(n, k) {
    let mass = 2 ** -n;
    let sum = 0;
    for (let i = 0; i <= k; i++) {
        sum += mass;
        mass *= (n - i) / (i + 1);
    }
    return sum;
}

function median(values) {
    const ordered = values.toSorted((a, b) => a - b);
    const mid = Math.floor(values.length / 2);
    return ordered.length % 2 ? ordered[mid] : (ordered[mid - 1] + ordered[mid]) / 2;
}

export function paired(before, after) {
    const ratios = before.map((time, i) => time / after[i]).sort((a, b) => a - b);
    const wins = ratios.filter(r => r > 1).length;
    const losses = ratios.filter(r => r < 1).length;
    const p = Math.min(1, 2 * tail(wins + losses, Math.min(wins, losses)));

    // Invert the sign test for a nonparametric, pointwise 95% median interval.
    let rank = 0;
    while (tail(ratios.length, rank) <= 0.025) rank++;
    const interval = rank ? [ratios[rank - 1], ratios.at(-rank)] : null;
    return { before: median(before), after: median(after), speedup: median(ratios),
        interval, wins, losses, ties: ratios.length - wins - losses, p };
}

export function holm(results) {
    let adjusted = 0;
    for (const [i, row] of results.toSorted((a, b) => a.p - b.p).entries()) {
        adjusted = Math.max(adjusted, Math.min(1, row.p * (results.length - i)));
        row.adjustedP = adjusted;
    }
}
