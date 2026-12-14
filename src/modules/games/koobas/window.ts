export type WindowPage = {
    title: string
    rows: [symbol: string, text: string][]
    menu?: WindowEntry[]
    columns?: { title: string, empty: string, start: number }[]
}

function columnAt(page: WindowPage, row: number) {
    return page.columns?.findLastIndex(column => row >= column.start) ?? 0
}

function menuRow(page: WindowPage, column: number, offset: number) {
    if (page.columns && !page.columns[column]) return
    const start = page.columns?.[column]?.start ?? 0
    const end = page.columns?.[column + 1]?.start ?? page.menu?.length ?? 0
    return end > start ? Math.max(start, Math.min(start + offset, end - 1)) : undefined
}

export type WindowEntry = {
    id: string
    label: string
    value: string
    detail: WindowDetail[]
    note?: string
    actions: WindowAction[]
    onKey?: (key: string) => boolean
}

export type WindowDetail = { text: string, tone?: 'gain' | 'loss' }

export type WindowAction = { key: string, label: string, run: () => void, disabled?: boolean }

const banners: Record<string, string[]> = {
    Koobas: [
        '█  █ ▄██▄ ▄██▄ ███▄ ▄██▄ ▄██▀',
        '█▄█▀ █  █ █  █ █▄▄▀ █  █ ▀▄▄ ',
        '█ ▀█ █  █ █  █ █  █ █▀▀█   ▀█',
        '▀  ▀ ▀██▀ ▀██▀ ▀▀▀  ▀  ▀ ▀██▀',
    ],
    Death: [
        '    ▄█████▄    ',
        '─╴ █ ▀ █ ▀ █ ╶─',
        '   ▀█▄ ▴ ▄█▀   ',
        '     ▀▐▌▀     ',
    ],
    Victory: [
        '   ·    ╷    ·   ',
        '  ╲  ▄█████▄  ╱  ',
        ' ── ▐███████▌ ── ',
        '▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀▀',
    ],
}

export function createWindow(
    terminal: HTMLElement, title: string, pages: [WindowPage, ...WindowPage[]],
    actions?: WindowAction[],
) {
    const output = terminal.querySelector<HTMLElement>('#output')!
    const board = output.childElementCount ? output : terminal
    const dialog = document.createElement('dialog')
    dialog.className = 'koobas-window'
    dialog.setAttribute('aria-label', title)
    dialog.innerHTML = `
        <section aria-live="polite" aria-atomic="true">
            <div class="window-title"><strong></strong><span></span></div>
            <dl></dl>
            <div class="window-menu"></div>
            <div class="window-detail"></div>
        </section>
        <nav>
            <button type="button" aria-label="Previous page">← Prev</button>
            <button type="button" aria-label="Next page">Next →</button>
        </nav>`
    if (banners[title]) {
        const banner = document.createElement('div')
        banner.className = 'window-banner'
        banner.setAttribute('aria-hidden', 'true')
        for (const line of banners[title]) {
            const row = document.createElement('div')
            row.textContent = line
            banner.append(row)
        }
        dialog.prepend(banner)
    }
    const [previous, next] = dialog.querySelectorAll('button')
    const list = dialog.querySelector('dl')!
    const menu = dialog.querySelector<HTMLElement>('.window-menu')!
    const detail = dialog.querySelector<HTMLElement>('.window-detail')!
    const nav = dialog.querySelector('nav')!
    const choices = actions ?? [{ key: 'Escape', label: 'Esc Close', run: () => dialog.close() }]
    let index = 0
    let selected = 0
    let commands: WindowAction[] = []
    function actionButton(command: WindowAction) {
        const button = document.createElement('button')
        button.type = 'button'
        button.textContent = command.label
        button.disabled = !!command.disabled
        button.onclick = command.run
        return button
    }
    const fixed = choices.map(actionButton)
    nav.append(...fixed)
    let contextual: HTMLButtonElement[] = []

    function select(row: number) {
        const entries = pages[index].menu ?? []
        selected = row
        const entry = entries[row]
        detail.replaceChildren()
        entry?.detail.forEach(({ text, tone }, i) => {
            if (i) detail.append(' · ')
            const span = document.createElement('span')
            span.textContent = text
            if (tone) span.className = tone
            detail.append(span)
        })
        if (entry?.note) detail.append(detail.childNodes.length ? '\n' : '', entry.note)
        for (const [i, button] of menu.querySelectorAll('button').entries()) {
            button.tabIndex = i === row ? 0 : -1
            button.setAttribute('aria-pressed', String(i === row))
        }
        commands = entry?.actions ?? []
        for (const button of contextual) button.remove()
        contextual = commands.map(actionButton)
        next.after(...contextual)
        if (fixed.length) fixed[0].autofocus = !entry
    }

    function showPage(page: number, row = 0) {
        index = Math.max(0, Math.min(page, pages.length - 1))
        const { title: subtitle, rows } = pages[index]
        dialog.querySelector('strong')!.textContent = `${title} / ${subtitle}`
        dialog.querySelector('span')!.textContent = pages.length > 1 ? `${index + 1}/${pages.length}` : ''
        list.replaceChildren()
        for (const [symbol, text] of rows) {
            const term = document.createElement('dt')
            const description = document.createElement('dd')
            term.textContent = symbol
            description.textContent = text
            list.append(term, description)
        }
        menu.replaceChildren()
        const { columns } = pages[index]
        dialog.classList.toggle('split-menu', !!columns)
        const panes = columns?.map(({ title, empty }, column) => {
            const pane = document.createElement('div')
            pane.setAttribute('role', 'group')
            pane.setAttribute('aria-label', title)
            const heading = document.createElement('strong')
            heading.textContent = title
            pane.append(heading)
            if (menuRow(pages[index], column, 0) === undefined) pane.append(empty)
            menu.append(pane)
            return pane
        })
        pages[index].menu?.forEach(({ label, value }, i) => {
            const button = document.createElement('button')
            button.type = 'button'
            button.autofocus = i === row
            const suffix = document.createElement('span')
            suffix.textContent = value
            button.append(label, suffix)
            button.onfocus = button.onclick = () => {
                if (selected !== i) select(i)
            }
            const pane = panes?.[columnAt(pages[index], i)] ?? menu
            pane.append(button)
        })
        select(row)
        previous.hidden = next.hidden = pages.length === 1
        const focused = document.activeElement
        previous.disabled = index === 0
        next.disabled = index === pages.length - 1
        if (focused === next && next.disabled) previous.focus()
        if (focused === previous && previous.disabled) next.focus()
        dialog.scrollTop = 0
    }

    // Modal coordinates are relative to the browser viewport.
    function position() {
        if (!dialog.open) return
        const rect = board.getBoundingClientRect()
        dialog.style.left = `${rect.left + rect.width / 2}px`
        dialog.style.top = `${rect.top + rect.height / 2}px`
        dialog.style.maxWidth = `${rect.width}px`
        dialog.style.maxHeight = `${rect.height}px`
    }

    const observer = new ResizeObserver(position)
    terminal.append(dialog)
    previous.onclick = () => showPage(index - 1)
    next.onclick = () => showPage(index + 1)
    dialog.oncancel = event => {
        if (actions) event.preventDefault()
    }
    dialog.onclick = event => {
        event.stopPropagation()
        if (actions || event.target !== dialog) return
        const { left, right, top, bottom } = dialog.getBoundingClientRect()
        if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
            dialog.close()
        }
    }
    dialog.onclose = () => {
        if (!dialog.open) observer.disconnect()
    }
    dialog.onkeydown = event => {
        if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return
        if (event.key === ' ' && nav.contains(event.target as Node)) return
        const entries = pages[index].menu
        const choice = [...commands, ...choices].find(item => item.key.toLowerCase() === event.key.toLowerCase())
        if (choice) {
            if (!event.repeat && !choice.disabled) choice.run()
        } else if (!event.repeat && entries?.[selected]?.onKey?.(event.key)) {
            menu.querySelectorAll('span').forEach((suffix, i) => {
                suffix.textContent = entries[i].value
            })
        } else if (entries?.length && (event.key === 'ArrowUp' || event.key === 'ArrowDown' ||
            (pages[index].columns && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')))) {
            const page = pages[index]
            const column = columnAt(page, selected)
            const offset = selected - (page.columns?.[column].start ?? 0)
            const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0
            const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0
            const row = menuRow(page, column + dx, offset + dy)
            if (row !== undefined) menu.querySelectorAll('button')[row].focus()
        } else if (pages.length > 1 && event.key === 'ArrowLeft') showPage(index - 1)
        else if (pages.length > 1 && event.key === 'ArrowRight') showPage(index + 1)
        else return
        event.preventDefault()
        event.stopPropagation()
    }

    function open() {
        dialog.showModal()
        position()
        dialog.scrollTop = 0
        observer.observe(board)
        observer.observe(terminal)
    }

    return {
        get open() { return dialog.open },
        toggle() {
            if (dialog.open) return dialog.close()
            showPage(0)
            open()
        },
        refresh(page: WindowPage) {
            const id = pages[index].menu?.[selected]?.id
            const entries = page.menu ?? []
            const match = entries.findIndex(entry => entry.id === id)
            const column = columnAt(pages[index], selected)
            const offset = selected - (pages[index].columns?.[column].start ?? 0)
            const row = match >= 0 ? match : menuRow(page, column, offset) ?? 0
            pages[index] = page
            showPage(index, row)
            if (!dialog.open) open()
            const target = menu.querySelector<HTMLButtonElement>('[aria-pressed=true]') ?? fixed[0]
            target?.focus()
        },
        destroy() {
            observer.disconnect()
            dialog.close()
            dialog.remove()
        },
    }
}
