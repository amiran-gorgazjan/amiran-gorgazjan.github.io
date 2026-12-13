export type WindowPage = {
    title: string
    rows: [symbol: string, text: string][]
}

export function createWindow(terminal: HTMLElement, title: string, pages: [WindowPage, ...WindowPage[]]) {
    const board = terminal.querySelector<HTMLElement>('#output')!
    const dialog = document.createElement('dialog')
    dialog.className = 'koobas-window'
    dialog.setAttribute('aria-label', title)
    dialog.innerHTML = `
        <section aria-live="polite" aria-atomic="true">
            <div class="window-title"><strong></strong><span></span></div>
            <dl></dl>
        </section>
        <nav>
            <button type="button" aria-label="Previous page">← Prev</button>
            <button type="button" aria-label="Next page">Next →</button>
            <button type="button" autofocus>Esc Close</button>
        </nav>`
    const [previous, next, close] = dialog.querySelectorAll('button')
    const list = dialog.querySelector('dl')!
    let index = 0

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
    close.onclick = () => dialog.close()
    dialog.onclick = event => {
        event.stopPropagation()
        if (event.target !== dialog) return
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
        switch (event.key) {
            case 'ArrowLeft': showPage(index - 1); break
            case 'ArrowRight': showPage(index + 1); break
            case 'Escape': dialog.close(); break
            default: return
        }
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
