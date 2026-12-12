import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const chrome = process.env.CHROME || (process.platform === 'darwin'
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' : 'google-chrome');

export function runPage(html) {
    const temp = mkdtempSync(join(tmpdir(), 'predator-prey-'));
    try {
        const file = join(temp, 'run.html');
        writeFileSync(file, html);
        const dump = execFileSync(chrome, ['--headless', '--log-level=3', '--no-first-run', '--disable-extensions',
            '--user-data-dir=' + temp, '--dump-dom', pathToFileURL(file).href],
            { encoding: 'utf8', maxBuffer: 8 * 1024 ** 2, timeout: 600000 });
        const data = JSON.parse(dump.match(/<body>(.*)<\/body>/s)[1]);
        if (data.error) throw Error(data.error);
        return data;
    } finally {
        rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
    }
}
