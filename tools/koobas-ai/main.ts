import { createServer, type ServerResponse } from 'node:http'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { chromium } from 'playwright'
import { controller } from './controller'
import type { decide } from './ollama'

const root = import.meta.dir
const source = root + '/../../src'
const audio = '/modules/games/koobas/audio-player/'

async function buildAssets() {
    const assets = new Map<string, { type: string, data: Uint8Array }>()
    function file(url: string, path: string, type: string) {
        assets.set(url, { type, data: new Uint8Array(readFileSync(path)) })
    }
    file('/', root + '/index.html', 'text/html')
    file('/game.html', root + '/game.html', 'text/html')
    file('/style.css', root + '/style.css', 'text/css')
    file('/terminal.css', source + '/styles/terminal.css', 'text/css')
    for (const name of ['punch1.wav', 'step.wav', 'ascend.wav', 'player-death.wav', 'apple-bite-1.mp3']) {
        const path = audio + 'files/' + name
        file(path, source + path, name.endsWith('mp3') ? 'audio/mpeg' : 'audio/wav')
    }
    for (const [url, path] of [
        ['/dashboard.js', root + '/dashboard.ts'],
        ['/game.js', root + '/game.ts'],
        ['/build/games/koobas/audio-player/koobas-music.js', source + audio + 'koobas-music.ts'],
    ]) {
        const result = await Bun.build({ entrypoints: [path], target: 'browser' })
        if (!result.success) throw new AggregateError(result.logs, 'Failed to build ' + path)
        assets.set(url, { type: 'text/javascript', data: new Uint8Array(await result.outputs[0].arrayBuffer()) })
    }
    return assets
}

export async function launch(headless = false, infer?: typeof decide) {
    const assets = await buildAssets()
    const browser = await chromium.launch({ headless })
    const page = await browser.newPage({ viewport: null })
    const listeners = new Set<ServerResponse>()
    function publish() {
        const event = 'data: ' + JSON.stringify(player.state) + '\n\n'
        for (const client of listeners) client.write(event)
    }
    const player = controller(page, publish, infer)
    const server = createServer(async (req, res) => {
        res.setHeader('Cache-Control', 'no-store')
        res.setHeader('Content-Security-Policy', "frame-ancestors 'self'")
        const path = req.url!.split('?')[0]
        if (req.headers.host !== host) return res.writeHead(403).end()
        const asset = assets.get(path)
        if (asset) return res.writeHead(200, { 'Content-Type': asset.type }).end(asset.data)
        if (path === '/events') {
            res.writeHead(200, { 'Content-Type': 'text/event-stream' })
            listeners.add(res)
            res.on('close', () => listeners.delete(res))
            publish()
            return
        }
        if (path === '/command' && req.method === 'POST' && req.headers.origin === origin &&
            req.headers['content-type']?.startsWith('application/json')) {
            try {
                let body = ''
                req.setEncoding('utf8')
                for await (const chunk of req) {
                    body += chunk
                    if (body.length > 65536) throw Error('Command too large.')
                }
                player.command(JSON.parse(body))
                return res.writeHead(204).end()
            } catch (error) {
                return res.writeHead(400).end(String(error))
            }
        }
        res.writeHead(404).end()
    })
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const host = '127.0.0.1:' + (server.address() as { port: number }).port
    const origin = 'http://' + host
    const memoryTimer = setInterval(player.refreshMemory, 1000)
    const heartbeat = setInterval(() => {
        for (const client of listeners) client.write(': heartbeat\n\n')
    }, 15000)
    async function close() {
        page.off('close', close)
        clearInterval(heartbeat)
        clearInterval(memoryTimer)
        player.command({ action: 'stop' })
        server.close()
        for (const client of listeners) client.end()
        return browser.close()
    }
    page.once('close', close)
    page.on('pageerror', error => console.error(error))
    await page.goto(origin)
    return { page, player, close }
}

if (import.meta.main) {
    const { close } = await launch()
    console.log('Koobas AI is ready. Close Chromium to quit.')
    process.once('SIGINT', close)
}
