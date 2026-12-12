import { signal } from "/modules/signals";

export const $cwd = signal('/srv/public');
export const $currentMachine = signal('amiran');
export const $inputAllowed = signal(true);