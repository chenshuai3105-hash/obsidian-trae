import { PluginSettingTab, Setting } from 'obsidian';
import TraePlugin from '../../main';

export class SettingsTab extends PluginSettingTab {
  private plugin: TraePlugin;

  constructor(plugin: TraePlugin) {
    super(plugin.app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();

    containerEl.createEl('h2', { text: 'Trae 助手设置' });

    containerEl.createEl('h3', { text: 'API 配置' });

    new Setting(containerEl)
      .setName('API 地址')
      .setDesc('Trae API 接口地址')
      .addText((text) =>
        text
          .setPlaceholder('https://api.trae-copilot.bytedance.net/api/text/completion')
          .setValue(this.plugin.settings.apiUrl)
          .onChange(async (value) => {
            this.plugin.settings.apiUrl = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('API 密钥')
      .setDesc('你的 API 密钥')
      .addText((text) =>
        text
          .setPlaceholder('sk-...')
          .setValue(this.plugin.settings.apiKey)
          .onChange(async (value) => {
            this.plugin.settings.apiKey = value;
            await this.plugin.saveSettings();
          })
      );

    const testSetting = new Setting(containerEl)
      .setName('连接测试')
      .setDesc('点击下方按钮测试 API 配置是否可用')
      .addButton((btn) =>
        btn
          .setButtonText('测试连接')
          .setCta()
          .onClick(async () => {
            btn.setDisabled(true);
            btn.setButtonText('测试中...');
            testSetting.setDesc('正在连接 API，请稍候...');

            try {
              const result = await testApiConnection(
                this.plugin.settings.apiUrl,
                this.plugin.settings.apiKey,
                this.plugin.settings.model,
                this.plugin.settings.timeout
              );

              if (result.success) {
                testSetting.setDesc(`✅ 连接成功！响应时间：${result.time}ms，模型：${result.model}`);
              } else {
                testSetting.setDesc(`❌ 连接失败：${result.error}`);
              }
            } catch (err) {
              const msg = err instanceof Error ? err.message : String(err);
              testSetting.setDesc(`❌ 连接失败：${msg}`);
            } finally {
              btn.setDisabled(false);
              btn.setButtonText('测试连接');
            }
          })
      );

    new Setting(containerEl)
      .setName('模型')
      .setDesc('用于对话补全的模型')
      .addText((text) =>
        text
          .setPlaceholder('trae-llm')
          .setValue(this.plugin.settings.model)
          .onChange(async (value) => {
            this.plugin.settings.model = value;
            await this.plugin.saveSettings();
          })
      );

    containerEl.createEl('h3', { text: '模型参数' });

    new Setting(containerEl)
      .setName('最大 Token 数')
      .setDesc('生成的最大 Token 数量（1-8192）')
      .addText((text) =>
        text
          .setPlaceholder('4096')
          .setValue(String(this.plugin.settings.maxTokens))
          .onChange(async (value) => {
            this.plugin.settings.maxTokens = Math.min(8192, Math.max(1, parseInt(value) || 4096));
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('温度')
      .setDesc('控制随机性（0-2，越高越随机）')
      .addText((text) =>
        text
          .setPlaceholder('0.7')
          .setValue(String(this.plugin.settings.temperature))
          .onChange(async (value) => {
            this.plugin.settings.temperature = Math.min(2, Math.max(0, parseFloat(value) || 0.7));
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('Top P')
      .setDesc('核采样概率（0-1）')
      .addText((text) =>
        text
          .setPlaceholder('1.0')
          .setValue(String(this.plugin.settings.topP))
          .onChange(async (value) => {
            this.plugin.settings.topP = Math.min(1, Math.max(0, parseFloat(value) || 1.0));
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('频率惩罚')
      .setDesc('减少重复（-2 到 2）')
      .addText((text) =>
        text
          .setPlaceholder('0.0')
          .setValue(String(this.plugin.settings.frequencyPenalty))
          .onChange(async (value) => {
            this.plugin.settings.frequencyPenalty = Math.min(2, Math.max(-2, parseFloat(value) || 0.0));
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('存在惩罚')
      .setDesc('鼓励新话题（-2 到 2）')
      .addText((text) =>
        text
          .setPlaceholder('0.0')
          .setValue(String(this.plugin.settings.presencePenalty))
          .onChange(async (value) => {
            this.plugin.settings.presencePenalty = Math.min(2, Math.max(-2, parseFloat(value) || 0.0));
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('超时时间')
      .setDesc('请求超时时间（毫秒）')
      .addText((text) =>
        text
          .setPlaceholder('60000')
          .setValue(String(this.plugin.settings.timeout))
          .onChange(async (value) => {
            this.plugin.settings.timeout = Math.max(1000, parseInt(value) || 60000);
            await this.plugin.saveSettings();
          })
      );

    containerEl.createEl('h3', { text: '安全设置' });

    new Setting(containerEl)
      .setName('文件写入需要确认')
      .setDesc('写入文件前需要用户确认')
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.requireApprovalForWrite)
          .onChange(async (value) => {
            this.plugin.settings.requireApprovalForWrite = value;
            await this.plugin.saveSettings();
          })
      );

    new Setting(containerEl)
      .setName('命令执行需要确认')
      .setDesc('执行命令前需要用户确认')
      .addToggle((toggle) =>
        toggle
          .setValue(this.plugin.settings.requireApprovalForCommand)
          .onChange(async (value) => {
            this.plugin.settings.requireApprovalForCommand = value;
            await this.plugin.saveSettings();
          })
      );

    containerEl.createEl('h3', { text: '快捷键' });
    containerEl.createEl('p', {
      text: '打开对话：Ctrl/Cmd + Shift + T',
      cls: 'setting-item-description',
    });
    containerEl.createEl('p', {
      text: '行内编辑：Ctrl/Cmd + Shift + E',
      cls: 'setting-item-description',
    });
  }
}

async function testApiConnection(
  apiUrl: string,
  apiKey: string,
  model: string,
  timeout: number
): Promise<{ success: boolean; time?: number; model?: string; error?: string }> {
  const baseUrl = apiUrl.replace(/\/+$/, '');
  const url = `${baseUrl}/chat/completions`;
  const startTime = Date.now();

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: model || 'deepseek-chat',
      messages: [{ role: 'user', content: 'Hello' }],
      max_tokens: 1,
      temperature: 0,
    }),
    signal: AbortSignal.timeout(timeout || 30000),
  });

  const elapsed = Date.now() - startTime;

  if (!response.ok) {
    let errorMsg = `HTTP ${response.status}`;
    try {
      const errBody = await response.text();
      if (errBody) {
        try {
          const parsed = JSON.parse(errBody);
          errorMsg += `: ${parsed.error?.message || parsed.error || errBody}`;
        } catch {
          errorMsg += `: ${errBody}`;
        }
      }
    } catch {
      /* ignore */
    }
    return { success: false, error: errorMsg };
  }

  return { success: true, time: elapsed, model };
}