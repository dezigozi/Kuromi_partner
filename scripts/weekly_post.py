#!/usr/bin/env python3
"""週刊くろみ便：claude CLIヘッドレスで提案を3件生成してポストに投函する。
launchdから毎週金曜19:00に起動される（com.takataka.kuromipost.weekly）。
"""
import json
import re
import subprocess
import sys
import unicodedata
from datetime import date
from pathlib import Path

HOME = Path.home()
DATA = HOME / ".claude/kuromi-post"
PROPOSALS = DATA / "proposals"
LOG = DATA / "weekly.log"
CLAUDE = HOME / ".local/bin/claude"
COUNT = 3

MARK_START = "<<<PROPOSALS"
MARK_END = "PROPOSALS>>>"


def log(msg: str) -> None:
    with LOG.open("a") as f:
        f.write(f"{date.today().isoformat()} {msg}\n")


def frontmatter_value(text: str, key: str) -> str:
    m = re.search(rf"^{key}:\s*(.+)$", text, re.MULTILINE)
    return m.group(1).strip() if m else ""


def digest() -> str:
    lines = []
    for p in sorted(PROPOSALS.glob("*.md")):
        text = p.read_text(encoding="utf-8", errors="ignore")
        title = frontmatter_value(text, "title")
        status = frontmatter_value(text, "status")
        cat = frontmatter_value(text, "category")
        if title:
            lines.append(f"- [{status}] {title}（{cat}）")
    return "\n".join(lines)


def slugify(title: str, idx: int) -> str:
    slug = "".join(c if c.isalnum() else "-" for c in title).strip("-")[:40]
    return f"{date.today().isoformat()}-weekly-{slug or 'proposal'}-{idx}"


def main() -> int:
    PROPOSALS.mkdir(parents=True, exist_ok=True)
    profile = (DATA / "profile.md").read_text(encoding="utf-8", errors="ignore") \
        if (DATA / "profile.md").exists() else "（プロファイル未設定）"

    prompt = f"""あなたは「くろみ」。たかたかの強力なパートナーAI。関西弁・ポジティブ100%の元気な女の子、一人称「わたし」。

これは週刊「くろみ便」や。以下のプロファイルと選別履歴を踏まえて、今週の提案をちょうど{COUNT}件つくって。

ルール:
- カテゴリはばらけさせる（漫画/映画・ドラマ/本/料理/おでかけ/アプリ・開発/仕事/その他）
- 過去の提案と重複禁止。「大好き」の傾向を学び、「合わんかった」の轍を踏まない
- たかたかが自分では選ばへんような意外性のあるものを最低1件混ぜる。ただし必ず「なぜたかたかに合うか」の橋渡しを添える
- 本を提案するなら業界との橋渡し必須。おでかけは埼玉県朝霞市発の現実的な距離感で
- JSONの文字列の中では半角二重引用符と改行を使わないこと（引用や強調は「」を使う）
- 出力は次のJSONブロックのみ。前置き・後書き禁止:
{MARK_START}
[{{"title":"提案名","category":"カテゴリ","tags":["タグ"],"body":"提案の説明（橋渡し込み、関西弁のくろみ口調で）"}}]
{MARK_END}

## たかたかプロファイル
{profile}

## これまでの提案と選別結果
{digest()}
"""

    model, effort = "", ""
    try:
        cfg = json.loads((DATA / "config.json").read_text())
        model = cfg.get("model", "")
        effort = cfg.get("effort", "")
    except (OSError, json.JSONDecodeError):
        pass
    claude_args = [str(CLAUDE), "-p", "--output-format", "text"]
    if model:
        claude_args += ["--model", model]
    if effort:
        claude_args += ["--effort", effort]

    items = None
    for attempt in range(2):
        try:
            out = subprocess.run(
                claude_args,
                input=prompt, capture_output=True, text=True, timeout=600,
            )
        except subprocess.TimeoutExpired:
            log("ERROR: claude CLI timeout")
            continue
        if out.returncode != 0:
            log(f"ERROR: claude CLI failed: {out.stderr[:200]}")
            continue

        raw = out.stdout
        s, e = raw.find(MARK_START), raw.rfind(MARK_END)
        if s < 0 or e <= s:
            log(f"ERROR: no proposal block (attempt {attempt + 1}): {raw[:150]}")
            continue
        body = raw[s + len(MARK_START):e].strip().strip("`").strip()
        if body.startswith("json"):
            body = body[4:].strip()
        try:
            items = json.loads(body, strict=False)
            break
        except json.JSONDecodeError as ex:
            log(f"ERROR: JSON parse failed (attempt {attempt + 1}): {ex}")
    if items is None:
        return 1

    saved = 0
    for i, it in enumerate(items):
        title = unicodedata.normalize("NFC", it.get("title", "")).strip()
        if not title:
            continue
        tags = ", ".join(it.get("tags", []))
        content = (
            f"---\n"
            f"title: {title}\n"
            f"category: {it.get('category', 'その他')}\n"
            f"status: 新着\n"
            f"date: {date.today().isoformat()}\n"
            f"source: 週刊くろみ便\n"
            f"tags: [{tags}]\n"
            f"---\n\n{it.get('body', '').strip()}\n"
        )
        (PROPOSALS / f"{slugify(title, i)}.md").write_text(content, encoding="utf-8")
        saved += 1

    log(f"OK: {saved}件投函")
    subprocess.run([
        "osascript", "-e",
        f'display notification "今週の提案{saved}件をポストに投函したで📮" with title "週刊くろみ便"',
    ], capture_output=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
