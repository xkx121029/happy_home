use std::env;
use std::path::{Path, PathBuf};

#[derive(Clone, Debug)]
pub struct Config {
    pub port: u16,
    pub cors_origins: Vec<String>,
    pub jwt_secret: String,
    pub jwt_expires_in: String,
    pub dev_login: bool,
    pub comment_rate_limit_window_ms: u64,
    pub comment_rate_limit_max: u64,
    pub db_path: PathBuf,
    pub backup_dir: PathBuf,
}

const DEFAULT_JWT_SECRET: &str = "happyhome_jwt_secret_key";

fn locate_env_file() -> Option<PathBuf> {
    let mut candidates = Vec::new();
    if let Ok(cwd) = env::current_dir() {
        candidates.push(cwd.join(".env"));
        candidates.push(cwd.join("..").join(".env"));
        candidates.push(cwd.join("backend").join(".env"));
    }
    if let Ok(exe) = env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.join(".env"));
            candidates.push(dir.join("..").join(".env"));
            candidates.push(dir.join("..").join("..").join(".env"));
        }
    }
    candidates.into_iter().find(|p| p.is_file())
}

/// 找到 backend/ 目录：优先 DB_PATH 的父目录，然后按常见启动位置探测。
fn locate_backend_dir() -> PathBuf {
    if let Ok(p) = env::var("DB_PATH") {
        let p = PathBuf::from(p);
        if let Some(parent) = p.parent() {
            if !parent.as_os_str().is_empty() {
                return parent.to_path_buf();
            }
        }
    }
    let mut candidates = Vec::new();
    if let Ok(cwd) = env::current_dir() {
        candidates.push(cwd.clone());
        candidates.push(cwd.join(".."));
        candidates.push(cwd.join("backend"));
    }
    if let Ok(exe) = env::current_exe() {
        if let Some(dir) = exe.parent() {
            candidates.push(dir.to_path_buf());
            candidates.push(dir.join(".."));
            candidates.push(dir.join("..").join(".."));
        }
    }
    for candidate in candidates {
        if candidate.join("package.json").is_file() || candidate.join("happyhome.db").is_file() {
            return candidate;
        }
    }
    env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

impl Config {
    pub fn load() -> Self {
        if let Some(env_path) = locate_env_file() {
            let _ = dotenvy::from_path(&env_path);
        }

        let backend_dir = locate_backend_dir();
        let db_path = match env::var("DB_PATH") {
            Ok(v) if !v.trim().is_empty() => PathBuf::from(v.trim()),
            _ => backend_dir.join("happyhome.db"),
        };

        let jwt_secret = env::var("JWT_SECRET").unwrap_or_else(|_| DEFAULT_JWT_SECRET.to_string());
        if jwt_secret == DEFAULT_JWT_SECRET {
            eprintln!("[警告] JWT_SECRET 仍是默认值，请修改 backend/.env 中的 JWT_SECRET（见 .env.example）");
        }

        let cors_origins = env::var("CORS_ORIGINS")
            .unwrap_or_default()
            .split(',')
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .collect();

        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.parse().ok())
            .unwrap_or(3002);

        Self {
            port,
            cors_origins,
            jwt_secret,
            jwt_expires_in: env::var("JWT_EXPIRES_IN").unwrap_or_else(|_| "7d".to_string()),
            dev_login: env::var("DEV_LOGIN").map(|v| v == "1").unwrap_or(false),
            comment_rate_limit_window_ms: env::var("COMMENT_RATE_LIMIT_WINDOW_MS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(10 * 60 * 1000),
            comment_rate_limit_max: env::var("COMMENT_RATE_LIMIT_MAX")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(10),
            db_path: db_path.clone(),
            backup_dir: db_path.parent().unwrap_or_else(|| Path::new(".")).join("backups"),
        }
    }
}

/// 解析 jsonwebtoken 风格的 expiresIn（纯数字秒，或 7d / 24h / 30m / 60s）。
pub fn parse_expires_in(value: &str) -> Option<i64> {
    let s = value.trim();
    if s.is_empty() {
        return None;
    }
    if let Ok(secs) = s.parse::<i64>() {
        return Some(secs);
    }
    let (num, factor): (&str, i64) = if let Some(n) = s.strip_suffix('d') {
        (n, 86400)
    } else if let Some(n) = s.strip_suffix('h') {
        (n, 3600)
    } else if let Some(n) = s.strip_suffix('m') {
        (n, 60)
    } else if let Some(n) = s.strip_suffix('s') {
        (n, 1)
    } else {
        return None;
    };
    num.parse::<i64>().ok().map(|n| n * factor)
}
