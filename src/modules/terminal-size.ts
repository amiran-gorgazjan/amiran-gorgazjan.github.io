export function observeTerminalSize(
    terminal: HTMLElement,
    onResize: (columns: number, rows: number) => void,
) {
    const output = terminal.querySelector<HTMLElement>('#output')!;
    let columns = 0;
    let rows = 0;

    function measure() {
        if (!terminal.clientHeight) return;
        // Measure the actual row style, including fractional character widths.
        const sample = document.createElement('div');
        sample.style.cssText = 'position:absolute;visibility:hidden;width:max-content';
        sample.textContent = '0'.repeat(80);
        output.append(sample);
        const cell = sample.getBoundingClientRect();
        sample.remove();
        if (!cell.width || !cell.height) return;

        const style = getComputedStyle(terminal);
        const height = terminal.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
        const nextColumns = Math.floor(output.clientWidth * 80 / cell.width);
        const nextRows = Math.floor(height / cell.height);
        if (nextColumns === columns && nextRows === rows) return;

        columns = nextColumns;
        rows = nextRows;
        onResize(columns, rows);
    }

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(terminal);
    return () => observer.disconnect();
}
