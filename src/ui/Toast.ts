export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  duration?: number;
  type?: ToastType;
}

const TOAST_CLASSES: Record<ToastType, string> = {
  success: 'trae-toast-success',
  error: 'trae-toast-error',
  warning: 'trae-toast-warning',
  info: 'trae-toast-info',
};

export class Toast {
  private static container: HTMLElement | null = null;

  private static ensureContainer(): HTMLElement {
    let container = document.querySelector('.trae-toast-container') as HTMLElement;
    if (!container) {
      container = document.createElement('div');
      container.addClass('trae-toast-container');
      document.body.appendChild(container);
    }
    return container;
  }

  static show(message: string, options?: ToastOptions): void {
    const { duration = 3000, type = 'info' } = options || {};
    const container = Toast.ensureContainer();

    const toast = document.createElement('div');
    toast.addClass('trae-toast');
    toast.addClass(TOAST_CLASSES[type]);

    const iconMap: Record<ToastType, string> = {
      success: '✅',
      error: '❌',
      warning: '⚠️',
      info: 'ℹ️',
    };

    const iconSpan = document.createElement('span');
    iconSpan.addClass('trae-toast-icon');
    iconSpan.textContent = iconMap[type];
    toast.appendChild(iconSpan);

    const msgSpan = document.createElement('span');
    msgSpan.addClass('trae-toast-message');
    msgSpan.textContent = message;
    toast.appendChild(msgSpan);

    container.appendChild(toast);

    requestAnimationFrame(() => {
      toast.addClass('trae-toast-visible');
    });

    setTimeout(() => {
      toast.removeClass('trae-toast-visible');
      setTimeout(() => {
        if (toast.parentNode) {
          toast.remove();
        }
        if (container.children.length === 0 && container.parentNode) {
          container.remove();
        }
      }, 300);
    }, duration);
  }

  static success(message: string, duration?: number): void {
    Toast.show(message, { type: 'success', duration });
  }

  static error(message: string, duration?: number): void {
    Toast.show(message, { type: 'error', duration: duration || 5000 });
  }

  static warning(message: string, duration?: number): void {
    Toast.show(message, { type: 'warning', duration });
  }

  static info(message: string, duration?: number): void {
    Toast.show(message, { type: 'info', duration });
  }
}
