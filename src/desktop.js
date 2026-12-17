// The Run picker is the registry. Ordinary links keep their standalone URLs.
const apps = new Map([...document.querySelectorAll('a[data-group="run"]')]
    .map(link => [link.href, link.textContent.trim()]));
const windows = new Map();
const desktop = document.createElement('div');
desktop.className = 'desktop';
const dock = document.createElement('nav');
dock.className = 'dock';
dock.setAttribute('aria-label', 'Minimized windows');
document.body.append(desktop, dock);

document.addEventListener('click', event => {
    const link = event.target.closest('a');
    if (!apps.has(link?.href) || event.defaultPrevented || event.button ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    link.closest('dialog')?.close();
    if (!windows.has(link.href)) windows.set(link.href, createWindow(link.href, apps.get(link.href)));
    windows.get(link.href).open(link);
});

function layout() {
    desktop.style.bottom = dock.childElementCount ? '62px' : '0';
    for (const app of windows.values()) app.render();
}
window.addEventListener('resize', layout);

function createWindow(url, title) {
    const panel = document.createElement('section');
    panel.className = 'app-window';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', title);
    panel.innerHTML = `
        <div class="window-bar">
            <div class="traffic">
                <button title="Close" aria-label="Close">×</button>
                <button title="Minimize" aria-label="Minimize">−</button>
                <button title="Zoom" aria-label="Zoom">⤢</button>
            </div>
            <strong></strong>
        </div>
        <iframe></iframe>`;
    const bar = panel.firstElementChild;
    const frame = panel.querySelector('iframe');
    const [close, minimize, zoom] = bar.querySelectorAll('button');
    const tile = document.createElement('button');
    tile.textContent = frame.title = bar.querySelector('strong').textContent = title;
    tile.setAttribute('aria-label', 'Restore ' + title);
    let launcher;
    let zoomed = false;
    let preferred;
    const offset = windows.size * 24;
    let drag;

    function raise() {
        // Reordering iframe nodes in the DOM would reload the running apps.
        windows.delete(url);
        windows.set(url, app);
        let layer = 0;
        for (const other of desktop.children) {
            other.classList.toggle('front', other === panel);
        }
        for (const other of windows.values()) other.panel.style.zIndex = ++layer;
    }

    function render() {
        const w = desktop.clientWidth;
        const h = desktop.clientHeight;
        const width = Math.min(960, w * .92, Math.max(320, (h - 96) * 16 / 9));
        const height = width * 9 / 16 + bar.offsetHeight;
        const rect = preferred ?? {
            x: (w - width) / 2 + offset, y: (h - height) / 2 + offset, width, height,
        };
        const compact = w <= 540 || h <= 360;
        zoom.disabled = compact;
        const fit = zoomed || compact;
        const actualWidth = fit ? w : Math.min(w, rect.width);
        const actualHeight = fit ? h : Math.min(h, rect.height);
        panel.classList.toggle('filled', fit);
        Object.assign(panel.style, {
            left: Math.max(0, Math.min(rect.x, w - actualWidth)) + 'px',
            top: Math.max(0, Math.min(rect.y, h - actualHeight)) + 'px',
            width: actualWidth + 'px', height: actualHeight + 'px',
        });
    }

    function open(link) {
        launcher = link;
        const restoring = panel.hidden;
        panel.hidden = false;
        tile.remove();
        raise();
        layout();
        frame.focus();
        if (restoring) frame.contentWindow.postMessage('desktop:restore', location.origin);
    }

    function dismiss() {
        layout();
        const next = [...windows.values()].reverse().find(other => !other.panel.hidden);
        if (next) next.focus();
        else if (launcher.offsetWidth) launcher.focus();
        else document.querySelector('#editor').focus();
    }

    close.onclick = () => {
        windows.delete(url);
        panel.remove();
        dismiss();
    };
    minimize.onclick = () => {
        frame.contentWindow.postMessage('desktop:minimize', location.origin);
        panel.hidden = true;
        dock.append(tile);
        dismiss();
    };
    tile.onclick = () => open(launcher);
    zoom.onclick = () => {
        zoomed = !zoomed;
        zoom.title = zoom.ariaLabel = zoomed ? 'Restore size' : 'Zoom';
        render();
        frame.focus();
    };
    bar.ondblclick = event => {
        if (!event.target.closest('button')) zoom.click();
    };

    for (const side of ['n', 'e', 's', 'w', 'ne', 'nw', 'se', 'sw']) {
        const grip = document.createElement('div');
        grip.dataset.edge = side;
        panel.append(grip);
    }
    panel.onpointerdown = event => {
        raise();
        const edge = event.target.dataset.edge;
        if (event.button || !event.isPrimary || panel.classList.contains('filled') ||
            (!edge && !bar.contains(event.target)) || event.target.closest('button')) return;
        panel.setPointerCapture(event.pointerId);
        drag = { edge, x: event.clientX, y: event.clientY, rect: panel.getBoundingClientRect() };
        desktop.classList.add('dragging');
    };
    panel.onpointermove = event => {
        if (!drag || !panel.hasPointerCapture(event.pointerId)) return;
        const { rect, edge } = drag;
        const dx = event.clientX - drag.x;
        const dy = event.clientY - drag.y;
        let { left, top, right, bottom } = rect;
        if (!edge) {
            left = Math.max(0, Math.min(left + dx, desktop.clientWidth - rect.width));
            top = Math.max(0, Math.min(top + dy, desktop.clientHeight - rect.height));
            right = left + rect.width;
            bottom = top + rect.height;
        } else {
            if (edge.includes('w')) left = Math.max(0, Math.min(left + dx, right - 320));
            if (edge.includes('n')) top = Math.max(0, Math.min(top + dy, bottom - 210));
            if (edge.includes('e')) right = Math.min(desktop.clientWidth, Math.max(right + dx, left + 320));
            if (edge.includes('s')) bottom = Math.min(desktop.clientHeight, Math.max(bottom + dy, top + 210));
        }
        preferred = { x: left, y: top, width: right - left, height: bottom - top };
        render();
    };
    panel.onlostpointercapture = () => {
        drag = null;
        desktop.classList.remove('dragging');
        frame.focus();
    };
    panel.onfocusin = raise;
    frame.onload = () => {
        frame.contentDocument?.addEventListener('pointerdown', raise, true);
        if (panel.hidden) frame.contentWindow.postMessage('desktop:minimize', location.origin);
        else if (panel.classList.contains('front')) frame.contentWindow.focus();
    };
    const app = { panel, render, open, focus() { raise(); frame.focus(); } };
    frame.src = url;
    desktop.append(panel);
    return app;
}
