use crate::db::{exec_sql, get_str, settings_bool, settings_i64, SqlVal};
use crate::db::now_iso;
use rusqlite::Connection;
use serde_json::{Map, Value};

/// 留一份快照，并把该文章的旧快照裁到 revisionLimit 条以内。
pub fn snapshot_revision(
    db: &Connection,
    post: &Map<String, Value>,
    settings: &Map<String, Value>,
    id: &str,
) -> bool {
    if settings_bool(settings, "enableRevisions") == Some(false) {
        return false;
    }
    let post_id = get_str(post, "id").unwrap_or_default();
    if post_id.is_empty() {
        return false;
    }
    let _ = exec_sql(
        db,
        "INSERT INTO revisions (id, post_id, title, content, excerpt, author, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        &[
            SqlVal::text(id),
            SqlVal::text(&post_id),
            SqlVal::text(get_str(post, "title").unwrap_or_default()),
            SqlVal::text(get_str(post, "content").unwrap_or_default()),
            SqlVal::text(get_str(post, "excerpt").unwrap_or_default()),
            SqlVal::text(get_str(post, "author").unwrap_or_default()),
            SqlVal::text(now_iso()),
        ],
    );
    let limit = settings_i64(settings, "revisionLimit").unwrap_or(25).max(1);
    let _ = exec_sql(
        db,
        "DELETE FROM revisions
         WHERE post_id = ?
           AND id NOT IN (
             SELECT id FROM revisions WHERE post_id = ? ORDER BY created_at DESC LIMIT ?
           )",
        &[
            SqlVal::text(&post_id),
            SqlVal::text(&post_id),
            SqlVal::int(limit),
        ],
    );
    true
}

pub fn has_content_change(before: &Map<String, Value>, incoming: &Map<String, Value>) -> bool {
    for field in ["title", "content", "excerpt"] {
        if let Some(next) = incoming.get(field) {
            if !next.is_null() {
                let prev = before.get(field).and_then(|v| v.as_str()).unwrap_or("");
                let next_str = next.as_str().map(|s| s.to_string()).unwrap_or_else(|| next.to_string());
                if next_str != prev {
                    return true;
                }
            }
        }
    }
    false
}
