use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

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

fn proposals_dir() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or("home dir not found")?;
    let dir = home.join(".claude/kuromi-post/proposals");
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
fn set_status(id: String, status: String) -> Result<(), String> {
    let path = proposal_path(&id)?;
    let text = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let (fields, body) = split_frontmatter(&text);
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

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            list_proposals,
            save_proposal,
            set_status,
            delete_proposal,
            list_memories
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
