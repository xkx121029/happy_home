use crate::config::Config;
use regex::Regex;
use serde_json::{json, Value};
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

fn backup_pattern() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^happyhome-[\dT\-Z]+-(manual|auto)\.db$").unwrap())
}

fn suffix_pattern() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"-(manual|auto)\.db$").unwrap())
}

pub fn ensure_backup_dir(config: &Config) -> std::io::Result<()> {
    fs::create_dir_all(&config.backup_dir)
}

pub fn backup_file_name(kind: &str) -> String {
    let stamp = chrono::Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
        .replace([':', '.'], "-");
    format!("happyhome-{}-{}.db", stamp, kind)
}

pub fn describe_backup(config: &Config, file_name: &str) -> Option<Value> {
    let path = config.backup_dir.join(file_name);
    let meta = fs::metadata(&path).ok()?;
    let kind = suffix_pattern()
        .captures(file_name)
        .and_then(|c| c.get(1))
        .map(|m| m.as_str())
        .unwrap_or("unknown");
    let created_at = meta.modified().ok().map(|t| {
        let dt: chrono::DateTime<chrono::Utc> = t.into();
        dt.to_rfc3339_opts(chrono::SecondsFormat::Millis, true)
    }).unwrap_or_default();
    Some(json!({
        "id": file_name,
        "name": file_name,
        "type": kind,
        "size": meta.len(),
        "createdAt": created_at,
    }))
}

pub fn list_backups(config: &Config) -> Vec<Value> {
    let _ = ensure_backup_dir(config);
    let mut items: Vec<Value> = fs::read_dir(&config.backup_dir)
        .into_iter()
        .flatten()
        .filter_map(|entry| entry.ok())
        .map(|entry| entry.file_name().to_string_lossy().to_string())
        .filter(|name| backup_pattern().is_match(name))
        .filter_map(|name| describe_backup(config, &name))
        .collect();
    items.sort_by(|a, b| {
        let a = a["createdAt"].as_str().unwrap_or("");
        let b = b["createdAt"].as_str().unwrap_or("");
        b.cmp(a)
    });
    items
}

pub fn resolve_backup_path(config: &Config, id: &str) -> Option<PathBuf> {
    if !backup_pattern().is_match(id) || id.contains('/') || id.contains('\\') || id.contains("..") {
        return None;
    }
    let full = config.backup_dir.join(id);
    if full.parent() != Some(config.backup_dir.as_path()) {
        return None;
    }
    if full.is_file() { Some(full) } else { None }
}

pub fn create_backup(config: &Config, kind: &str) -> Result<Value, String> {
    if !config.db_path.exists() {
        return Err("数据库文件不存在，无法备份".to_string());
    }
    ensure_backup_dir(config).map_err(|e| e.to_string())?;
    let file_name = backup_file_name(kind);
    let target = config.backup_dir.join(&file_name);
    let tmp = config.backup_dir.join(format!("{}.tmp", file_name));
    fs::copy(&config.db_path, &tmp).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &target).map_err(|e| e.to_string())?;
    describe_backup(config, &file_name).ok_or_else(|| "无法读取备份信息".to_string())
}

pub fn prune_backups(config: &Config, keep: usize) -> usize {
    let limit = keep.max(1);
    let stale: Vec<String> = list_backups(config)
        .into_iter()
        .filter(|item| item["type"].as_str() == Some("auto"))
        .skip(limit)
        .filter_map(|item| item["id"].as_str().map(|s| s.to_string()))
        .collect();
    let mut removed = 0;
    for name in stale {
        let path: &Path = &config.backup_dir.join(&name);
        if fs::remove_file(path).is_ok() {
            removed += 1;
        } else {
            eprintln!("清理旧备份失败（{}）", name);
        }
    }
    removed
}
