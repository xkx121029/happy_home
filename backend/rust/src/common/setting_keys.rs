use serde_json::{Map, Value};

pub const PUBLIC_SETTING_KEYS: &[&str] = &[
    "siteName", "siteDescription", "siteUrl", "timezone",
    "theme", "seo", "socialShare",
    "customCSS", "customJS", "headCode", "footerCode",
    "enableComments", "postsPerPage", "excerptLength",
];

pub const SENSITIVE_SETTING_KEYS: &[&str] = &["smtpPass", "smtpUser", "smtpHost"];

pub fn pick_settings(all: &Map<String, Value>, is_admin: bool, is_public: bool) -> Map<String, Value> {
    let mut out = Map::new();
    if is_public {
        for key in PUBLIC_SETTING_KEYS {
            if let Some(v) = all.get(*key) {
                out.insert((*key).to_string(), v.clone());
            }
        }
        return out;
    }
    if is_admin {
        return all.clone();
    }
    for (key, value) in all {
        if !SENSITIVE_SETTING_KEYS.contains(&key.as_str()) {
            out.insert(key.clone(), value.clone());
        }
    }
    out
}
