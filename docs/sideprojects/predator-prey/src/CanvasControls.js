class CanvasControls extends Observable {
    constructor(selectors) {
        super();
        this.canvasEl = document.querySelector(selectors.canvas);
        this.toolEl = document.querySelector(selectors.tool);
    }

    get selectedTool() {
        return this.toolEl.querySelector('input:checked').value;
    }

    connect() {
        const canvas = this.canvasEl;
        const isBrush = tool => tool === 'barrier' || tool === 'erase';
        const updateTouchAction = () => {
            canvas.style.touchAction = isBrush(this.selectedTool) ? 'none' : '';
        };
        this.toolEl.addEventListener('change', updateTouchAction);
        updateTouchAction();

        canvas.addEventListener('click', event => {
            const position = this.getPosition(event);
            const tool = this.selectedTool;
            if (!this.toolEl.disabled && !isBrush(tool) && position) {
                this.trigger('click.canvas', position, tool);
            }
        });

        let stroke;
        const draw = event => {
            if (this.toolEl.disabled || !stroke || event.pointerId !== stroke.pointerId) {
                return;
            }

            const previousPosition = stroke.position;
            const position = this.getPosition(event);
            stroke.position = position;
            if (!position) {
                return;
            }
            if (!previousPosition || previousPosition.x >= canvas.width || previousPosition.y >= canvas.height) {
                this.trigger('edit.canvas', [position], stroke.blocked);
                return;
            }

            const dx = position.x - previousPosition.x;
            const dy = position.y - previousPosition.y;
            const steps = Math.max(Math.abs(dx), Math.abs(dy));
            const cells = [];
            for (let i = 1; i <= steps; i += 1) {
                cells.push({
                    x: Math.round(previousPosition.x + dx * i / steps),
                    y: Math.round(previousPosition.y + dy * i / steps),
                });
            }

            if (cells.length) {
                this.trigger('edit.canvas', cells, stroke.blocked);
            }
        };

        const endStroke = event => {
            if (stroke && event.pointerId === stroke.pointerId) {
                stroke = undefined;
            }
        };

        canvas.addEventListener('pointerdown', event => {
            const tool = this.selectedTool;
            if (this.toolEl.disabled || !isBrush(tool) || stroke || event.button !== 0) {
                return;
            }

            stroke = { pointerId: event.pointerId, blocked: tool === 'barrier' };
            canvas.setPointerCapture(event.pointerId);
            draw(event);
        });
        canvas.addEventListener('pointermove', draw);
        canvas.addEventListener('pointerup', event => {
            draw(event);
            endStroke(event);
        });
        canvas.addEventListener('pointercancel', endStroke);
        canvas.addEventListener('lostpointercapture', endStroke);
    }

    getPosition(event) {
        const canvas = this.canvasEl;
        const rect = canvas.getBoundingClientRect();
        const x = Math.floor((event.clientX - rect.left) * canvas.width / rect.width);
        const y = Math.floor((event.clientY - rect.top) * canvas.height / rect.height);

        if (x >= 0 && x < canvas.width && y >= 0 && y < canvas.height) {
            return { x, y };
        }
    }
}
