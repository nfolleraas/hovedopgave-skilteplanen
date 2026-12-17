#!/usr/bin/env bash
# Configures Oh My Zsh. Safe to rerun on every container creation.
set -euo pipefail

THEME="jnrowe"
PLUGINS="git zsh-autosuggestions zsh-syntax-highlighting"

ZSH_CUSTOM="${ZSH_CUSTOM:-$HOME/.oh-my-zsh/custom}"

clone() {
  [ -d "$2" ] || git clone --depth=1 "$1" "$2"
}

clone https://github.com/zsh-users/zsh-autosuggestions "$ZSH_CUSTOM/plugins/zsh-autosuggestions"
clone https://github.com/zsh-users/zsh-syntax-highlighting "$ZSH_CUSTOM/plugins/zsh-syntax-highlighting"

sed -i "s/^ZSH_THEME=.*/ZSH_THEME=\"$THEME\"/" "$HOME/.zshrc"
sed -i "s/^plugins=.*/plugins=($PLUGINS)/" "$HOME/.zshrc"

CODEX_BIN_PATH="$(find "$HOME/.vscode-server/data/agent-host/sdk-cache/codex" \
  -type f -name codex -print -quit 2>/dev/null || true)"
if [ -n "$CODEX_BIN_PATH" ]; then
  CODEX_BIN_DIR="$(dirname "$CODEX_BIN_PATH")"
  CODEX_PATH_LINE="export PATH=\"$CODEX_BIN_DIR:\$PATH\""

  if ! grep -Fqx "$CODEX_PATH_LINE" "$HOME/.zshrc"; then
    printf '\n# Add the Codex CLI to PATH.\n%s\n' "$CODEX_PATH_LINE" >> "$HOME/.zshrc"
  fi
fi
