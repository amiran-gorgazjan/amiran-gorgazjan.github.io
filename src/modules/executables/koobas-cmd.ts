import type { ExecParams } from '../terminal'

const koobas = {
    description: 'A dungeon crawler game (koobas --help)',
    exec: async (params: ExecParams) => {
        const { main } = await import('../games/koobas/koobas.js')
        const layout = document.body.classList
        const wasMaximized = layout.contains('maximized')
        layout.add('maximized')
        params.terminalEl.classList.add('koobas')
        try {
            await main(params)
        } finally {
            params.terminalEl.classList.remove('koobas')
            layout.toggle('maximized', wasMaximized)
        }
    }
}

export default { koobas }
