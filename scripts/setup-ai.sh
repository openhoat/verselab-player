#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
AI="$ROOT/.ai"

link_dir() {
  local dest="$1" src="$2"
  rm -rf "$dest"
  ln -s "$src" "$dest"
  echo "  ✓ ${dest#"$ROOT/"} → $src"
}

link_file() {
  local dest="$1" src="$2"
  rm -f "$dest"
  ln -s "$src" "$dest"
  echo "  ✓ ${dest#"$ROOT/"} → $src"
}

echo "Setting up .ai/ symlinks..."

# Claude Code
echo ""
echo ".claude/"
link_dir "$ROOT/.claude/rules"  "../.ai/rules"
link_dir "$ROOT/.claude/skills" "../.ai/skills"
link_dir "$ROOT/.claude/agents" "../.ai/agents"

# OpenCode
echo ""
echo ".opencode/"
link_dir "$ROOT/.opencode/rules"   "../.ai/rules"
link_dir "$ROOT/.opencode/skills"  "../.ai/skills"
link_dir "$ROOT/.opencode/agents"  "../.ai/agents"
mkdir -p "$ROOT/.opencode/workflows"
find "$ROOT/.opencode/workflows" -maxdepth 1 -name "*.md" -delete 2>/dev/null || true
for skill_dir in "$AI/skills"/*/; do
  name="$(basename "$skill_dir")"
  link_file "$ROOT/.opencode/workflows/$name.md" "../../.ai/skills/$name/SKILL.md"
done

# Cline
echo ""
echo ".clinerules/"
find "$ROOT/.clinerules" -maxdepth 1 -name "*.md" -delete 2>/dev/null || true
for rule in "$AI/rules"/*.md; do
  name="$(basename "$rule")"
  link_file "$ROOT/.clinerules/$name" "../.ai/rules/$name"
done
mkdir -p "$ROOT/.clinerules/workflows"
find "$ROOT/.clinerules/workflows" -maxdepth 1 -name "*.md" -delete 2>/dev/null || true
for skill_dir in "$AI/skills"/*/; do
  name="$(basename "$skill_dir")"
  link_file "$ROOT/.clinerules/workflows/$name.md" "../../.ai/skills/$name/SKILL.md"
done

echo ""
echo "Done."
