export interface ConfirmDialogOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  confirmClass?: string;
}

export class ConfirmDialog {
  static async show(options: ConfirmDialogOptions): Promise<boolean> {
    return new Promise(resolve => {
      const backdrop = document.createElement('div');
      backdrop.addClass('trae-confirm-backdrop');
      document.body.appendChild(backdrop);

      const dialog = document.createElement('div');
      dialog.addClass('trae-confirm-dialog');

      const title = document.createElement('div');
      title.addClass('trae-confirm-title');
      title.textContent = options.title;
      dialog.appendChild(title);

      const msg = document.createElement('div');
      msg.addClass('trae-confirm-message');
      msg.textContent = options.message;
      dialog.appendChild(msg);

      const buttons = document.createElement('div');
      buttons.addClass('trae-confirm-buttons');

      const cancelBtn = document.createElement('button');
      cancelBtn.addClass('trae-confirm-cancel-btn');
      cancelBtn.textContent = options.cancelText || '取消';
      cancelBtn.onclick = () => {
        cleanup();
        resolve(false);
      };

      const confirmBtn = document.createElement('button');
      confirmBtn.addClass('trae-confirm-confirm-btn');
      if (options.confirmClass) {
        confirmBtn.addClass(options.confirmClass);
      }
      confirmBtn.textContent = options.confirmText || '确认';
      confirmBtn.onclick = () => {
        cleanup();
        resolve(true);
      };

      buttons.appendChild(cancelBtn);
      buttons.appendChild(confirmBtn);
      dialog.appendChild(buttons);

      document.body.appendChild(dialog);

      const cleanup = () => {
        if (backdrop.parentNode) backdrop.remove();
        if (dialog.parentNode) dialog.remove();
      };

      dialog.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          cleanup();
          resolve(false);
        }
      });
      dialog.focus();
    });
  }
}
