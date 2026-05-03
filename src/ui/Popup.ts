export class Popup {
  static createAtInput(inputEl: HTMLElement, className: string): HTMLElement {
    const popup = document.createElement('div');
    popup.addClass(className);
    popup.style.position = 'absolute';

    const inputRect = inputEl.getBoundingClientRect();
    popup.style.left = `${inputRect.left}px`;
    popup.style.top = `${inputRect.top - 4}px`;
    popup.style.width = `${inputRect.width}px`;

    return popup;
  }

  static createCentered(className: string, withBackdrop = false): { popup: HTMLElement; backdrop: HTMLElement | null } {
    let backdrop: HTMLElement | null = null;

    if (withBackdrop) {
      const bd = document.createElement('div');
      backdrop = bd;
      bd.addClass(`${className}-backdrop`);
      bd.onclick = () => {
        bd.remove();
        const p = document.querySelector(`.${className}`);
        if (p) p.remove();
      };
      document.body.appendChild(bd);
    }

    const popup = document.createElement('div');
    popup.addClass(className);
    document.body.appendChild(popup);

    return { popup, backdrop };
  }

  static remove(selector: string): void {
    const el = document.querySelector(selector);
    if (el) el.remove();
  }
}
