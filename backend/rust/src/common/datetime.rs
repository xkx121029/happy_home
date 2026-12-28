use chrono::{DateTime, Duration, NaiveDateTime, SecondsFormat, TimeZone, Utc};
use chrono_tz::Tz;
use regex::Regex;
use std::sync::OnceLock;

fn wall_pattern() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$").unwrap())
}

fn tz_offset_suffix() -> &'static Regex {
    static RE: OnceLock<Regex> = OnceLock::new();
    RE.get_or_init(|| Regex::new(r"(Z|[+-]\d{2}:?\d{2})$i").unwrap())
}

pub fn has_time_zone(value: &str) -> bool {
    tz_offset_suffix().is_match(value.trim())
}

/// 某个时刻在指定时区的偏移（分钟，东为正）。无效时区退化为 UTC。
pub fn offset_minutes(time_zone: &str, at: DateTime<Utc>) -> i64 {
    match time_zone.parse::<Tz>() {
        Ok(tz) => {
            let local = at.with_timezone(&tz);
            (local.naive_utc() - at.naive_utc()).num_minutes()
        }
        Err(_) => 0,
    }
}

/// 按 JS Date 可接受的格式解析时间；SQLite 的 'YYYY-MM-DD HH:MM:SS' 视为 UTC。
pub fn parse_js_date(value: &str) -> Option<DateTime<Utc>> {
    let s = value.trim();
    if s.is_empty() {
        return None;
    }
    if let Ok(dt) = DateTime::parse_from_rfc3339(s) {
        return Some(dt.with_timezone(&Utc));
    }
    for fmt in [
        "%Y-%m-%dT%H:%M:%S%.fZ",
        "%Y-%m-%dT%H:%M:%S%.f%:z",
        "%Y-%m-%dT%H:%M:%S%.f",
        "%Y-%m-%d %H:%M:%S%.f",
        "%Y-%m-%d",
    ] {
        if let Ok(naive) = NaiveDateTime::parse_from_str(s, fmt) {
            return Some(Utc.from_utc_datetime(&naive));
        }
        // 仅日期的分支 NaiveDateTime 解析不了，单独试 NaiveDate
        if fmt == "%Y-%m-%d" {
            if let Ok(date) = chrono::NaiveDate::parse_from_str(s, fmt) {
                if let Some(dt) = date.and_hms_opt(0, 0, 0) {
                    return Some(Utc.from_utc_datetime(&dt));
                }
            }
        }
    }
    None
}

pub fn to_iso_millis(dt: DateTime<Utc>) -> String {
    dt.to_rfc3339_opts(SecondsFormat::Millis, true)
}

/// 把墙上时间按站点时区解释，返回 UTC ISO 字符串（与 JS Date.toISOString 同格式）。
pub fn wall_time_to_utc(value: &str, time_zone: &str) -> Option<String> {
    let raw = value.trim();
    if raw.is_empty() {
        return None;
    }
    if has_time_zone(raw) {
        return parse_js_date(raw).map(to_iso_millis);
    }
    if !wall_pattern().is_match(raw) {
        return None;
    }
    let naive_str = if raw.len() == 16 {
        format!("{}:00", raw)
    } else {
        raw.to_string()
    };
    let as_utc = parse_js_date(&format!("{}Z", naive_str))?;

    let first_guess = offset_minutes(time_zone, as_utc);
    let mut utc = as_utc - Duration::minutes(first_guess);

    let refined = offset_minutes(time_zone, utc);
    if refined != first_guess {
        utc = as_utc - Duration::minutes(refined);
    }
    Some(to_iso_millis(utc))
}

pub fn to_rfc822(value: &str) -> String {
    let dt = parse_js_date(value).unwrap_or_else(Utc::now);
    dt.format("%a, %d %b %Y %H:%M:%S GMT").to_string()
}

pub fn to_w3c_date(value: &str) -> String {
    match parse_js_date(value) {
        Some(dt) => dt.format("%Y-%m-%d").to_string(),
        None => String::new(),
    }
}
