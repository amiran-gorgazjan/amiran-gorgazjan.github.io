export type WindowPage = {
    title: string
    rows: [symbol: string, text: string][]
    menu?: WindowEntry[]
}

export type WindowEntry = {
    label: string
    value: string
    detail: string
    actions: WindowAction[]
}

export type WindowAction = { key: string, label: string, run: () => void, disabled?: boolean }

export function createWindow(
    terminal: HTMLElement, title: string, pages: [WindowPage, ...WindowPage[]],
    actions?: WindowAction[],
) {
    const board = terminal.querySelector<HTMLElement>('#output')!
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
        detail.textContent = entry?.detail ?? ''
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

    function showPage(page: number) {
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
        pages[index].menu?.forEach(({ label, value }, i) => {
            const button = document.createElement('button')
            button.type = 'button'
            button.autofocus = i === 0
            const suffix = document.createElement('span')
            suffix.textContent = value
            button.append(label, suffix)
            button.onfocus = button.onclick = () => {
                if (selected !== i) select(i)
            }
            menu.append(button)
        })
        select(0)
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
        if (event.ctrlKey || event.metaKey || event.altKey) return
        if (event.key === 'Enter' && nav.contains(event.target as Node)) return
        const choice = [...commands, ...choices].find(item => item.key.toLowerCase() === event.key.toLowerCase())
        if (choice) {
            if (!event.repeat && !choice.disabled) choice.run()
        } else if (menu.childElementCount && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
            const count = menu.childElementCount
            const row = (selected + (event.key === 'ArrowUp' ? -1 : 1) + count) % count
            const button = menu.children[row] as HTMLButtonElement
            button.focus()
        } else if (pages.length > 1 && event.key === 'ArrowLeft') showPage(index - 1)
        else if (pages.length > 1 && event.key === 'ArrowRight') showPage(index + 1)
        else return
        event.preventDefault()
        event.stopPropagation()
    }

    return {
        get open() { return dialog.open },
        toggle() {
            if (dialog.open) return dialog.close()
            showPage(0)
            dialog.showModal()
            position()
            dialog.scrollTop = 0
            observer.observe(board)
            observer.observe(terminal)
        },
        destroy() {
            observer.disconnect()
            dialog.close()
            dialog.remove()
        },
    }
}
