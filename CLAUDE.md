# くろみポスト（kuromi-post）

くろみ（Claude）からの提案を記録保管するローカルアプリ。Tauri v2 + バニラJS。

## 構成

- フロント: `src/`（index.html / main.js / style.css、ビルドなし直配信）
- バックエンド: `src-tauri/src/lib.rs`（Rustコマンド5つ: list_proposals / save_proposal / set_status / delete_proposal / list_memories）
- データ: 保存ルート`kuromi-post/`直下（`proposals/*.md` はfrontmatter付きMarkdown、1提案=1ファイル）
  - **保存ルートはiCloud優先**: iCloud Driveが有効なら `~/Library/Mobile Documents/com~apple~CloudDocs/kuromi-post/`、無ければ従来の `~/.claude/kuromi-post/` にフォールバック（`kuromi_root()` in lib.rs）。iCloudに置くとiPhoneのファイルアプリからも提案を読める
  - 初回起動時に旧`~/.claude/kuromi-post/`からiCloudへ一度だけ移行（上書きせずコピー、旧データはバックアップとして残る＝`migrate_legacy_data()`、`.migrated`マーカーで再実行防止）
  - 以降このドキュメントの `~/.claude/kuromi-post/…`（profile.md / config.json / feedback_log.md 等）は「保存ルート基準」。実体はiCloud有効時はそちらに載る
- くろみのメモリ: `~/.claude/projects/-Users-dezigozigmail-com/memory/*.md` を読み取り専用で表示（iCloud対象外・ローカルのまま）

## 提案ファイルの形式

```markdown
---
title: タイトル
category: 漫画 | 映画・ドラマ | YouTube | 本 | 料理 | おでかけ | アプリ・開発 | 仕事 | その他
status: 新着 | 未着手 | やってみる | 大好き | 合わんかった
（新規投函は「新着」で保存。たかたかが目を通したら未着手以降に動かす）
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

## くろみに相談（claude CLI連携）

- 「💬 くろみに相談」: 入力（記事・質問）→ claude CLIヘッドレス呼び出し（`~/.local/bin/claude -p --output-format text`、プロンプトはstdin）
- プロンプトには `~/.claude/kuromi-post/profile.md`（たかたかプロファイル）＋全提案の選別ダイジェストを同梱
- 応答末尾の `<<<PROPOSALS [JSON] PROPOSALS>>>` ブロックをRustが抽出 → 提案ファイルとして自動投函（source: くろみポスト相談）
- ステータス変更のたびに `~/.claude/kuromi-post/feedback_log.md` へ自動追記
- 「🔄 プロファイル更新」: feedback_logをclaudeでprofile.mdに焼き込み（前版は.bak退避、ログはクリア）
- プロファイル原本: デスクトップの `takataka_profile_1.md` から2026-07-18にコピー。以後は `~/.claude/kuromi-post/profile.md` がマスター
- 設定は `~/.claude/kuromi-post/config.json`（`{"backend": "...", "model": "...", "effort": "..."}`）
  - **backend**: 空/`claude`=`claude -p`、`codex`=ChatGPT.app内蔵Codex（`/Applications/ChatGPT.app/Contents/Resources/codex exec -o <file> -`）。`call_ai()` が振り分け。Codex時はmodel/effortは無視（UIでも薄く無効化）
  - **model/effort**: Claude時のみ有効。空ならフラグ省略（CLIデフォルト）
  - 生成系（ask_kuromi / update_profile / weekly_post.py）は backend に従う。**check_billing_news だけは常にClaude+WebSearch固定**（Codexのweb検索の確実性を担保できないため）
  - UIは⚙️設定（エンジン/モデル/エフォート）と相談画面から変更可
- 「📰 課金・使用量の最新情報」（⚙️設定内）: `check_billing_news` が `call_claude_ext(prompt, ["--allowedTools", "WebSearch"])` でWeb検索付きclaudeを呼び、ヘッドレス（claude -p）の別枠課金の最新状況を調べて表示する。call_claude_ext は追加フラグを渡せる汎用版

## ビルド

```bash
npm run tauri build   # → src-tauri/target/release/bundle/macos/くろみポスト.app
```

アイコン再生成: `rsvg-convert -w 1024 -h 1024 art/icon.svg -o art/icon.png && npx tauri icon art/icon.png`

⚠️ フロント（src/）だけ変更したときは `touch src-tauri/src/lib.rs` してからビルドすること。
tauriの資産埋め込みがRust再コンパイルなしだと更新されず、古い画面のままになる。

## くろみちゃん（キャラクター）

- デザイン出典: claude.ai/design のハンドオフ（`~/Downloads/untitled/project/Kuromi.dc.html`）を `kuromiMarkup()`（main.js）にSVG移植
- ダッシュボード: 画面上部を左右にちょこちょこお散歩（`#walk-kuromi`、rAFで移動・ときどき立ち止まってふわふわ・クリックで相談が開く）
- 相談モーダル: 吹き出しでやりとり。考え中=揺れる（.thinking）、回答到着=口パク（.talking、4秒）
