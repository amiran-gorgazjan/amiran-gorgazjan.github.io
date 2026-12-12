import fs, { getAutocompleteSuggestion } from '/modules/executables/fs';
import email from '/modules/executables/email';
import { $cwd, $inputAllowed, $currentMachine } from '/modules/state';
import { effect } from '/modules/signals';
import koobas from '/modules/executables/koobas-cmd';

const outputEl = document.getElementById('output')!;
const promptEl = document.querySelector<HTMLInputElement>('#prompt')!;
const terminalEl = document.getElementById('terminal')!;
const cmdEl = document.getElementById('cmd')!;
const pathEl = document.getElementById('path')!;

const cliHistory : string[] = [];
let historyIndex = 0;

const safeText = (text: string) => {
    if (typeof text !== 'string') {
        try {
            text = JSON.stringify(text);
        } catch (e) {
            text = String(text);
        }
    }

    // Replace < and > with &lt; and &gt;
    text = text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
    return text.split('\n').map(line => line.slice(0, 80)).join('\n');
}

const print = (text: string) => {
    outputEl.innerHTML += safeText(text) + '\n';
    terminalEl.scrollTop = terminalEl.scrollHeight;
};

const dangerouslyPrintHTML = (html: string, { replace = false } = {}) => {
    if (replace) {
        outputEl.innerHTML = html;
    } else {
        outputEl.innerHTML += html;
    }

    setTimeout(() => {
        terminalEl.scrollTop = terminalEl.scrollHeight;
    }, 100);
};

// replaces the innerHTML with the new lines
// each line has a DIV with an id of line-<index>
// if the line is exactly the same as the previous one, it won't be replaced
// Order must always be the same and all the lines must be present every render
const lastLines: string[] = [];
const optimisedDangerousLinePrint = (lines : string[] = []) => {
    lines.forEach((line, index) => {
        if (lastLines[index] === line) {
            return;
        }

        const maybeLineEl = outputEl.querySelector(`#line-${index}`);

        if (maybeLineEl) {
            maybeLineEl.innerHTML = line;
        } else {
            outputEl.innerHTML += `<div id="line-${index}">${line}</div>`;
        }

        lastLines[index] = line;
    });
}

// Shake the terminal for 100 ms
const shake = () => {
    terminalEl.classList.add('shake');
    setTimeout(() => {
        terminalEl.classList.remove('shake');
    }, 100);
};

const clear = () => {
    outputEl.textContent = '';
    lastLines.length = 0;
};

document.querySelectorAll('[data-action="clear"]').forEach(button => {
    button.addEventListener('click', () => {
        if ($inputAllowed.value) clear();
    });
});

const commands = {
    help: {
        description: 'List all available commands',
        exec: ({ print }: ExecParams) => {
            Object.keys(commands).filter(isCommandName).forEach((command) => {
                const description = commands[command].description;
                print(`${command} - ${description}`);
            });
        },
    },
    clear: {
        description: 'Clear the terminal screen',
        exec: clear,
    },
    history: {
        description: 'List all commands executed in this session',
        exec: ({ print }: ExecParams) => {
            cliHistory.forEach((command) => {
                print(command);
            });
        },
    },
    ...fs,
    ...email,
    ...koobas,
};

type CommandName = keyof typeof commands;

function isCommandName(name: string): name is CommandName {
    return name in commands;
}

export type ExecParams = {
    print: typeof print;
    clear: typeof clear;
    dangerouslyPrintHTML: typeof dangerouslyPrintHTML;
    optimisedDangerousLinePrint: typeof optimisedDangerousLinePrint;
    params: string[];
    terminalEl: HTMLElement;
    shake: typeof shake;
};

const exec = async (inputString: string) => {
    const args = inputString.trim().split(' ');
    const name = args[0];
    const params = args.slice(1).filter(p => p !== '');

    if (isCommandName(name)) {
        const style = cmdEl.style.display;
        cmdEl.style.display = 'none';
        terminalEl.focus();
        $inputAllowed.value = false;

        try {
            await commands[name].exec({
                print, clear, dangerouslyPrintHTML, optimisedDangerousLinePrint,
                params, terminalEl, shake,
            });
        } catch (e) {
            console.error(e);
            if (typeof e === 'object' && e !== null && 'message' in e) {
                print(`Process exited with error: ${e.message}`);
            }
        }

        $inputAllowed.value = true;
        cmdEl.style.display = style;
    } else {
        print(`Command not found: ${name}`);
        print(`Type 'help' to list all available commands`)
    }
};

terminalEl.addEventListener('click', () => {
    if (window.getSelection()?.toString()) return;
    if ($inputAllowed.value) promptEl.focus();
    else terminalEl.focus();
});

promptEl.addEventListener('keydown', async (e) => {
    if (!$inputAllowed.value || e.isComposing) return;

    const inputValue = promptEl.value;
    if (e.key === 'Enter' && inputValue.trim()) {
        print(`${pathEl.textContent} ${inputValue}`);
        cliHistory.push(inputValue);
        historyIndex = 0;
        promptEl.value = '';
        await exec(inputValue);
        if (document.activeElement === terminalEl) promptEl.focus();
        terminalEl.scrollTop = terminalEl.scrollHeight;
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        e.preventDefault();
        const next = historyIndex + (e.key === 'ArrowUp' ? 1 : -1);
        historyIndex = Math.max(0, Math.min(cliHistory.length, next));
        promptEl.value = cliHistory[cliHistory.length - historyIndex] || '';
    } else if (e.key === 'Tab' && !e.shiftKey && inputValue) {
        const suggestion = getAutocompleteSuggestion(inputValue.split(' ').pop());
        if (suggestion) {
            e.preventDefault();
            promptEl.value += suggestion;
        }
    }
});

effect(() => {
    document.getElementById('host')!.textContent = `amiran@${$currentMachine.value}`;
    document.getElementById('cwd')!.textContent = $cwd.value;
});
