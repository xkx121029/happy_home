use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;
use serde_json::{json, Map, Value};

pub fn ok(payload: Value) -> Response {
    ok_status(payload, StatusCode::OK)
}

pub fn ok_status(payload: Value, status: StatusCode) -> Response {
    let body = if let Some(map) = payload.as_object() {
        let mut out = Map::new();
        out.insert("success".to_string(), Value::Bool(true));
        for (k, v) in map {
            out.insert(k.clone(), v.clone());
        }
        Value::Object(out)
    } else {
        payload
    };
    (status, Json(body)).into_response()
}

pub fn fail(status: StatusCode, message: impl Into<String>) -> Response {
    (status, Json(json!({ "success": false, "message": message.into() }))).into_response()
}

pub fn fail_extra(status: StatusCode, message: impl Into<String>, extra: Value) -> Response {
    let mut body = Map::new();
    body.insert("success".to_string(), Value::Bool(false));
    body.insert("message".to_string(), Value::String(message.into()));
    if let Some(extra_map) = extra.as_object() {
        for (k, v) in extra_map {
            body.insert(k.clone(), v.clone());
        }
    }
    (status, Json(Value::Object(body))).into_response()
}
