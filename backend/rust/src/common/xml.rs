pub fn escape_xml(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

pub fn cdata(value: &str) -> String {
    let safe = value.replace("]]>", "]]]]><![CDATA[>");
    format!("<![CDATA[{}]]>", safe)
}

pub fn strip_html(value: &str) -> String {
    static TAG_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    static WS_RE: std::sync::OnceLock<regex::Regex> = std::sync::OnceLock::new();
    let re = TAG_RE.get_or_init(|| regex::Regex::new(r"<[^>]*>").unwrap());
    let ws = WS_RE.get_or_init(|| regex::Regex::new(r"\s+").unwrap());
    let s = re.replace_all(value, " ");
    ws.replace_all(s.as_ref(), " ").trim().to_string()
}

pub fn to_rfc822(value: &str) -> String {
    crate::common::datetime::to_rfc822(value)
}

pub fn to_w3c_date(value: &str) -> String {
    crate::common::datetime::to_w3c_date(value)
}
