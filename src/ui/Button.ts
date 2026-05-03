function addClasses(el: HTMLElement, className: string): void {
  const classes = className.split(/\s+/).filter(c => c.length > 0);
  for (const cls of classes) {
    el.addClass(cls);
  }
}

export class Button {
  static create(text: string, className: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.textContent = text;
    addClasses(btn, className);
    btn.onclick = onClick;
    return btn;
  }

  static icon(icon: string, className: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.textContent = icon;
    addClasses(btn, className);
    btn.title = title;
    btn.onclick = onClick;
    return btn;
  }

  static textButton(text: string, className: string, title: string, onClick: () => void): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.textContent = text;
    addClasses(btn, className);
    btn.title = title;
    btn.onclick = onClick;
    return btn;
  }
}
