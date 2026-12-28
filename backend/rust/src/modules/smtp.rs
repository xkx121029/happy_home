use crate::db::{get_settings, query_one, SqlVal};
use crate::common::auth::{check_access, hash_password_async, is_too_short, AccessOptions, Identity};
use crate::common::mailer::SmtpConfig;
use crate::common::permissions::ROLE_ADMIN_ONLY;
use crate::common::response::{fail, ok};
use crate::modules::{JsonBody, P};
use crate::state::{AppState, VerificationCode};
use axum::extract::{Extension, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::Router;
use regex::Regex;
use serde_json::{json, Value};
use std::sync::{Arc, OnceLock};

pub fn router() -> Router<Arc<AppState>> {
    Router::new()
        .route(&format!("{}/auth/send-verification-code", P), post(send_code))
        .route(&format!("{}/auth/verify-code", P), post(verify_code))
        .route(&format!("{}/auth/reset-password", P), post(reset_password))
        .route(&format!("{}/smtp/test", P), post(smtp_test))
        .route(&format!("{}/smtp/refresh", P), post(smtp_refresh))
}

fn email_valid(email: &str) -> bool {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^[^\s@]+@[^\s@]+\.[^\s@]+$").unwrap())
        .is_match(email)
}

async fn send_code(State(state): State<Arc<AppState>>, JsonBody(body): JsonBody) -> Response {
    let email = body.get("email").and_then(|v| v.as_str()).unwrap_or("").to_string();
    if email.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请输入邮箱地址");
    }
    if !email_valid(&email) {
        return fail(StatusCode::BAD_REQUEST, "请输入有效的邮箱地址");
    }
    let exists = {
        let db = state.db.lock().unwrap();
        query_one(&db, "SELECT * FROM users WHERE email = ?", &[SqlVal::text(&email)])
            .ok()
            .flatten()
            .is_some()
    };
    if !exists {
        return fail(StatusCode::NOT_FOUND, "该邮箱未注册");
    }
    let code = format!("{:06}", rand::Rng::gen_range(&mut rand::thread_rng(), 100000..1000000));
    state.verification_codes.lock().unwrap().insert(email.clone(), VerificationCode {
        code: code.clone(),
        expires_at_ms: chrono::Utc::now().timestamp_millis() + 10 * 60 * 1000,
    });
    // 邮件网络 I/O 不持有全局 DB 锁，且运行在阻塞线程池中。
    let result = state.mailer.send_verification_code_async(&state.db, email, code).await;
    if result.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
        ok(json!({ "message": "验证码已发送" }))
    } else {
        fail(
            StatusCode::INTERNAL_SERVER_ERROR,
            result.get("message").and_then(|v| v.as_str()).unwrap_or("邮件发送失败"),
        )
    }
}

/// 只校验验证码，不消费；仅 reset-password 成功后一次性删除，避免前端
/// verify-code → reset-password 流程因验证码被提前删除而断路。
fn check_code(state: &AppState, email: &str, code: &str) -> Result<(), Response> {
    let mut map = state.verification_codes.lock().unwrap();
    let Some(item) = map.get(email).cloned() else {
        return Err(fail(StatusCode::BAD_REQUEST, "请先获取验证码"));
    };
    if chrono::Utc::now().timestamp_millis() > item.expires_at_ms {
        map.remove(email);
        return Err(fail(StatusCode::BAD_REQUEST, "验证码已过期"));
    }
    if item.code != code {
        return Err(fail(StatusCode::BAD_REQUEST, "验证码不正确"));
    }
    Ok(())
}

async fn verify_code(State(state): State<Arc<AppState>>, JsonBody(body): JsonBody) -> Response {
    let email = body.get("email").and_then(|v| v.as_str()).unwrap_or("");
    let code = body.get("code").and_then(|v| v.as_str()).unwrap_or("");
    if email.is_empty() || code.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请输入邮箱和验证码");
    }
    if let Err(resp) = check_code(&state, email, code) {
        return resp;
    }
    ok(json!({ "message": "验证成功" }))
}

async fn reset_password(State(state): State<Arc<AppState>>, JsonBody(body): JsonBody) -> Response {
    let email = body.get("email").and_then(|v| v.as_str()).unwrap_or("");
    let code = body.get("code").and_then(|v| v.as_str()).unwrap_or("");
    let new_password = body.get("newPassword").and_then(|v| v.as_str()).unwrap_or("");
    if email.is_empty() || code.is_empty() || new_password.is_empty() {
        return fail(StatusCode::BAD_REQUEST, "请填写所有字段");
    }
    if is_too_short(new_password) {
        return fail(StatusCode::BAD_REQUEST, "密码长度至少6位");
    }
    if let Err(resp) = check_code(&state, email, code) {
        return resp;
    }
    // bcrypt 在锁外完成，避免重置密码期间锁死全库。
    let hashed = hash_password_async(new_password.to_string()).await;
    {
        let db = state.db.lock().unwrap();
        let _ = exec_sql_password(&db, email, &hashed);
    }
    state.verification_codes.lock().unwrap().remove(email);
    ok(json!({ "message": "密码重置成功" }))
}

fn exec_sql_password(db: &rusqlite::Connection, email: &str, hashed: &str) -> Result<usize, String> {
    crate::db::exec_sql(
        db,
        "UPDATE users SET password = ?, updated_at = datetime(\"now\") WHERE email = ?",
        &[SqlVal::text(hashed), SqlVal::text(email)],
    )
    .map_err(|e| e.to_string())
}

async fn smtp_test(
    State(state): State<Arc<AppState>>,
    mut ident: Extension<Identity>,
    JsonBody(body): JsonBody,
) -> Response {
    {
        let db = state.db.lock().unwrap();
        if let Err(resp) = check_access(&mut ident, &db, "smtp:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
            return resp;
        }
    }
    let use_saved = body.get("useSavedConfig").and_then(|v| v.as_bool()).unwrap_or(true);
    let result = if use_saved || body.get("testConfig").is_none() {
        state.mailer.test_connection_async(&state.db).await
    } else {
        let cfg = parse_test_config(body.get("testConfig").unwrap_or(&Value::Null));
        state.mailer.test_connection_with_config_async(cfg).await
    };
    (StatusCode::OK, axum::Json(result)).into_response()
}

fn parse_test_config(v: &Value) -> SmtpConfig {
    let s = |k: &str| v.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
    SmtpConfig {
        host: s("host"),
        port: v.get("port").and_then(crate::db::as_i64).unwrap_or(587) as u16,
        secure: v.get("secure").and_then(|x| x.as_bool()).unwrap_or(false),
        user: s("user"),
        pass: s("pass"),
        from: s("from"),
    }
}

async fn smtp_refresh(State(state): State<Arc<AppState>>, mut ident: Extension<Identity>) -> Response {
    let db = state.db.lock().unwrap();
    if let Err(resp) = check_access(&mut ident, &db, "smtp:write", AccessOptions::roles(ROLE_ADMIN_ONLY)) {
        return resp;
    }
    let _ = get_settings(&db);
    ok(json!({ "message": "SMTP 配置已刷新" }))
}
