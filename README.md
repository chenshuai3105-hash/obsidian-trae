# Trae Assistant - Obsidian Plugin

An Obsidian plugin that embeds Trae AI coding agent in your vault. Your vault becomes the agent's working directory — file read/write, search, bash, and multi-step workflows all work out of the box.

## Features & Usage

### Chat Interface
- Open the chat sidebar from the ribbon icon or command palette (`Ctrl/Cmd + Shift + T`)
- Multiple chat tabs, conversation history
- Markdown rendering support

### Inline Edit
- Select text or start at cursor position + hotkey (`Ctrl/Cmd + Shift + E`)
- Edit directly in notes with AI assistance

### File Operations
- Read files in your vault
- Write and append to files
- List files in directories
- Search text across files

### Command Execution
- Run shell commands from within Obsidian
- Execute scripts and see results

## Requirements

- Obsidian v1.4.5+
- Desktop only (macOS, Linux, Windows)
- Trae API access

## Installation

### From GitHub Release

1. Download `main.js`, `manifest.json`, and `styles.css` from the latest release
2. Create a folder called `obsidian-trae` in your vault's plugins folder:
   `/path/to/vault/.obsidian/plugins/obsidian-trae/`
3. Copy the downloaded files into the folder
4. Enable the plugin in Obsidian: Settings → Community plugins → Enable "Trae Assistant"

### From Source

```bash
cd /path/to/vault/.obsidian/plugins
git clone https://github.com/your-repo/obsidian-trae.git
cd obsidian-trae
npm install
npm run build
```

## Configuration

1. Go to Settings → Trae Assistant
2. Enter your Trae API URL and API key
3. Adjust model settings (max tokens, temperature)
4. Configure security settings (approval requirements)

## Security

- File write operations require approval by default
- Command execution requires approval by default
- No telemetry or tracking

## Development

```bash
# Watch mode
npm run dev

# Production build
npm run build

# Lint
npm run lint
```

## License

MIT License

## Acknowledgments

- Obsidian for the plugin API
- Trae for AI capabilities