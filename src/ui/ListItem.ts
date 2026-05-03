export interface ListItemConfig {
  icon?: string;
  title: string;
  description?: string;
  badge?: string;
  badgeClass?: string;
  onClick: () => void;
  attrs?: Record<string, string>;
}

export class ListItem {
  static create(config: ListItemConfig): HTMLElement {
    const li = document.createElement('li');
    li.addClass('trae-completion-item');

    if (config.attrs) {
      for (const [key, value] of Object.entries(config.attrs)) {
        li.setAttribute(key, value);
      }
    }

    if (config.icon) {
      const icon = document.createElement('span');
      icon.addClass('trae-completion-icon');
      icon.textContent = config.icon;
      li.appendChild(icon);
    }

    const info = document.createElement('div');
    info.addClass('trae-completion-info');

    const nameRow = document.createElement('div');
    nameRow.addClass('trae-completion-name');

    const nameSpan = document.createElement('span');
    nameSpan.textContent = config.title;
    nameRow.appendChild(nameSpan);

    if (config.badge) {
      const badge = document.createElement('span');
      badge.addClass(config.badgeClass || 'trae-skill-category');
      badge.textContent = config.badge;
      nameRow.appendChild(badge);
    }

    info.appendChild(nameRow);

    if (config.description !== undefined) {
      const desc = document.createElement('div');
      desc.addClass('trae-completion-path');
      desc.textContent = config.description;
      info.appendChild(desc);
    }

    li.appendChild(info);
    li.onclick = config.onClick;

    return li;
  }
}
