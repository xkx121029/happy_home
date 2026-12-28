use serde_json::Value;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::time::Duration;

trait ReadWrite: Read + Write {}
impl<T: Read + Write> ReadWrite for T {}

fn parse_url(url: &str) -> Result<(bool, String, u16, String), String> {
    let (scheme, rest) = url
        .split_once("://")
        .ok_or_else(|| "远端市场源 URL 缺少协议".to_string())?;
    let tls = match scheme.to_lowercase().as_str() {
        "https" => true,
        "http" => false,
        _ => return Err("不支持的协议".to_string()),
    };
    let (authority, path) = match rest.find('/') {
        Some(i) => (&rest[..i], &rest[i..]),
        None => (rest, "/"),
    };
    let (host, port) = if let Some((h, p)) = authority.rsplit_once(':') {
        (h.to_string(), p.parse::<u16>().map_err(|_| "端口无效".to_string())?)
    } else {
        (authority.to_string(), if tls { 443 } else { 80 })
    };
    if host.is_empty() {
        return Err("主机名不能为空".to_string());
    }
    Ok((tls, host, port, path.to_string()))
}

/// 极简 HTTP(S) GET + JSON 解析，仅用于远端插件市场元数据（5 秒超时，最多 2MB）。
pub fn http_get_json(url: &str) -> Result<(u16, Value), String> {
    let (tls, host, port, path) = parse_url(url)?;
    let addrs: Vec<_> = (host.as_str(), port)
        .to_socket_addrs()
        .map_err(|e| format!("无法解析主机: {}", e))?
        .collect();
    let stream = addrs
        .into_iter()
        .find_map(|addr| TcpStream::connect_timeout(&addr, Duration::from_secs(5)).ok())
        .ok_or_else(|| "连接超时".to_string())?;
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let _ = stream.set_write_timeout(Some(Duration::from_secs(5)));

    let mut conn: Box<dyn ReadWrite> = if tls {
        let connector = native_tls::TlsConnector::builder()
            .danger_accept_invalid_certs(true)
            .build()
            .map_err(|e| e.to_string())?;
        Box::new(connector.connect(&host, stream).map_err(|e| e.to_string())?)
    } else {
        Box::new(stream)
    };
    let req = format!(
        "GET {} HTTP/1.1\r\nHost: {}\r\nAccept: application/json\r\nConnection: close\r\nUser-Agent: HappyHome/1.0\r\n\r\n",
        path, host
    );
    conn.write_all(req.as_bytes()).map_err(|e| e.to_string())?;
    conn.flush().map_err(|e| e.to_string())?;

    let mut reader = BufReader::new(conn);
    let mut status_line = String::new();
    reader.read_line(&mut status_line).map_err(|e| e.to_string())?;
    let status: u16 = status_line
        .split_whitespace()
        .nth(1)
        .and_then(|s| s.parse().ok())
        .unwrap_or(0);
    let mut content_length: Option<usize> = None;
    loop {
        let mut line = String::new();
        reader.read_line(&mut line).map_err(|e| e.to_string())?;
        if line.trim().is_empty() {
            break;
        }
        if let Some((k, v)) = line.split_once(':') {
            if k.eq_ignore_ascii_case("content-length") {
                content_length = v.trim().parse().ok();
            }
        }
    }
    let mut body = Vec::new();
    if let Some(len) = content_length {
        body.resize(len.min(2 * 1024 * 1024), 0);
        reader.read_exact(&mut body).map_err(|e| e.to_string())?;
    } else {
        reader.take(2 * 1024 * 1024).read_to_end(&mut body).map_err(|e| e.to_string())?;
    }
    let value: Value = serde_json::from_slice(&body).map_err(|e| e.to_string())?;
    Ok((status, value))
}
