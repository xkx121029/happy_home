use crate::config::parse_expires_in;
use base64::Engine;
use serde_json::{json, Map, Value};
use sha2::{Digest, Sha256};
use std::time::{SystemTime, UNIX_EPOCH};

const B64: base64::engine::general_purpose::GeneralPurpose =
    base64::engine::general_purpose::URL_SAFE_NO_PAD;

fn unix_seconds() -> i64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap().as_secs() as i64
}

fn hmac_sha256(key: &[u8], data: &[u8]) -> [u8; 32] {
    let mut padded = [0u8; 64];
    if key.len() > 64 {
        let mut h = Sha256::new();
        h.update(key);
        padded[..32].copy_from_slice(&h.finalize());
    } else {
        padded[..key.len()].copy_from_slice(key);
    }
    let mut ipad = [0x36u8; 64];
    let mut opad = [0x5cu8; 64];
    for i in 0..64 {
        ipad[i] ^= padded[i];
        opad[i] ^= padded[i];
    }
    let mut inner = Sha256::new();
    inner.update(ipad);
    inner.update(data);
    let inner_hash = inner.finalize();
    let mut outer = Sha256::new();
    outer.update(opad);
    outer.update(inner_hash);
    let mut out = [0u8; 32];
    out.copy_from_slice(&outer.finalize());
    out
}

/// 与 jsonwebtoken 9 的 HS256 签发完全兼容（header、exp 秒级、base64url 无填充）。
pub fn sign(payload: &Map<String, Value>, expires_in: Option<&str>, secret: &str) -> String {
    let header = r#"{"alg":"HS256","typ":"JWT"}"#;
    let mut claims = payload.clone();
    let secs = parse_expires_in(expires_in.unwrap_or("7d")).unwrap_or(7 * 86400);
    claims.insert("exp".to_string(), json!(unix_seconds() + secs));
    let payload_json = serde_json::to_string(&claims).unwrap_or_else(|_| "{}".to_string());
    let input = format!("{}.{}", B64.encode(header.as_bytes()), B64.encode(payload_json.as_bytes()));
    let sig = hmac_sha256(secret.as_bytes(), input.as_bytes());
    format!("{}.{}", input, B64.encode(&sig))
}

pub fn verify(token: &str, secret: &str) -> Option<Map<String, Value>> {
    let parts: Vec<&str> = token.split('.').collect();
    if parts.len() != 3 {
        return None;
    }
    let input = format!("{}.{}", parts[0], parts[1]);
    let expected = B64.encode(&hmac_sha256(secret.as_bytes(), input.as_bytes()));
    if expected.as_bytes() != parts[2].as_bytes() {
        return None;
    }
    let header_bytes = B64.decode(parts[0]).ok()?;
    let header: Value = serde_json::from_slice(&header_bytes).ok()?;
    if header.get("alg").and_then(|v| v.as_str()) != Some("HS256") {
        return None;
    }
    let payload_bytes = B64.decode(parts[1]).ok()?;
    let claims: Map<String, Value> = serde_json::from_slice(&payload_bytes).ok()?;
    let exp = claims.get("exp").and_then(|v| v.as_i64())?;
    if exp <= unix_seconds() {
        return None;
    }
    Some(claims)
}
