use crate::db::{get_settings, get_str, query_rows, settings_str};
use crate::common::xml::{cdata, escape_xml, strip_html, to_rfc822, to_w3c_date};
use crate::state::AppState;
use axum::extract::State;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;
use serde_json::Value;
use std::sync::Arc;

const MAX_FEED_ITEMS: i64 = 20;

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route("/feed.xml", get(feed_xml))
        .route("/sitemap.xml", get(sitemap_xml))
}

fn site_base_url(settings: &serde_json::Map<String, Value>, headers: &HeaderMap) -> String {
    if let Some(configured) = settings_str(settings, "siteUrl").map(|s| s.trim()) {
        if !configured.is_empty() {
            return configured.trim_end_matches('/').to_string();
        }
    }
    let host = headers.get(header::HOST).and_then(|v| v.to_str().ok()).unwrap_or("localhost:3002");
    format!("http://{}", host)
}

fn xml_response(body: String, content_type: &'static str) -> Response {
    (
        StatusCode::OK,
        [(header::CONTENT_TYPE, content_type)],
        body,
    )
        .into_response()
}

async fn feed_xml(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    // 只在短锁内完成查询；XML 转义、剥离 HTML 与字符串拼接不占用全局 DB 锁。
    let (settings, posts) = {
        let db = state.db.lock().unwrap();
        let settings = get_settings(&db);
        let posts = query_rows(
            &db,
            "SELECT id, title, excerpt, content, author, created_at
             FROM posts WHERE status = 'published'
             ORDER BY created_at DESC LIMIT ?",
            &[crate::db::SqlVal::int(MAX_FEED_ITEMS)],
        )
        .unwrap_or_default();
        (settings, posts)
    };
    let base = site_base_url(&settings, &headers);

    let mut lines = vec![
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>".to_string(),
        "<rss version=\"2.0\" xmlns:atom=\"http://www.w3.org/2005/Atom\">".to_string(),
        "  <channel>".to_string(),
        format!("    <title>{}</title>", escape_xml(settings_str(&settings, "siteName").unwrap_or("HappyHome"))),
        format!("    <link>{}</link>", escape_xml(&base)),
        format!("    <description>{}</description>", escape_xml(settings_str(&settings, "siteDescription").unwrap_or(""))),
        "    <language>zh-cn</language>".to_string(),
        format!("    <lastBuildDate>{}</lastBuildDate>", to_rfc822(&crate::db::now_iso())),
        format!("    <atom:link href=\"{}\" rel=\"self\" type=\"application/rss+xml\" />", escape_xml(&format!("{}/feed.xml", base))),
    ];
    for post in posts {
        let link = format!("{}/posts/{}", base, get_str(&post, "id").unwrap_or_default());
        let description = {
            let excerpt = get_str(&post, "excerpt").unwrap_or_default();
            if !excerpt.is_empty() {
                excerpt
            } else {
                let text = strip_html(&get_str(&post, "content").unwrap_or_default());
                text.chars().take(300).collect()
            }
        };
        lines.push("    <item>".to_string());
        lines.push(format!("      <title>{}</title>", escape_xml(&get_str(&post, "title").unwrap_or_default())));
        lines.push(format!("      <link>{}</link>", escape_xml(&link)));
        lines.push(format!("      <guid isPermaLink=\"true\">{}</guid>", escape_xml(&link)));
        lines.push(format!("      <pubDate>{}</pubDate>", to_rfc822(&get_str(&post, "created_at").unwrap_or_default())));
        lines.push(format!("      <author>{}</author>", escape_xml(&get_str(&post, "author").unwrap_or_default())));
        lines.push(format!("      <description>{}</description>", cdata(&description)));
        lines.push("    </item>".to_string());
    }
    lines.push("  </channel>".to_string());
    lines.push("</rss>".to_string());
    xml_response(lines.join("\n"), "application/rss+xml; charset=utf-8")
}

async fn sitemap_xml(State(state): State<Arc<AppState>>, headers: HeaderMap) -> Response {
    let (settings, posts, pages) = {
        let db = state.db.lock().unwrap();
        let settings = get_settings(&db);
        let posts = query_rows(&db, "SELECT id, updated_at FROM posts WHERE status = 'published' ORDER BY created_at DESC", &[])
            .unwrap_or_default();
        let pages = query_rows(&db, "SELECT slug, updated_at FROM pages WHERE status = 'published' AND slug IS NOT NULL AND slug != ''", &[])
            .unwrap_or_default();
        (settings, posts, pages)
    };
    let base = site_base_url(&settings, &headers);

    let mut entries: Vec<(String, String)> = vec![
        (format!("{}/", base), String::new()),
        (format!("{}/posts", base), String::new()),
    ];
    for p in &posts {
        entries.push((format!("{}/posts/{}", base, get_str(p, "id").unwrap_or_default()), get_str(p, "updated_at").unwrap_or_default()));
    }
    for p in &pages {
        entries.push((format!("{}/page/{}", base, get_str(p, "slug").unwrap_or_default()), get_str(p, "updated_at").unwrap_or_default()));
    }
    let mut lines = vec![
        "<?xml version=\"1.0\" encoding=\"UTF-8\"?>".to_string(),
        "<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">".to_string(),
    ];
    for (loc, lastmod) in entries {
        lines.push("  <url>".to_string());
        lines.push(format!("    <loc>{}</loc>", escape_xml(&loc)));
        let w3c = to_w3c_date(&lastmod);
        if !w3c.is_empty() {
            lines.push(format!("    <lastmod>{}</lastmod>", w3c));
        }
        lines.push("  </url>".to_string());
    }
    lines.push("</urlset>".to_string());
    xml_response(lines.join("\n"), "application/xml; charset=utf-8")
}
