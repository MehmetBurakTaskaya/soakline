export interface KeyActions {
  toggle(): void;
  restart(): void;
  skip(): void;
  wind(delta: number): void;
  calm(): void;
  preset(index: number): void;
  slower(): void;
  faster(): void;
  best(): void;
  worst(): void;
  box(): void;
  theme(): void;
  help(): void;
}

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target instanceof HTMLInputElement) return target.type !== 'checkbox' && target.type !== 'range';
  return target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;
}

export function bindKeys(a: KeyActions): void {
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || isTyping(e.target)) return;
    if (document.querySelector('dialog[open]') && e.key !== '?') return;
    const onRange = e.target instanceof HTMLInputElement && e.target.type === 'range';
    const onButton = e.target instanceof HTMLButtonElement;
    const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    let handled = true;
    switch (key) {
      case ' ':
        if (onButton) return;
        a.toggle();
        break;
      case 'r':
        a.restart();
        break;
      case 'e':
        a.skip();
        break;
      case 'ArrowLeft':
      case 'ArrowRight':
        // A focused slider uses the arrows itself.
        if (onRange) return;
        a.wind((key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 2 : 0.5));
        break;
      case '0':
        a.calm();
        break;
      case '1':
      case '2':
      case '3':
      case '4':
        a.preset(Number(key) - 1);
        break;
      case '[':
        a.slower();
        break;
      case ']':
        a.faster();
        break;
      case 'b':
        a.best();
        break;
      case 'w':
        a.worst();
        break;
      case 'x':
        a.box();
        break;
      case 't':
        a.theme();
        break;
      case '?':
        a.help();
        break;
      default:
        handled = false;
    }
    if (handled) e.preventDefault();
  });
}
