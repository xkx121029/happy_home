use crate::config::Config;
use crate::common::mailer::Mailer;
use crate::common::ratelimit::RateLimiter;
use crate::plugins::{PluginHooks, PluginRuntime};
use rusqlite::Connection;
use std::collections::HashMap;
use std::sync::{Arc, Mutex};

#[derive(Clone, Debug)]
pub struct VerificationCode {
    pub code: String,
    pub expires_at_ms: i64,
}

pub struct AppState {
    pub config: Config,
    pub db: Arc<Mutex<Connection>>,
    pub hooks: Arc<PluginHooks>,
    pub runtime: Arc<PluginRuntime>,
    pub rate: Arc<RateLimiter>,
    pub mailer: Arc<Mailer>,
    pub touched_keys: Mutex<HashMap<String, i64>>,
    pub verification_codes: Mutex<HashMap<String, VerificationCode>>,
}

impl AppState {
    pub fn new(config: Config, db: Connection) -> Arc<Self> {
        let rate = Arc::new(RateLimiter::new(
            config.comment_rate_limit_window_ms,
            config.comment_rate_limit_max,
        ));
        let hooks = Arc::new(PluginHooks::new());
        let runtime = Arc::new(PluginRuntime::new());
        let state = Arc::new(Self {
            config,
            db: Arc::new(Mutex::new(db)),
            hooks,
            runtime,
            rate,
            mailer: Arc::new(Mailer),
            touched_keys: Mutex::new(HashMap::new()),
            verification_codes: Mutex::new(HashMap::new()),
        });
        crate::plugins::install_hooks(&state);
        state
    }
}
