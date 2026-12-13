// ABC notation, L:1/8. One line per four-bar phrase. The motif A d e c
// climbs out of a fourth and falls back a third. The last reprise changes C to C#.
export type Score = {
    title: string
    meter: '6/8' | '4/4' | '3/4'
    key: 'Ddor' | 'Gmix' | 'Am' | 'Em' | 'Dm' | 'D'
    bpm: number // quarter notes
    lead: string
    pluck: string
    bass: string
    // Repeating bars of sixteenths. Kick, snare, closed hat, open hat.
    drums?: string[]
    ending?: boolean
}

export const title: Score = {
    title: 'The Window in the Mountain', meter: '6/8', key: 'Ddor', bpm: 87,
    lead: `
        A2d e2c | A3 z GE | G2B A2G | E3 z3 |
        A2d e2g | f3 edc | B2G A2E | D3 z2E |
        F2A c2d | e2c G2A | B2d g2e | d3 z de |
        f2e d2A | c2B A2G | E2G A2c | d3 z3`,
    pluck: `
        DAF EAF | CEG cGE | DGB dBG | CEG cGE |
        DFA dAF | CFA cAF | DGB dBG | DAe dA/G/F/E/ |
        CFA cAF | CEG cGE | DGB dBG | DFA dAF |
        DFA cAF | EGB cBG | DEG cGE | DAF E z2`,
    bass: `
        D,3 A,3 | C,3 G,3 | G,,3 D,3 | C,3 G,,3 |
        D,3 A,3 | F,3 C,3 | G,,3 B,,3 | D,3 A,,3 |
        F,3 C,3 | E,3 C,3 | G,,3 D,3 | F,3 D,3 |
        B,,3 F,3 | C,3 G,,3 | A,,3 C,3 | D,3 z3`,
}

export const limestone: Score = {
    title: 'A Drop, Then Two', meter: '4/4', key: 'Ddor', bpm: 80,
    lead: `
        z2 A d e3 c | A4 z2 G E | z G2 A B2 A G | E4 z4 |
        z2 A d e2 g e | c3 A G2 z E | D3 E F2 A G | E4 z4 |
        z4 z d e g | a3 g e2 d2 | z B d G A3 B | c4 z4 |
        z2 c A G3 F | E2 G2 A3 E | F2 E D z2 E G | A4 z4 |
        d3 A z2 e c | A2 G E z4 | G3 D z G A B | c3 B G2 z2 |
        z A2 d e2 c A | G3 A B2 d2 | c2 A G E2 G E | D4 z4`,
    pluck: `
        D2 A z F2 E z | C2 G z E2 c z | B,2 D z G2 D z | C2 G c z G E z |
        D2 F z A2 F z | C2 E z G2 E z | B,2 F z D2 F z | A,2 E B z G E z |
        FA cA z2 F z | CE GE z2 c z | DG BG z2 D z | EG cG z E D z |
        FA cA z2 F z | EG cG z2 E z | DF AF z2 D z | CE AG z E C z |
        D A z F E A z F | C G z E D G z E | B, D z G D G z B | C E z G D G z E |
        D A z F E A z F | B, D z G B G z D | C G z E G c z G | D A z F E2 z2`,
    bass: `
        D,6 z2 | C,6 z2 | G,,6 z2 | C,4 G,,2 z2 |
        D,6 z2 | C,6 z2 | B,,6 z2 | A,,4 C,2 z2 |
        F,3 C, z2 A,,2 | C,3 G,, z2 E,2 | G,,3 D, z2 B,,2 | C,3 G,, z2 E,2 |
        F,3 C, z2 A,,2 | C,3 G,, z2 E,2 | B,,3 F, z2 D,2 | A,,3 E, z2 C,2 |
        D,4 z2 A,,2 | C,4 z2 G,,2 | G,,4 z2 D,2 | C,4 z2 E,2 |
        D,4 z2 A,,2 | G,,4 z2 B,,2 | C,4 z2 A,,2 | D,4 z4`,
    drums: ['K.....h.....h...', '....h.....h....h', 'K.....h.....h...', '....h.....o.....'],
}

export const glowroot: Score = {
    title: 'Moss on Tiptoe', meter: '6/8', key: 'Gmix', bpm: 126,
    lead: `
        z GB d2B | A G/E/ z D3 | z FA c2A | G3 z DE |
        G2B d2e | c2A z ED | E G/A/ B A2G | D3 z3 |
        d2g a2f | d3 z cA | c2e d2B | A3 z AB |
        c2B G2A | B2A E2G | A2G F2E | D3 z3 |
        G B/d/ z B2G | A G/E/ z D2E | F A/c/ z A2F | G3 z DE |
        G2B d2e | f2e c2A | B G/E/ D F2A | G3 z3`,
    pluck: `
        D z G B z G | C z E G z E | C z F A z F | D z G d B/A/G/F/ |
        D z G B z G | C z E A z E | C z E G z E | D GA cAF |
        GBD GBD | FAC FAC | EGC EGC | FAD FAD |
        EGC EGC | GBD GBD | FAC EGC | DFA dAF |
        D z G B z G | C z E G z E | C z F A z F | D z G d B/A/G/F/ |
        D z G B z G | C z F A z F | D z G C z F | D GB d z2`,
    bass: `
        G,,2 D, G,2 D, | C,2 G,, C,2 E, | F,2 C, F,2 C, | G,,2 D, G,2 D, |
        G,,2 D, G,2 B,, | A,,2 E, A,2 E, | C,2 G,, C,2 E, | D,2 A,, D,3 |
        G,,3 D,3 | F,3 C,3 | C,3 G,,3 | D,3 A,,3 |
        C,3 G,,3 | B,,3 D,3 | F,3 C,3 | D,3 A,,3 |
        G,,2 D, G,2 D, | C,2 G,, C,2 E, | F,2 C, F,2 C, | G,,2 D, G,2 D, |
        G,,2 D, G,2 B,, | F,2 C, F,2 C, | G,,2 D, F,2 C, | G,,3 D,3`,
    drums: ['K...h.S..h..', 'K..h..S...hh', 'K...h.S..h..', 'K..h..S.o...'],
}

export const amethyst: Score = {
    title: 'The Violet Hour', meter: '3/4', key: 'Am', bpm: 94,
    lead: `
        e3 d c B | c2 A2 z2 | d3 c B A | B2 G2 z2 |
        A2 d2 e c | A3 G F E | D2 F2 B A | ^G4 z2 |
        z2 E A B G | E4 z2 | z2 G c d B | G4 z2 |
        F A c2 B A | G B d2 c B | A c e2 d c | B2 ^G2 E2 |
        e3 d c B | c2 A2 E2 | g3 f e d | e4 z2 |
        f2 e d c A | B3 c d F | E2 ^G2 B2 | A4 z2`,
    pluck: `
        E A c A c A | F A c A c A | D G B G B G | E G B G B G |
        D F A F A F | C F A F A F | D F B F B F | E B e B ^G B |
        C E A2 c2 | B, E G2 B2 | E G c2 e2 | D G B2 d2 |
        C F A2 c2 | D G B2 d2 | E A c2 e2 | E B ^G2 B2 |
        E A c A c A | F A c A c A | E G c G c G | E A c A c A |
        C F A F A F | D F A F A F | E B ^G B E B | E A c2 z2`,
    bass: `
        A,,4 E,2 | F,4 C,2 | G,,4 D,2 | E,4 B,,2 |
        D,4 A,,2 | F,4 C,2 | B,,4 D,2 | E,4 B,,2 |
        A,,6 | G,,6 | C,6 | B,,6 |
        F,4 C,2 | G,4 D,2 | A,4 E,2 | E,4 B,,2 |
        A,,4 E,2 | F,4 C,2 | C,4 G,,2 | A,,4 E,2 |
        F,4 C,2 | D,4 F,2 | E,4 B,,2 | A,,4 z2`,
}

export const foundry: Score = {
    title: 'Three Teeth Missing', meter: '4/4', key: 'Em', bpm: 116,
    lead: `
        B2 z B e2 f d | B3 G z2 E G | A2 z A d2 e c | A3 F z4 |
        B2 z B e2 f d | g3 e z2 B G | A2 B c B2 A F | E4 z4 |
        z2 G B c3 B | z2 F A B3 A | z2 E G A2 B c | B4 z4 |
        z2 c B G3 E | z2 d A F3 D | E G A B c B A G | F2 ^D2 B,2 z2 |
        e2 B e z2 f d | B3 G z G E G | d2 A d z2 e c | A3 F z2 A d |
        g2 f e z2 B d | e3 c z2 A G | F A B F ^D F B, D | E4 z4`,
    pluck: `
        EB,E GB,G FA | ECE GCE GC | DAD FDF EG | DAD FDF AF |
        EB,E GB,G FA | ECE GCE GC | EAE GEA cA | EB,E GB,G FB, |
        GcG EcE GC | FdF DAD FA | EcE ACE AE | EB,E GB,G BE |
        GcG EcE GC | FdF DAD FA | EAE ACE AE | FB,F ^DB,D FB, |
        EB,E GB,G FA | ECE GCE GC | DAD FDF EG | DAD FDF AF |
        EB,E GB,G BE | ECE ACE AE | FB,F ^DB,D FB, | EB,E GB,G z2`,
    bass: `
        E,2 E, B,,2 E, D,2 | C,2 C, G,,2 C, D,2 | D,2 D, A,,2 D, C,2 | D,2 D, A,,2 D, F,2 |
        E,2 E, B,,2 E, D,2 | C,2 C, G,,2 C, B,,2 | A,,2 A,, E,2 A,, D,2 | E,2 E, B,,2 E, D,2 |
        C,3 G,,3 E,2 | D,3 A,,3 F,2 | A,,3 E,3 C,2 | E,3 B,,3 D,2 |
        C,3 G,,3 E,2 | D,3 A,,3 F,2 | A,,3 E,3 C,2 | B,,3 F,3 B,,2 |
        E,2 E, B,,2 E, D,2 | C,2 C, G,,2 C, D,2 | D,2 D, A,,2 D, C,2 | D,2 D, A,,2 D, F,2 |
        E,2 E, B,,2 E, D,2 | A,,2 A,, E,2 A,, C,2 | B,,2 B,, F,2 B,, F,2 | E,2 E, B,,2 E, z2`,
    drums: ['K..hS.K..hK.S.h.', 'K.h.S.K.h..KS.h.', 'K..hS.K..hK.S.h.', 'K.h.S.K.o...S.hh'],
}

export const sunspire: Score = {
    title: 'A Heart of Basalt', meter: '4/4', key: 'Dm', bpm: 148,
    lead: `
        D2 A z d2 e c | d3 A z2 G F | G2 B z d2 c B | A3 E z2 F G |
        A2 d e f2 e d | g3 f e2 c2 | d A B G A E F D | ^C2 E2 A2 z2 |
        f3 e d2 A2 | B3 A F2 D2 | e3 d c2 G2 | A4 z2 D E |
        F3 G A2 d2 | c3 B G2 E2 | F2 E D G2 F E | ^C2 E2 A4 |
        z A d A z A e c | z B d B z2 A F | z G d G z G e d | ^c3 A z2 G A |
        d2 e c d2 A G | B2 c A B2 G F | E F G E ^C E A, C | D3 z z2 A, C`,
    pluck: `
        D/A/D/A/ FA DA FA | D/B,/D/B,/ FB DF BF | D/G/D/G/ BG DG BG | E/A/E/A/ ^CA EA CA |
        D/A/D/A/ FA DA FA | E/G/E/G/ cG EG cG | D/B,/D/B,/ FB DF BF | E/A/E/A/ ^CA EA CA |
        DF AF dA FA | DF BF dB FB | CE GE cG EG | DF AF dA FA |
        DF BF dB FB | CE GE cG EG | DF BF DG BD | E^C AE ^cA EA |
        D2 z D F2 z E | B,2 z D F2 z D | G,2 z B, D2 z G | A,2 z ^C E2 z A |
        D/A/D/A/ FA DA FA | D/G/D/G/ BG DG BG | E/A/E/A/ ^CA EA CA | D/A/D/A/ FA DA z2`,
    bass: `
        D, D, z A,, D, D, F, E, | B,, B,, z F, B,, B,, C, D, | G,, G,, z D, G,, G,, B,, G,, | A,, A,, z E, A,, A,, E, A,, |
        D, D, z A,, D, D, F, D, | C, C, z G,, C, C, E, C, | B,, B,, z F, B,, B,, F, B,, | A,, A,, z E, A,, A,, E, A,, |
        D,3 A,, D,2 F,2 | B,,3 F, B,,2 D,2 | C,3 G,, C,2 E,2 | D,3 A,, D,2 E,2 |
        B,,3 F, B,,2 D,2 | C,3 G,, C,2 E,2 | G,,3 D, G,,2 B,,2 | A,,3 E, A,,2 E,2 |
        D,2 D, D, F,2 E,2 | B,,2 B,, B,, D,2 F,2 | G,,2 G,, G,, D,2 G,,2 | A,,2 A,, A,, E,2 A,,2 |
        D, D, z A,, D, D, F, D, | G,, G,, z D, G,, G,, B,, G,, | A,, A,, z E, A,, A,, E, A,, | D, D, z A,, D,2 z2`,
    drums: ['K.h.S.h.K.K.S.h.', 'K.K.S.h.K.h.S.o.', 'K.h.S.h.K.K.S.h.', 'K.K.S.h.K..KS.SS'],
}

export const victory: Score = {
    title: 'Above the Clouds', meter: '6/8', key: 'D', bpm: 108, ending: true,
    lead: 'A2d e2c | d2f a3 | g2f e2c | d6',
    pluck: 'DFA dAF | DFA dfa | Bdg Ace | DAd f3',
    bass: 'D,3 A,,3 | F,3 D,3 | G,3 A,3 | D,6',
    drums: ['K...h.S...hh', 'K.....o.....', 'K...h.S.S.S.', 'K.o.........'],
}

export const death: Score = {
    title: 'A Wick of Smoke', meter: '3/4', key: 'Dm', bpm: 66, ending: true,
    lead: 'A2 F E ^C2 | D4 z2',
    pluck: 'z2 D2 A,2 | F,4 z2',
    bass: 'D,2 B,,2 A,,2 | D,4 z2',
}

export const floors = [limestone, glowroot, amethyst, foundry, sunspire]
