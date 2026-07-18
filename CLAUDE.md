# くろみポスト（kuromi-post）

くろみ（Claude）からの提案を記録保管するローカルアプリ。Tauri v2 + バニラJS。

## 構成

- フロント: `src/`（index.html / main.js / style.css、ビルドなし直配信）
- バックエンド: `src-tauri/src/lib.rs`（Rustコマンド5つ: list_proposals / save_proposal / set_status / delete_proposal / list_memories）
- データ: `~/.claude/kuromi-post/proposals/*.md`（frontmatter付きMarkdown、1提案=1ファイル）
- くろみのメモリ: `~/.claude/projects/-Users-dezigozigmail-com/memory/*.md` を読み取り専用で表示

## 提案ファイルの形式

```markdown
---
title: タイトル
category: 漫画 | 映画・ドラマ | 本 | 料理 | おでかけ | アプリ・開発 | 仕事 | その他
status: 未着手 | やってみる | 大好き | 合わんかった
date: YYYY-MM-DD
source: 出どころ（例: claude.ai 供給便）
tags: [tag1, tag2]
---

本文（**太字**のみ装飾対応）
```

- frontmatterは「key: value」の1行形式のみ（ネスト・複数行は非対応）
- ファイル名がIDになる（例: `2026-07-18-undead-unluck.md`）

## Claudeへ：提案したら必ずポストに入れる

たかたかに何か提案（漫画・映画・料理・おでかけ・アプリ案など）をしたら、
上記形式で `~/.claude/kuromi-post/proposals/` にファイルを保存すること。
たかたかが試した結果を聞いたら status を更新すること。

## ビルド

```bash
npm run tauri build   # → src-tauri/target/release/bundle/macos/くろみポスト.app
```

アイコン再生成: `rsvg-convert -w 1024 -h 1024 art/icon.svg -o art/icon.png && npx tauri icon art/icon.png`
