use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{Duration, Instant};

struct Bucket {
    start: Instant,
    count: u64,
}

pub struct RateLimiter {
    comment_buckets: Mutex<HashMap<String, Bucket>>,
    login_buckets: Mutex<HashMap<String, Bucket>>,
    comment_window: Duration,
    comment_max: u64,
    login_window: Duration,
}

impl RateLimiter {
    pub fn new(window_ms: u64, max: u64) -> Self {
        Self {
            comment_buckets: Mutex::new(HashMap::new()),
            login_buckets: Mutex::new(HashMap::new()),
            comment_window: Duration::from_millis(window_ms),
            comment_max: max,
            login_window: Duration::from_secs(10 * 60),
        }
    }

    pub fn check_comment_rate(&self, key: &str) -> (bool, u64) {
        let now = Instant::now();
        let mut buckets = self.comment_buckets.lock().unwrap();
        match buckets.get_mut(key) {
            None => {
                buckets.insert(key.to_string(), Bucket { start: now, count: 1 });
                (true, self.comment_max.saturating_sub(1))
            }
            Some(b) if now.duration_since(b.start) > self.comment_window => {
                b.start = now;
                b.count = 1;
                (true, self.comment_max.saturating_sub(1))
            }
            Some(b) if b.count >= self.comment_max => (false, 0),
            Some(b) => {
                b.count += 1;
                (true, self.comment_max.saturating_sub(b.count))
            }
        }
    }

    pub fn check_login_rate(&self, key: &str, max: i64) -> (bool, i64) {
        let limit = max.max(0) as u64;
        if limit == 0 {
            return (true, i64::MAX);
        }
        let now = Instant::now();
        let buckets = self.login_buckets.lock().unwrap();
        match buckets.get(key) {
            None => (true, limit as i64),
            Some(b) if now.duration_since(b.start) > self.login_window => (true, limit as i64),
            Some(b) if b.count >= limit => (false, 0),
            Some(b) => (true, (limit - b.count) as i64),
        }
    }

    pub fn record_login_failure(&self, key: &str) {
        let now = Instant::now();
        let mut buckets = self.login_buckets.lock().unwrap();
        match buckets.get_mut(key) {
            None => {
                buckets.insert(key.to_string(), Bucket { start: now, count: 1 });
            }
            Some(b) if now.duration_since(b.start) > self.login_window => {
                b.start = now;
                b.count = 1;
            }
            Some(b) => b.count += 1,
        }
    }

    pub fn clear_login_failures(&self, key: &str) {
        self.login_buckets.lock().unwrap().remove(key);
    }

    pub fn sweep(&self) {
        let now = Instant::now();
        self.comment_buckets.lock().unwrap().retain(|_, b| now.duration_since(b.start) <= self.comment_window);
        self.login_buckets.lock().unwrap().retain(|_, b| now.duration_since(b.start) <= self.login_window);
    }
}
