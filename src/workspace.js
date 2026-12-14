(() => {
    const find = selector => document.querySelector(selector);
    const all = selector => [...document.querySelectorAll(selector)];
    const body = document.body;
    const editor = find('#editor');
    const mobile = matchMedia('(max-width: 840px)');
    const defaults = () => ({ explorer: true, terminal: !mobile.matches, numbers: true, reader: false, sizes: {} });
    const storageKey = 'portfolio-layout';
    let layout;
    function loadLayout() {
        layout = defaults();
        try {
            Object.assign(layout, JSON.parse(sessionStorage.getItem(storageKey)));
        } catch { /* Storage is optional. */ }
    }
    function saveLayout() {
        try { sessionStorage.setItem(storageKey, JSON.stringify(layout)); } catch {}
    }
    loadLayout();
    let drawerOpen = false;

    // Keep the preferred size when a smaller viewport temporarily limits the panel.
    const workbench = find('.workbench');
    const splitters = all('.splitter').map(handle => {
        const panel = handle.parentElement;
        const vertical = handle.getAttribute('aria-orientation') === 'vertical';
        const key = () => vertical && mobile.matches ? 'drawer' : panel.id;
        const size = () => vertical ? panel.offsetWidth : panel.offsetHeight;
        const position = event => vertical ? event.clientX : -event.clientY;
        const min = vertical ? 160 : 90;
        const max = () => {
            if (!vertical) return Math.max(min, workbench.clientHeight - 160);
            return workbench.clientWidth - (mobile.matches ? 36 : find('.activity').offsetWidth + 340);
        };
        const clamp = value => Math.max(min, Math.min(max(), Math.round(value)));

        function render() {
            const preferred = layout.sizes[key()];
            const pixels = preferred && clamp(preferred);
            panel.style.setProperty('--panel-size', pixels ? pixels + 'px' : '');
            const current = pixels || clamp(size());
            handle.setAttribute('aria-valuemin', min);
            handle.setAttribute('aria-valuemax', max());
            handle.setAttribute('aria-valuenow', current);
            handle.setAttribute('aria-valuetext', current + ' pixels');
        }
        function resize(value) {
            layout.sizes[key()] = clamp(value);
            render();
        }
        function reset() {
            delete layout.sizes[key()];
            render();
            saveLayout();
        }

        let start;
        handle.addEventListener('pointerdown', event => {
            if (!event.isPrimary || event.button !== 0) return;
            start = size() - position(event);
            handle.setPointerCapture(event.pointerId);
            handle.classList.add('dragging');
        });
        handle.addEventListener('pointermove', event => {
            if (event.isPrimary && handle.hasPointerCapture(event.pointerId)) resize(start + position(event));
        });
        handle.addEventListener('lostpointercapture', () => {
            handle.classList.remove('dragging');
            saveLayout();
        });
        handle.addEventListener('dblclick', reset);
        handle.addEventListener('keydown', event => {
            const step = event.shiftKey ? 40 : 10;
            const directions = vertical ? { ArrowLeft: -step, ArrowRight: step } : { ArrowDown: -step, ArrowUp: step };
            if (event.key === 'Enter') return reset();
            if (!(event.key in directions)) return;
            event.preventDefault();
            resize(size() + directions[event.key]);
            saveLayout();
        });
        return render;
    });
    const sizePanels = () => splitters.forEach(render => render());
    window.addEventListener('resize', sizePanels);

    function displayLayout() {
        const { sizes, ...state } = layout;
        if (mobile.matches) state.explorer = drawerOpen;
        body.classList.remove('initial');
        find('.editor').inert = drawerOpen;
        body.classList.toggle('no-explorer', !state.explorer);
        body.classList.toggle('no-terminal', !state.terminal);
        body.classList.toggle('no-numbers', !state.numbers);
        body.classList.toggle('reading', state.reader);
        if (!state.terminal) body.classList.remove('maximized');
        sizePanels();
        for (const [action, enabled] of Object.entries(state)) {
            find(`#settings [data-action="${action}"]`).checked = enabled;
            all(`button[data-action="${action}"]`).forEach(button => button.setAttribute('aria-pressed', enabled));
        }
    }

    function toggle(action) {
        if (action === 'explorer' && mobile.matches) {
            drawerOpen = !drawerOpen;
        } else {
            layout[action] = !layout[action];
            saveLayout();
        }
        displayLayout();
        if (action === 'explorer' && mobile.matches) {
            find(drawerOpen ? '.sidebar-heading [data-action="explorer"]' : '.titlebar > [data-action="explorer"]').focus();
        }
    }
    mobile.addEventListener('change', () => {
        drawerOpen = false;
        displayLayout();
    });
    displayLayout();

    // Line numbers follow the rendered page, including wrapped paragraphs and code.
    const article = find('article');
    const gutter = find('.gutter');
    const lineHeight = () => parseFloat(getComputedStyle(gutter).lineHeight);
    function numberLines() {
        const height = Math.max(article.offsetHeight, editor.clientHeight - lineHeight());
        const count = Math.floor(height / lineHeight());
        gutter.textContent = Array.from({ length: count }, (_, i) => i + 1).join('\n');
    }
    const observer = new ResizeObserver(numberLines);
    observer.observe(article);
    observer.observe(editor);
    editor.addEventListener('scroll', () => {
        find('#position').textContent = `Ln ${1 + Math.floor(editor.scrollTop / lineHeight())}, Col 1`;
    });

    const outline = find('#outline');
    const headings = all('article h1, article h2, article h3');
    outline.hidden = !headings.length;
    headings.forEach((heading, i) => {
        heading.id ||= 'section-' + i;
        const link = document.createElement('a');
        link.href = '#' + heading.id;
        link.textContent = heading.textContent;
        link.addEventListener('click', () => {
            if (drawerOpen) toggle('explorer');
            body.classList.remove('maximized');
        });
        outline.querySelector('div').append(link);
    });

    // A post occupies a preview tab. Keep closed tabs hidden until reopened.
    const activeTab = find('.tab:has([aria-current])');
    function updateTabs() {
        const tabs = all('.tab:not([hidden])');
        find('#open-files').replaceChildren(...tabs.map(tab => tab.querySelector('a').cloneNode(true)));
        activeTab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    function closeTab(tab) {
        const path = tab.querySelector('a').pathname;
        const other = all('.tab:not([hidden])').find(item => item !== tab);
        if (!other) return openPicker();
        try { sessionStorage.setItem('closed:' + path, '1'); } catch {}
        if (tab === activeTab) {
            location.href = other.querySelector('a').href;
        } else {
            tab.hidden = true;
            updateTabs();
        }
    }
    window.addEventListener('pageshow', event => {
        if (event.persisted) {
            drawerOpen = false;
            loadLayout();
            displayLayout();
            find('dialog:modal')?.close();
        }
        try {
            sessionStorage.removeItem('closed:' + activeTab.querySelector('a').pathname);
            for (const tab of all('.tab')) {
                tab.hidden = !!sessionStorage.getItem('closed:' + tab.querySelector('a').pathname);
            }
        } catch {}
        updateTabs();
    });

    const picker = find('#picker');
    const input = find('#picker input');
    let results = [];
    let selected = 0;
    function select(index) {
        if (!results.length) return;
        results[selected]?.classList.remove('selected');
        selected = (index + results.length) % results.length;
        results[selected]?.classList.add('selected');
        results[selected]?.scrollIntoView({ block: 'nearest' });
    }
    function filterFiles() {
        const query = input.value.toLowerCase().trim();
        results = all('.results a').filter(link => {
            const matches = !picker.dataset.group || link.dataset.group === picker.dataset.group;
            link.hidden = !matches || !link.textContent.toLowerCase().includes(query);
            link.classList.remove('selected');
            return !link.hidden;
        });
        find('#picker p').hidden = results.length > 0;
        select(0);
    }
    function openPicker(group = '') {
        picker.dataset.group = group;
        input.value = '';
        input.placeholder = group === 'run' ? 'Run a demo…' : group === 'posts' ? 'Search posts…' : 'Search files by name…';
        picker.showModal();
        filterFiles();
    }
    input.addEventListener('input', filterFiles);
    input.addEventListener('keydown', event => {
        if (event.key === 'Enter') results[selected]?.click();
        if (['ArrowDown', 'ArrowUp'].includes(event.key)) {
            event.preventDefault();
            select(selected + (event.key === 'ArrowDown' ? 1 : -1));
        }
    });
    for (const link of all('.results a')) {
        link.addEventListener('mouseenter', () => select(results.indexOf(link)));
    }

    function focusTerminal() {
        const dialog = find('#terminal dialog[open]');
        (dialog || find(find('#prompt').offsetWidth ? '#prompt' : '#terminal')).focus();
    }
    function toggleTerminal() {
        if (drawerOpen) toggle('explorer');
        toggle('terminal');
        if (layout.terminal) focusTerminal();
        else editor.focus();
    }

    const actions = {
        explorer: () => toggle('explorer'),
        numbers: () => toggle('numbers'),
        reader: () => toggle('reader'),
        terminal: toggleTerminal,
        maximize: () => {
            body.classList.toggle('maximized');
            focusTerminal();
        },
        settings: () => find('#settings').showModal(),
        dismiss: () => find('#settings').close(),
        reset: () => {
            try { sessionStorage.removeItem(storageKey); } catch {}
            layout = defaults();
            drawerOpen = false;
            body.classList.remove('maximized');
            displayLayout();
            find('#settings').close();
        },
        window: () => window.open(location.href, '_blank', 'noopener'),
        back: () => history.back(),
        forward: () => history.forward(),
        search: () => openPicker(),
        posts: () => openPicker('posts'),
        run: () => openPicker('run'),
        close: button => closeTab(button.closest('.tab') || activeTab),
        outline: () => {
            if (outline.hidden) return openPicker();
            const wasHidden = body.classList.contains('no-explorer');
            if (wasHidden) toggle('explorer');
            outline.open = wasHidden || !outline.open;
            if (outline.open) outline.querySelector('a').focus();
        },
    };

    document.addEventListener('click', event => {
        for (const menu of all('.menus details[open]')) {
            if (event.target !== menu.querySelector('summary')) menu.open = false;
        }
        if (event.target.matches('dialog')) {
            const rect = event.target.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
                event.target.close();
            }
        }
        const target = event.target.closest('[data-action]');
        if (target) actions[target.dataset.action]?.(target);
    });

    document.addEventListener('keydown', event => {
        if (find('dialog:modal')) return;
        if (event.key === 'Escape') {
            all('.menus details').forEach(menu => menu.open = false);
            if (drawerOpen) toggle('explorer');
            body.classList.remove('maximized');
        }
        if (event.ctrlKey || event.metaKey) {
            const action = { p: 'search', b: 'explorer', '`': 'terminal' }[event.key];
            if (action) {
                event.preventDefault();
                actions[action]();
            }
        }
    });
})();
