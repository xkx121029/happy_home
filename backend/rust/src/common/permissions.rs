use serde_json::{json, Value};
use std::collections::HashSet;

pub const ROLE_ADMIN_ONLY: &[&str] = &["administrator"];
pub const ROLE_CONTENT: &[&str] = &["administrator", "editor", "author"];
pub const ROLE_ANY: &[&str] = &["administrator", "editor", "author", "contributor", "subscriber"];
pub const WILDCARD_SCOPE: &str = "admin";

pub fn scope_groups() -> Value {
    json!([
      {
        "id": "content",
        "label": "内容",
        "scopes": [
          { "id": "posts:read", "label": "读取文章" },
          { "id": "posts:write", "label": "创建/修改/删除文章" },
          { "id": "pages:read", "label": "读取页面" },
          { "id": "pages:write", "label": "创建/修改/删除页面" },
          { "id": "categories:read", "label": "读取分类" },
          { "id": "categories:write", "label": "管理分类" },
          { "id": "tags:read", "label": "读取标签" },
          { "id": "tags:write", "label": "管理标签" },
          { "id": "media:read", "label": "读取媒体库" },
          { "id": "media:write", "label": "上传/删除媒体" },
          { "id": "revisions:read", "label": "读取修订" },
          { "id": "revisions:write", "label": "回滚/删除修订" }
        ]
      },
      {
        "id": "structure",
        "label": "站点结构",
        "scopes": [
          { "id": "menus:read", "label": "读取菜单" },
          { "id": "menus:write", "label": "管理菜单" },
          { "id": "widgets:read", "label": "读取小工具" },
          { "id": "widgets:write", "label": "管理小工具" }
        ]
      },
      {
        "id": "community",
        "label": "互动",
        "scopes": [
          { "id": "comments:read", "label": "读取评论" },
          { "id": "comments:write", "label": "发表评论" },
          { "id": "comments:moderate", "label": "审核/删除评论" },
          { "id": "analytics:read", "label": "读取统计数据" },
          { "id": "analytics:write", "label": "上报访问量" }
        ]
      },
      {
        "id": "system",
        "label": "系统（高危）",
        "highRisk": true,
        "scopes": [
          { "id": "users:read", "label": "读取用户" },
          { "id": "users:write", "label": "创建/修改/删除用户" },
          { "id": "settings:read", "label": "读取站点设置" },
          { "id": "settings:write", "label": "修改站点设置" },
          { "id": "smtp:write", "label": "测试/刷新 SMTP 配置" },
          { "id": "backups:read", "label": "下载备份" },
          { "id": "backups:write", "label": "创建/删除备份" },
          { "id": "backups:restore", "label": "从备份恢复数据库" },
          { "id": "apikeys:read", "label": "读取 API 密钥" },
          { "id": "apikeys:write", "label": "创建/撤销 API 密钥" },
          { "id": "plugins:read", "label": "读取插件列表" },
          { "id": "plugins:write", "label": "安装/启用/卸载插件" }
        ]
      }
    ])
}

pub fn all_scopes() -> HashSet<String> {
    let mut set = HashSet::new();
    for group in scope_groups().as_array().unwrap() {
        for s in group["scopes"].as_array().unwrap() {
            set.insert(s["id"].as_str().unwrap().to_string());
        }
    }
    set
}

pub fn readonly_scopes() -> Vec<String> {
    let mut out: Vec<String> = all_scopes()
        .into_iter()
        .filter(|s| s.ends_with(":read"))
        .collect();
    out.sort();
    out
}

pub fn high_risk_scopes() -> Vec<String> {
    vec![
        "users:write", "settings:write", "smtp:write",
        "backups:read", "backups:write", "backups:restore",
        "apikeys:read", "apikeys:write", "plugins:write",
    ]
    .into_iter()
    .map(|s| s.to_string())
    .collect()
}

pub fn anonymous_scopes() -> HashSet<String> {
    [
        "posts:read", "pages:read", "categories:read", "tags:read",
        "menus:read", "widgets:read", "comments:read", "comments:write",
        "settings:read", "analytics:write", "plugins:read",
    ]
    .into_iter()
    .map(|s| s.to_string())
    .collect()
}

pub fn sanitize_scopes(input: Option<&Value>) -> Vec<String> {
    let Some(arr) = input.and_then(|v| v.as_array()) else {
        return Vec::new();
    };
    let valid = all_scopes();
    let mut out = Vec::new();
    for raw in arr {
        let scope = match raw {
            Value::String(s) => s.trim().to_string(),
            Value::Null => String::new(),
            other => other.to_string().trim().to_string(),
        };
        if scope == WILDCARD_SCOPE || valid.contains(&scope) {
            if !out.contains(&scope) {
                out.push(scope);
            }
        }
    }
    out
}

pub fn scopes_include(granted: &[String], scope: &str) -> bool {
    granted.iter().any(|s| s == WILDCARD_SCOPE || s == scope)
}

pub fn is_anonymous_allowed(scope: &str) -> bool {
    anonymous_scopes().contains(scope)
}
