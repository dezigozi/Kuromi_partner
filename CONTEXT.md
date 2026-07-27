# CONTEXT.md — くろみポスト 計画書

## 目的

claude.ai側でくろみからもらう提案（供給便：漫画・Netflix・料理・おでかけ・アプリ案…）を
ローカルに記録保管し、「試したかどうか・気に入ったかどうか」を追跡するアプリ。
くろみのメモリと連携し、今後はくろみがどのセッションからでも提案を直接ポストに投函できる。

## アーキテクチャ

- Tauri v2 + バニラJS（ビルドレス、でんちくん系の軽量構成）
- データは `kuromi-post/proposals/*.md`（1提案=1ファイル、frontmatter付き）
  - 保存ルートはiCloud優先：iCloud Drive有効なら `~/Library/Mobile Documents/com~apple~CloudDocs/kuromi-post/`、無ければ `~/.claude/kuromi-post/`。iCloudに置くとiPhoneのファイルアプリからも提案を読める（初回起動時に旧先から自動移行）
  - アプリとくろみ（Claude Code）の両方が同じファイルを読み書きする＝これが「連携」の実体
- くろみのメモリ `~/.claude/projects/-Users-dezigozigmail-com/memory/*.md` は読み取り専用表示
