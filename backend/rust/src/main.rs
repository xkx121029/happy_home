mod config;
mod db;
mod common;
mod modules;
mod plugins;
mod state;

use crate::config::Config;
use crate::state::AppState;
use axum::middleware;
use axum::Router;
use std::net::SocketAddr;
use tower_http::catch_panic::CatchPanicLayer;
use tower_http::limit::RequestBodyLimitLayer;

#[tokio::main]
async fn main() {
    let config = Config::load();
    let db = match db::init_database(&config.db_path) {
        Ok(db) => db,
        Err(e) => {
            eprintln!("数据库初始化失败: {}", e);
            std::process::exit(1);
        }
    };
    let state = AppState::new(config.clone(), db);

    modules::start_scheduler(state.clone());
    modules::start_plugin_timers(state.clone());
    plugins::start_housekeeping(state.clone());

    let mut api = Router::new()
        .merge(modules::auth::router())
        .merge(modules::posts::router())
        // 修订端点必须挂在 posts 之后：/posts/{id}/revisions 与 /posts/{id} 前缀相同
        .merge(modules::revisions::router())
        .merge(modules::pages::router())
        .merge(modules::categories::router())
        .merge(modules::tags::router())
        .merge(modules::comments::router())
        .merge(modules::menus::router())
        .merge(modules::widgets::router())
        .merge(modules::media::router())
        .merge(modules::settings::router())
        .merge(modules::users::router())
        .merge(modules::notifications::router())
        .merge(modules::analytics::router())
        .merge(modules::smtp::router())
        .merge(modules::backups::router())
        .merge(modules::api_keys::router())
        .merge(modules::plugins::router());
    if config.dev_login {
        api = api.merge(modules::auth::dev_login_router());
    }
    let api = api.layer(middleware::from_fn_with_state(state.clone(), common::auth::authenticate));

    let app = Router::new()
        .merge(api)
        .merge(modules::health::router())
        .merge(modules::feed::router())
        .fallback(modules::not_found_handler)
        .layer(CatchPanicLayer::new())
        .layer(RequestBodyLimitLayer::new(modules::MAX_BODY))
        .layer(middleware::from_fn_with_state(state.clone(), modules::cors_middleware))
        .with_state(state);

    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    let listener = match tokio::net::TcpListener::bind(addr).await {
        Ok(l) => l,
        Err(e) => {
            eprintln!("无法监听端口 {}: {}", config.port, e);
            std::process::exit(1);
        }
    };
    println!("HappyHome API Server (Rust) running on http://localhost:{}", config.port);
    println!("Database: {}", config.db_path.display());
    println!("API 前缀：{}（/api/health、/feed.xml、/sitemap.xml 不版本化）", modules::P);
    if let Err(e) = axum::serve(listener, app.into_make_service_with_connect_info::<SocketAddr>())
        .await
    {
        eprintln!("服务器运行失败: {}", e);
        std::process::exit(1);
    }
}
