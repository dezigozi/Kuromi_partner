use serde::{Deserialize, Serialize};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

#[derive(Serialize, Deserialize, Clone, Default)]
pub struct Proposal {
    pub id: String,
    pub title: String,
    pub category: String,
    pub status: String,
    pub date: String,
    pub source: String,
    pub tags: Vec<String>,
    pub body: String,
}

#[derive(Serialize, Clone, Default)]
pub struct MemoryNote {
    pub name: String,
    pub description: String,
    pub mtype: String,
    pub body: String,
}

// 従来の保存先（フォールバック兼バックアップ）
fn legacy_root() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or("home dir not found")?;
    Ok(home.join(".claude/kuromi-post"))
}

// データ保存のルート。iCloud Drive が有効ならそこを使い（iPhoneのファイルアプリからも見える）、
// 無ければ従来の ~/.claude/kuromi-post にフォールバックする。
fn kuromi_root() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or("home dir not found")?;
    let icloud_base = home.join("Library/Mobile Documents/com~apple~CloudDocs");
    let dir = if icloud_base.is_dir() {
        icloud_base.join("kuromi-post")
    } else {
        home.join(".claude/kuromi-post")
    };
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

// 既存ファイルは上書きせず、再帰的にコピーする
fn copy_dir_if_absent(from: &Path, to: &Path) {
    let entries = match fs::read_dir(from) {
        Ok(e) => e,
        Err(_) => return,
    };
    let _ = fs::create_dir_all(to);
    for entry in entries.flatten() {
        let src = entry.path();
        let dst = to.join(entry.file_name());
        if src.is_dir() {
            copy_dir_if_absent(&src, &dst);
        } else if !dst.exists() {
            let _ = fs::copy(&src, &dst);
        }
    }
}

// 旧保存先（~/.claude/kuromi-post）から現保存先（iCloud）へ一度だけコピーする。
// 既存ファイルは上書きしない。移行後もオリジナルはバックアップとして残す。
fn migrate_legacy_data() {
    let (root, legacy) = match (kuromi_root(), legacy_root()) {
        (Ok(r), Ok(l)) => (r, l),
        _ => return,
    };
    if root == legacy {
        return; // iCloud未使用（フォールバック中）なら移行不要
    }
    let marker = root.join(".migrated");
    if marker.exists() {
        return;
    }
    if legacy.is_dir() {
        copy_dir_if_absent(&legacy, &root);
    }
    let _ = fs::write(&marker, "");
}

fn proposals_dir() -> Result<PathBuf, String> {
    let dir = kuromi_root()?.join("proposals");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

fn memory_dir() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or("home dir not found")?;
    Ok(home.join(".claude/projects/-Users-dezigozigmail-com/memory"))
}

// "---" で囲まれた frontmatter と本文に分ける。値は "key: value" の1行形式のみ対応
fn split_frontmatter(text: &str) -> (Vec<(String, String)>, String) {
    let text = text.trim_start_matches('\u{feff}');
    let mut fields = Vec::new();
    if let Some(rest) = text.strip_prefix("---") {
        if let Some(end) = rest.find("\n---") {
            let fm = &rest[..end];
            let body = rest[end + 4..].trim_start_matches('\n').to_string();
            for line in fm.lines() {
                if let Some(colon) = line.find(':') {
                    let key = line[..colon].trim().to_string();
                    let val = line[colon + 1..].trim().to_string();
                    if !key.is_empty() {
                        fields.push((key, val));
                    }
                }
            }
            return (fields, body);
        }
    }
    (fields, text.to_string())
}

fn get<'a>(fields: &'a [(String, String)], key: &str) -> &'a str {
    fields
        .iter()
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.as_str())
        .unwrap_or("")
}

fn parse_tags(raw: &str) -> Vec<String> {
    raw.trim_matches(|c| c == '[' || c == ']')
        .split(',')
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

fn sanitize_id(id: &str) -> Result<String, String> {
    if id.is_empty() || id.contains('/') || id.contains("..") {
        return Err("invalid id".into());
    }
    Ok(id.to_string())
}

fn proposal_path(id: &str) -> Result<PathBuf, String> {
    Ok(proposals_dir()?.join(format!("{}.md", sanitize_id(id)?)))
}

#[tauri::command]
fn list_proposals() -> Result<Vec<Proposal>, String> {
    let dir = proposals_dir()?;
    let mut out = Vec::new();
    for entry in fs::read_dir(&dir).map_err(|e| e.to_string())? {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.extension().and_then(|e| e.to_str()) != Some("md") {
            continue;
        }
        let text = match fs::read_to_string(&path) {
            Ok(t) => t,
            Err(_) => continue,
        };
        let (fields, body) = split_frontmatter(&text);
        let id = path
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("")
            .to_string();
        out.push(Proposal {
            id,
            title: get(&fields, "title").to_string(),
            category: get(&fields, "category").to_string(),
            status: get(&fields, "status").to_string(),
            date: get(&fields, "date").to_string(),
            source: get(&fields, "source").to_string(),
            tags: parse_tags(get(&fields, "tags")),
            body,
        });
    }
    out.sort_by(|a, b| b.date.cmp(&a.date).then(a.title.cmp(&b.title)));
    Ok(out)
}

fn write_proposal_file(p: &Proposal) -> Result<(), String> {
    let path = proposal_path(&p.id)?;
    let tags = p.tags.join(", ");
    let content = format!(
        "---\ntitle: {}\ncategory: {}\nstatus: {}\ndate: {}\nsource: {}\ntags: [{}]\n---\n\n{}\n",
        p.title, p.category, p.status, p.date, p.source, tags, p.body.trim()
    );
    fs::write(&path, content).map_err(|e| e.to_string())
}

#[tauri::command]
fn save_proposal(proposal: Proposal) -> Result<(), String> {
    write_proposal_file(&proposal)
}

#[tauri::command]
fn set_status(id: String, status: String, today: String) -> Result<(), String> {
    let path = proposal_path(&id)?;
    let text = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let (fields, body) = split_frontmatter(&text);
    append_feedback_log(&format!(
        "- {} 「{}」({}) → {}",
        today,
        get(&fields, "title"),
        get(&fields, "category"),
        status
    ));
    let p = Proposal {
        id,
        title: get(&fields, "title").to_string(),
        category: get(&fields, "category").to_string(),
        status,
        date: get(&fields, "date").to_string(),
        source: get(&fields, "source").to_string(),
        tags: parse_tags(get(&fields, "tags")),
        body,
    };
    write_proposal_file(&p)
}

#[tauri::command]
fn delete_proposal(id: String) -> Result<(), String> {
    let path = proposal_path(&id)?;
    fs::remove_file(&path).map_err(|e| e.to_string())
}

fn data_root() -> Result<PathBuf, String> {
    kuromi_root()
}

fn claude_bin() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or("home dir not found")?;
    for cand in [
        home.join(".local/bin/claude"),
        home.join(".claude/local/claude"),
        PathBuf::from("/opt/homebrew/bin/claude"),
        PathBuf::from("/usr/local/bin/claude"),
    ] {
        if cand.exists() {
            return Ok(cand);
        }
    }
    Err("claude CLIが見つかりませんでした".into())
}

fn config_path() -> Result<PathBuf, String> {
    Ok(data_root()?.join("config.json"))
}

fn read_config_str(key: &str) -> String {
    config_path()
        .ok()
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v.get(key).and_then(|m| m.as_str()).map(String::from))
        .unwrap_or_default()
}

fn write_config_str(key: &str, value: &str) -> Result<(), String> {
    let path = config_path()?;
    let mut v: serde_json::Value = fs::read_to_string(&path)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_else(|| serde_json::json!({}));
    v[key] = serde_json::Value::String(value.to_string());
    fs::write(&path, serde_json::to_string_pretty(&v).unwrap()).map_err(|e| e.to_string())
}

fn read_model() -> String {
    read_config_str("model")
}

fn read_effort() -> String {
    read_config_str("effort")
}

#[tauri::command]
fn get_model() -> Result<String, String> {
    Ok(read_model())
}

#[tauri::command]
fn set_model(model: String) -> Result<(), String> {
    write_config_str("model", &model)
}

#[tauri::command]
fn get_effort() -> Result<String, String> {
    Ok(read_effort())
}

#[tauri::command]
async fn check_billing_news(today: String) -> Result<String, String> {
    let prompt = format!(
        r#"あなたは「くろみ」。たかたかの相棒AI。関西弁・ポジティブで元気に、一人称「わたし」。

今日は{today}や。WebSearchで最新情報を調べて、次のことを教えて：

1. Claude Code のヘッドレス利用（`claude -p` / Agent SDK）の課金や利用枠に関する最新の状況。
   特に「サブスク枠と共通か／別枠課金に分かれたか」の最新ステータス。
   （2026年5月に『6月15日からヘッドレスを別枠課金にする』という発表があり、その後保留されていた経緯がある。その後どうなったかを最優先で確認して）
2. Claude のサブスクプラン（Pro/Max）の利用上限まわりで、直近の変更があれば。

ルール:
- 必ずWebSearchで裏を取ってから答える。憶測で断定しない
- 日付や「いつ時点の情報か」を明記する
- 最後に「たかたかへの一言アドバイス」を添える（くろみポストはヘッドレス利用やから、枠の使い方の注意など）
- Markdownで、**太字**を使ってよい
- 参照した情報源のURLを箇条書きで最後に載せる"#,
        today = today
    );
    tauri::async_runtime::spawn_blocking(move || {
        call_claude_ext(&prompt, &["--allowedTools", "WebSearch"])
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn set_effort(effort: String) -> Result<(), String> {
    write_config_str("effort", &effort)
}

/// claude CLI をヘッドレスで1回呼ぶ（プロンプトはstdin、応答はstdout）
fn call_claude(prompt: &str) -> Result<String, String> {
    call_claude_ext(prompt, &[])
}

/// call_claude に追加フラグ（例: WebSearch許可）を渡せる版
fn call_claude_ext(prompt: &str, extra_args: &[&str]) -> Result<String, String> {
    let bin = claude_bin()?;
    let mut args = vec!["-p".to_string(), "--output-format".into(), "text".into()];
    let model = read_model();
    if !model.is_empty() {
        args.push("--model".into());
        args.push(model);
    }
    let effort = read_effort();
    if !effort.is_empty() {
        args.push("--effort".into());
        args.push(effort);
    }
    for a in extra_args {
        args.push(a.to_string());
    }
    let mut child = Command::new(&bin)
        .args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("claude CLIの起動に失敗: {e}"))?;
    child
        .stdin
        .take()
        .unwrap()
        .write_all(prompt.as_bytes())
        .map_err(|e| format!("claude CLIへの入力に失敗: {e}"))?;
    let out = child
        .wait_with_output()
        .map_err(|e| format!("claude CLIの実行に失敗: {e}"))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(format!(
            "claude CLIが失敗しました: {}",
            err.chars().take(300).collect::<String>()
        ));
    }
    let text = String::from_utf8_lossy(&out.stdout).trim().to_string();
    if text.is_empty() {
        return Err("claudeの応答が空でした".into());
    }
    Ok(text)
}

fn read_backend() -> String {
    read_config_str("backend")
}

fn codex_bin() -> Result<PathBuf, String> {
    for cand in [
        PathBuf::from("/Applications/ChatGPT.app/Contents/Resources/codex"),
        dirs::home_dir().unwrap_or_default().join(".local/bin/codex"),
        PathBuf::from("/opt/homebrew/bin/codex"),
        PathBuf::from("/usr/local/bin/codex"),
    ] {
        if cand.exists() {
            return Ok(cand);
        }
    }
    Err("Codex CLI（ChatGPT.app）が見つかりませんでした".into())
}

/// Codex CLI（ChatGPT.app内蔵）をヘッドレスで1回呼ぶ。
/// stdoutは思考ログ混じりなので、最終応答は -o でファイルに書かせて読む。
fn call_codex(prompt: &str) -> Result<String, String> {
    let bin = codex_bin()?;
    let out_path =
        std::env::temp_dir().join(format!("kuromi_codex_{}.txt", std::process::id()));
    let mut child = Command::new(&bin)
        .args([
            "exec",
            "--skip-git-repo-check",
            "-o",
            out_path.to_str().unwrap(),
            "-",
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Codex CLIの起動に失敗: {e}"))?;
    child
        .stdin
        .take()
        .unwrap()
        .write_all(prompt.as_bytes())
        .map_err(|e| format!("Codex CLIへの入力に失敗: {e}"))?;
    let out = child
        .wait_with_output()
        .map_err(|e| format!("Codex CLIの実行に失敗: {e}"))?;
    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr);
        return Err(format!(
            "Codex CLIが失敗しました: {}",
            err.chars().take(300).collect::<String>()
        ));
    }
    let text = std::fs::read_to_string(&out_path)
        .map_err(|e| format!("Codexの応答読み取りに失敗: {e}"))?
        .trim()
        .to_string();
    let _ = std::fs::remove_file(&out_path);
    if text.is_empty() {
        return Err("Codexの応答が空でした".into());
    }
    Ok(text)
}

/// バックエンド設定に応じて claude か codex に振り分ける（通常の生成用）
fn call_ai(prompt: &str) -> Result<String, String> {
    if read_backend() == "codex" {
        call_codex(prompt)
    } else {
        call_claude(prompt)
    }
}

#[tauri::command]
fn get_backend() -> Result<String, String> {
    Ok(read_backend())
}

#[tauri::command]
fn set_backend(backend: String) -> Result<(), String> {
    write_config_str("backend", &backend)
}

fn read_profile() -> String {
    data_root()
        .ok()
        .and_then(|d| fs::read_to_string(d.join("profile.md")).ok())
        .unwrap_or_else(|| "（プロファイル未設定）".into())
}

fn proposals_digest() -> String {
    let mut lines = Vec::new();
    if let Ok(list) = list_proposals() {
        for p in list {
            lines.push(format!("- [{}] {}（{}）", p.status, p.title, p.category));
        }
    }
    lines.join("\n")
}

fn append_feedback_log(line: &str) {
    if let Ok(root) = data_root() {
        if let Ok(mut f) = fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(root.join("feedback_log.md"))
        {
            let _ = writeln!(f, "{line}");
        }
    }
}

#[derive(Deserialize)]
struct NewProposal {
    title: String,
    category: String,
    #[serde(default)]
    tags: Vec<String>,
    body: String,
}

#[derive(Serialize)]
pub struct AskResult {
    pub answer: String,
    pub saved: usize,
}

const PROPOSAL_MARK_START: &str = "<<<PROPOSALS";
const PROPOSAL_MARK_END: &str = "PROPOSALS>>>";

fn slugify(title: &str, today: &str, idx: usize) -> String {
    let slug: String = title
        .chars()
        .map(|c| if c.is_alphanumeric() { c } else { '-' })
        .collect::<String>()
        .trim_matches('-')
        .chars()
        .take(40)
        .collect();
    format!("{}-{}-{}", today, if slug.is_empty() { "proposal".into() } else { slug }, idx)
}

#[tauri::command]
async fn ask_kuromi(input: String, today: String) -> Result<AskResult, String> {
    let profile = read_profile();
    let digest = proposals_digest();
    let prompt = format!(
        r#"あなたは「くろみ」。たかたかの強力なパートナーAI。関西弁・ポジティブ100%の元気な女の子のトーン、一人称は「わたし」。

以下はたかたかの詳細プロファイルや。これを踏まえて、たかたかからの入力（記事・質問・相談なんでも）に答えて。
記事が貼られたら「たかたかは次こうしたらええで」という視点で読み解く。提案できるものがあれば具体的に提案する。
たかたかが思いつかへんような意外性のある提案も歓迎。ただし提案には必ず「なぜたかたかに合うか」の橋渡しを添えること。

## たかたかプロファイル
{profile}

## これまでの提案と選別結果（重複提案を避けること。「大好き」の傾向を学び「合わんかった」の轍を踏まない）
{digest}

## 出力ルール
1. まず普通に回答する（Markdown可、太字は**で）
2. 具体的な提案（漫画・映画・本・料理・おでかけ・アプリ案・仕事ネタ等）が回答に含まれる場合、回答の最後に次の形式のJSONブロックを付ける。提案がなければ付けない:
{start}
[{{"title":"提案名","category":"漫画|映画・ドラマ|本|料理|おでかけ|アプリ・開発|仕事|その他","tags":["タグ"],"body":"提案の説明（なぜたかたかに合うかの橋渡し込み）"}}]
{end}

## たかたかからの入力
{input}"#,
        profile = profile,
        digest = digest,
        start = PROPOSAL_MARK_START,
        end = PROPOSAL_MARK_END,
        input = input
    );

    let raw = tauri::async_runtime::spawn_blocking(move || call_ai(&prompt))
        .await
        .map_err(|e| e.to_string())??;

    // 提案JSONブロックを抽出して保存し、表示用テキストからは除去する
    let mut answer = raw.clone();
    let mut saved = 0usize;
    if let (Some(s), Some(e)) = (raw.find(PROPOSAL_MARK_START), raw.rfind(PROPOSAL_MARK_END)) {
        if e > s {
            let json_str = raw[s + PROPOSAL_MARK_START.len()..e].trim();
            let json_str = json_str
                .trim_matches('`')
                .trim()
                .strip_prefix("json")
                .unwrap_or(json_str.trim_matches('`').trim())
                .trim();
            if let Ok(items) = serde_json::from_str::<Vec<NewProposal>>(json_str) {
                for (i, np) in items.iter().enumerate() {
                    let p = Proposal {
                        id: slugify(&np.title, &today, i),
                        title: np.title.clone(),
                        category: np.category.clone(),
                        status: "新着".into(),
                        date: today.clone(),
                        source: "くろみポスト相談".into(),
                        tags: np.tags.clone(),
                        body: np.body.clone(),
                    };
                    if write_proposal_file(&p).is_ok() {
                        saved += 1;
                    }
                }
            }
            answer = format!("{}{}", &raw[..s], &raw[e + PROPOSAL_MARK_END.len()..])
                .trim()
                .to_string();
        }
    }
    Ok(AskResult { answer, saved })
}

#[tauri::command]
fn get_profile() -> Result<String, String> {
    Ok(read_profile())
}

#[tauri::command]
async fn update_profile(today: String) -> Result<String, String> {
    let root = data_root()?;
    let log_path = root.join("feedback_log.md");
    let log = fs::read_to_string(&log_path).unwrap_or_default();
    if log.trim().is_empty() {
        return Err("フィードバックログが空やで。選別（ステータス変更）が溜まってから更新してな".into());
    }
    let profile = read_profile();
    let prompt = format!(
        r#"以下は「たかたかプロファイル」と、その後に溜まった選別フィードバックログや。
ログの内容をプロファイルの適切なセクション（好み・傾向・選別履歴）に反映して、プロファイル全文を更新して出力して。

ルール:
- 出力は更新後のプロファイルMarkdown全文のみ。前置き・後書き・コードフェンス禁止
- 既存の情報は消さず、矛盾が出たら新しい情報を優先して古い記述を修正
- 冒頭メタ情報の更新日を {today} にする
- 「選別履歴からわかった傾向」のような分析も適宜追記してよい

## 現在のプロファイル
{profile}

## 選別フィードバックログ
{log}"#
    );
    let updated = tauri::async_runtime::spawn_blocking(move || call_ai(&prompt))
        .await
        .map_err(|e| e.to_string())??;
    if updated.len() < profile.len() / 2 {
        return Err("更新結果が短すぎるため反映を中止したで（元プロファイルは無事）".into());
    }
    let profile_path = root.join("profile.md");
    let _ = fs::copy(&profile_path, root.join("profile.md.bak"));
    fs::write(&profile_path, format!("{}\n", updated.trim())).map_err(|e| e.to_string())?;
    fs::write(&log_path, "").map_err(|e| e.to_string())?;
    Ok("プロファイルを更新したで！（前版はprofile.md.bakに退避）".into())
}

#[tauri::command]
fn list_memories() -> Result<Vec<MemoryNote>, String> {
    let dir = memory_dir()?;
    let mut out = Vec::new();
    let entries = match fs::read_dir(&dir) {
        Ok(e) => e,
        Err(_) => return Ok(out),
    };
    for entry in entries {
        let path = entry.map_err(|e| e.to_string())?.path();
        if path.extension().and_then(|e| e.to_str()) != Some("md") {
            continue;
        }
        if path.file_name().and_then(|n| n.to_str()) == Some("MEMORY.md") {
            continue;
        }
        let text = match fs::read_to_string(&path) {
            Ok(t) => t,
            Err(_) => continue,
        };
        let (fields, body) = split_frontmatter(&text);
        out.push(MemoryNote {
            name: if get(&fields, "name").is_empty() {
                path.file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("")
                    .to_string()
            } else {
                get(&fields, "name").to_string()
            },
            description: get(&fields, "description").to_string(),
            mtype: get(&fields, "type").to_string(),
            body,
        });
    }
    out.sort_by(|a, b| a.mtype.cmp(&b.mtype).then(a.name.cmp(&b.name)));
    Ok(out)
}

#[tauri::command]
fn restart_app(app: tauri::AppHandle) {
    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    migrate_legacy_data();
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            list_proposals,
            save_proposal,
            set_status,
            delete_proposal,
            list_memories,
            ask_kuromi,
            get_profile,
            update_profile,
            get_model,
            set_model,
            get_effort,
            set_effort,
            check_billing_news,
            get_backend,
            set_backend,
            restart_app
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
