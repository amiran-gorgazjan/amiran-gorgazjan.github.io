const turbine =
    '<path d="M17 33 18 13 20 33Z" fill="#80999e"/><g fill="#eaffff" stroke="#487482" stroke-width="1.3"><path d="M18 14 15 8 18 1 19 14 25 14 32 21 18 16 15 21 5 23Z"/><circle cx="18" cy="15" r="2.6" fill="#ff9151"/></g>';
const waves = '<path d="M2 28Q7 24 12 28T22 28T34 28V33H2Z" fill="#30c4de"/>';
export const tools = {
    inspect: [
        'Look',
        'Drag to orbit · Scroll to zoom · Click a hex to inspect',
        '<path stroke="#936043" stroke-width="5" stroke-linecap="round" d="M22 22 32 32"/><circle cx="15" cy="15" r="11" stroke="#375968" stroke-width="4" fill="#90dbec"/><path d="M9 15Q9 9 15 9" fill="none" stroke="white" stroke-width="3"/>',
    ],
    earth: [
        'Earth',
        'Pick up soil from an empty hex or a riverbed',
        '<path fill="#a96c3d" d="M2 10H34V25L18 34 2 25Z"/><path fill="#7abd46" d="M2 10 18 2 34 10 18 19Z"/><path fill="#477c37" d="M2 10 18 19 34 10V14L18 23 2 14Z"/><path fill="#6c472b" opacity=".55" d="M18 23 34 14V25L18 34Z"/>',
    ],
    mill: [
        'Mill',
        'Build a watermill on flowing water',
        '<path fill="#f3d09a" d="M4 13H29V30H4Z"/><path fill="#d25532" d="M1 14 15 2 32 14Z"/><g stroke="#874e2f" fill="none"><circle cx="22" cy="22" r="10" stroke-width="4"/><path stroke-width="2" d="M12 22H32M22 12V32M15 15 29 29M15 29 29 15"/></g>' +
            waves,
    ],
    dam: [
        'Dam',
        'Dam a river · Click an existing dam to lower or raise its gate',
        '<path fill="#829ba2" d="M6 6H30L35 29H1Z"/><path stroke="#d7e4dc" stroke-width="4" d="M10 7 6 29M18 7V29M26 7 30 29"/><path stroke="#ec9a34" stroke-width="4" d="M3 6H33"/>' +
            waves,
    ],
    wind: ['Wind', 'Place a turbine on exposed high ground', turbine],
    farm: [
        'Farm',
        'Build a wind farm · Leave space upwind to avoid wakes',
        '<g transform="translate(-2 9)scale(.69)">' +
            turbine +
            '</g><g transform="translate(10 0)scale(.92)">' +
            turbine +
            '</g>',
    ],
    solar: [
        'Solar',
        'Place panels on a sunny slope facing the low edge',
        '<circle cx="25" cy="9" r="8" fill="#ffc33a"/><path stroke="#48626b" stroke-width="3" d="M18 19V32M8 32H27"/><path fill="#2963aa" d="M7 10H30L35 26H1Z"/><path stroke="#bce2ef" fill="none" d="M7 10H30L35 26H1ZM4 18H32M13 10 11 26M22 10 24 26"/>',
    ],
    battery: [
        'Battery',
        'Store daytime surplus for calm nights · 48 kWh',
        '<rect x="12" y="1" width="12" height="6" rx="2" fill="#355761"/><rect x="6" y="5" width="24" height="29" rx="4" fill="#409d75"/><path fill="#fff3a4" d="M21 7 10 21H17L15 31 26 16H19Z"/>',
    ],
    pump: [
        'Pump',
        'Build pumped storage uphill within 3 hexes of water',
        '<path fill="#60837e" d="M1 32 7 8H23L35 32Z"/><ellipse fill="#31bfd7" cx="15" cy="8" rx="9" ry="4"/><path stroke="#f8d178" stroke-width="3" fill="none" d="M23 25V6M17 12 23 5 29 12"/>' +
            waves,
    ],
    pole: [
        'Pole',
        'Connect remote generators · Reach is 3 hexes per link',
        '<path fill="none" stroke="#466573" stroke-width="2.5" d="M10 34 18 2 26 34M4 12H32M2 20H34M11 30 22 20M25 30 14 20"/><path stroke="#ed9334" stroke-width="4" d="M4 12V16M32 12V16M3 20V24M33 20V24"/>',
    ],
    remove: [
        'Remove',
        'Remove a structure or power pole',
        '<path fill="#9c6640" d="M5 30 24 8 29 13 11 35Z"/><path fill="#637b87" d="M10 6 17 1 34 18 28 25Z"/><path fill="#fa8156" d="M24 21 30 15 34 19 28 25Z"/>',
    ],
    undo: [
        'Undo',
        'Return to the moment before the last edit',
        '<path d="M13 5 2 15 13 25V18Q29 15 29 31Q39 9 13 11Z" fill="#427680"/>',
    ],
};
