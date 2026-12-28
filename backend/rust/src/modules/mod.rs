pub mod analytics;
pub mod api_keys;
pub mod auth;
pub mod backups;
pub mod categories;
pub mod comments;
pub mod feed;
pub mod health;
pub mod media;
pub mod menus;
pub mod notifications;
pub mod pages;
pub mod plugins;
pub mod posts;
pub mod revisions;
pub mod settings;
pub mod smtp;
pub mod tags;
pub mod users;
pub mod widgets;

use crate::db::{exec_sql, query_rows};
use crate::common::response::{fail, fail_extra};
use crate::state::AppState;
use axum::body::to_bytes;
use axum::extract::{Request, State};
use axum::http::{header, StatusCode, Uri};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use serde_json::Value;
use std::sync::Arc;

pub const P: &str = "/api/v1";
pub const MAX_BODY: usize = 50 * 1024 * 1024;

/// 宽容的 JSON body 提取器：空 body 视为 {}，与 Express bodyParser 在冒烟脚本里的用法一致。
pub struct JsonBody(pub Value);

impl<S> axum::extract::FromRequest<S> for JsonBody
where
    S: Send + Sync,
{
    type Rejection = Response;

    async fn from_request(req: Request, _state: &S) -> Result<Self, Self::Rejection> {
        let bytes = to_bytes(req.into_body(), MAX_BODY)
            .await
            .map_err(|_| fail(StatusCode::BAD_REQUEST, "请求体过大或读取失败"))?;
        if bytes.is_empty() {
            return Ok(JsonBody(Value::Object(serde_json::Map::new())));
        }
        let value = serde_json::from_slice(&bytes)
            .map_err(|_| fail(StatusCode::BAD_REQUEST, "请求体不是合法的 JSON"))?;
        Ok(JsonBody(value))
    }
}

pub async fn cors_middleware(
    State(state): State<Arc<AppState>>,
    req: Request,
    next: Next,
) -> Response {
    let origin = req.headers().get(header::ORIGIN).and_then(|v| v.to_str().ok()).map(|s| s.to_string());
    let is_preflight = req.method() == axum::http::Method::OPTIONS;
    let allowed = match &origin {
        None => Some(None),
        Some(origin) => {
            if state.config.cors_origins.is_empty() {
                Some(Some("*".to_string()))
            } else if state.config.cors_origins.contains(origin) {
                Some(Some(origin.clone()))
            } else {
                None
            }
        }
    };
    if is_preflight {
        let mut resp = StatusCode::NO_CONTENT.into_response();
        if let Some(Some(allow)) = &allowed {
            resp.headers_mut().insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, allow.parse().unwrap());
            resp.headers_mut().insert(header::ACCESS_CONTROL_ALLOW_CREDENTIALS, "true".parse().unwrap());
            resp.headers_mut().insert(header::ACCESS_CONTROL_ALLOW_METHODS, "*".parse().unwrap());
            resp.headers_mut().insert(header::ACCESS_CONTROL_ALLOW_HEADERS, "*".parse().unwrap());
        }
        return resp;
    }
    let mut resp = next.run(req).await;
    if let Some(Some(allow)) = &allowed {
        resp.headers_mut().insert(header::ACCESS_CONTROL_ALLOW_ORIGIN, allow.parse().unwrap());
        resp.headers_mut().insert(header::ACCESS_CONTROL_ALLOW_CREDENTIALS, "true".parse().unwrap());
    }
    resp
}

pub async fn not_found_handler(uri: Uri) -> Response {
    let path = uri.path().to_string();
    if path.starts_with("/api/public/") {
        return fail_extra(
            StatusCode::NOT_FOUND,
            "接口不存在",
            serde_json::json!({
                "hint": "公开端点已并入对应资源路径，请改用 /api/v1/posts、/api/v1/pages 等；匿名调用同一个端点只会读到已发布内容。"
            }),
        );
    }
    if path.starts_with("/api/") && !path.starts_with("/api/v1/") && path != "/api/health" {
        let hint = format!("所有业务端点已迁移到 /api/v1 下，请把 {} 改为 /api/v1{}。", path, &path["/api".len()..]);
        return fail_extra(StatusCode::NOT_FOUND, "接口不存在", serde_json::json!({ "hint": hint }));
    }
    fail(StatusCode::NOT_FOUND, "接口不存在")
}

pub fn publish_due_posts(state: &AppState) -> usize {
    let db = state.db.lock().unwrap();
    let due = query_rows(
        &db,
        "SELECT id, title FROM posts WHERE status = 'future' AND publish_date IS NOT NULL AND datetime(publish_date) <= datetime('now')",
        &[],
    )
    .unwrap_or_default();
    if due.is_empty() {
        return 0;
    }
    let _ = exec_sql(
        &db,
        "UPDATE posts SET status = 'published', publish_date = NULL, updated_at = datetime('now') WHERE status = 'future' AND publish_date IS NOT NULL AND datetime(publish_date) <= datetime('now')",
        &[],
    );
    let titles: Vec<String> = due.iter().filter_map(|r| crate::db::get_str(r, "title")).collect();
    println!("定时发布：{} 篇文章已转为已发布（{}）", due.len(), titles.join("、"));
    due.len()
}

pub fn start_scheduler(state: Arc<AppState>) {
    publish_due_posts(&state);
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(60));
        loop {
            interval.tick().await;
            publish_due_posts(&state);
        }
    });
}

pub fn start_plugin_timers(state: Arc<AppState>) {
    tokio::spawn(async move {
        let mut interval = tokio::time::interval(std::time::Duration::from_secs(5 * 60));
        loop {
            interval.tick().await;
            let _ = crate::plugins::run_scheduled_backup(&state);
        }
    });
}

/// 统一的插件钩子错误转响应。
pub fn plugin_error_response(err: crate::plugins::PluginError) -> Response {
    fail(
        StatusCode::from_u16(err.status).unwrap_or(StatusCode::BAD_REQUEST),
        err.message,
    )
}

/// 从请求里取客户端 IP（与 Node 的 req.ip 语义近似）。
pub fn client_ip(headers: &axum::http::HeaderMap, addr: Option<std::net::SocketAddr>) -> String {
    crate::plugins::client_ip(headers, addr)
}

/// 构造 COUNT 查询的数字结果。
pub fn count_of(row: &serde_json::Map<String, Value>, key: &str) -> i64 {
    row.get(key).and_then(crate::db::as_i64).unwrap_or(0)
}
