use crate::db::{get_settings, settings_i64, settings_str};
use base64::Engine;
use rusqlite::Connection;
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::sync::{Arc, Mutex};
use std::time::Duration;

pub struct Mailer;

#[derive(Clone, Debug)]
pub struct SmtpConfig {
    pub host: String,
    pub port: u16,
    pub secure: bool,
    pub user: String,
    pub pass: String,
    pub from: String,
}

/// 在 tokio 阻塞线程池执行 SMTP 网络 I/O；调用方必须已在短锁内取出 SmtpConfig。
async fn send_async(cfg: SmtpConfig, to: String, subject: String, text: String, html: String) -> Value {
    if cfg.host.is_empty() || cfg.user.is_empty() || cfg.pass.is_empty() {
        println!("Mock email sent (SMTP not configured):");
        println!("To: {}", to);
        println!("Subject: {}", subject);
        println!("Text: {}", text);
        return json!({ "success": true, "message": "邮件已发送（模拟模式）" });
    }
    match tokio::task::spawn_blocking(move || smtp_send(&cfg, &to, &subject, &text, &html)).await {
        Ok(Ok(message_id)) => {
            println!("Email sent: {}", message_id);
            json!({ "success": true, "message": "邮件发送成功", "info": { "messageId": message_id } })
        }
        Ok(Err(e)) => {
            eprintln!("Email sending failed: {}", e);
            json!({ "success": false, "message": e })
        }
        Err(e) => json!({ "success": false, "message": format!("邮件任务执行失败: {}", e) }),
    }
}

async fn verify_async(cfg: SmtpConfig) -> Value {
    if cfg.host.is_empty() || cfg.user.is_empty() || cfg.pass.is_empty() {
        return json!({ "success": false, "message": "SMTP 配置不完整（需要主机、用户名和密码）" });
    }
    match tokio::task::spawn_blocking(move || smtp_verify(&cfg)).await {
        Ok(Ok(())) => json!({ "success": true, "message": "SMTP 连接测试成功" }),
        Ok(Err(e)) => json!({ "success": false, "message": e }),
        Err(e) => json!({ "success": false, "message": format!("SMTP 测试任务执行失败: {}", e) }),
    }
}

impl Mailer {
    pub fn get_smtp_settings(&self, db: &Connection) -> SmtpConfig {
        let s = get_settings(db);
        SmtpConfig {
            host: settings_str(&s, "smtpHost").unwrap_or("smtp.example.com").to_string(),
            port: settings_i64(&s, "smtpPort").unwrap_or(587) as u16,
            secure: settings_str(&s, "smtpSecure") == Some("true") || s.get("smtpSecure") == Some(&Value::Bool(true)),
            user: settings_str(&s, "smtpUser").unwrap_or("").to_string(),
            pass: settings_str(&s, "smtpPass").unwrap_or("").to_string(),
            from: settings_str(&s, "smtpFrom").unwrap_or("no-reply@happyhome.com").to_string(),
        }
    }

    pub async fn send_verification_code_async(
        &self,
        db: &Arc<Mutex<Connection>>,
        email: String,
        code: String,
    ) -> Value {
        let cfg = {
            let conn = db.lock().unwrap();
            self.get_smtp_settings(&conn)
        };
        let subject = "HappyHome - 密码重置验证码".to_string();
        let text = format!(
            "您的密码重置验证码是：{}\n\n此验证码有效期为10分钟，请尽快使用。\n\n如果您没有请求重置密码，请忽略此邮件。",
            code
        );
        let html = format!(
            r#"<div style="max-width: 600px; margin: 0 auto; padding: 20px; font-family: Arial, sans-serif;">
      <div style="background: linear-gradient(135deg, #3b82f6, #8b5cf6); padding: 20px; border-radius: 8px; color: white; text-align: center;">
        <h1>HappyHome</h1>
        <p>密码重置验证码</p>
      </div>
      <div style="padding: 20px; background: #f8fafc;">
        <p style="font-size: 16px; color: #334155;">您的验证码是：</p>
        <div style="font-size: 36px; font-weight: bold; color: #3b82f6; text-align: center; margin: 20px 0;">
          {}
        </div>
        <p style="font-size: 14px; color: #64748b;">此验证码有效期为10分钟，请尽快使用。</p>
        <p style="font-size: 14px; color: #64748b;">如果您没有请求重置密码，请忽略此邮件。</p>
      </div>
    </div>"#,
            code
        );
        send_async(cfg, email, subject, text, html).await
    }

    pub async fn send_verification_email_async(
        &self,
        db: &Arc<Mutex<Connection>>,
        email: String,
        username: String,
        code: String,
    ) -> Value {
        let cfg = {
            let conn = db.lock().unwrap();
            self.get_smtp_settings(&conn)
        };
        let subject = "HappyHome - 请验证您的邮箱".to_string();
        let text = format!(
            "您好 {}，\n\n请使用以下验证码完成邮箱验证：{}\n\n此验证码有效期为10分钟，请尽快使用。\n\n如果您没有注册 HappyHome，请忽略此邮件。\n\nHappyHome 团队",
            username, code
        );
        let html = format!(
            r#"<div style="max-width: 600px; margin: 0 auto; padding: 20px; font-family: Arial, sans-serif;">
      <div style="background: linear-gradient(135deg, #3b82f6, #8b5cf6); padding: 20px; border-radius: 8px; color: white; text-align: center;">
        <h1>HappyHome</h1>
        <p>邮箱验证</p>
      </div>
      <div style="padding: 20px; background: #f8fafc;">
        <p style="font-size: 16px; color: #334155;">尊敬的 <strong>{}</strong>，</p>
        <p style="font-size: 16px; color: #334155;">感谢您注册 HappyHome！请使用以下验证码完成邮箱验证。</p>
        <div style="margin-top: 20px; padding: 20px; background: white; border-radius: 8px; border: 2px solid #3b82f6; text-align: center;">
          <p style="font-size: 14px; color: #64748b; margin-bottom: 10px;">您的验证码</p>
          <div style="font-size: 48px; font-weight: bold; color: #3b82f6; letter-spacing: 8px;">
            {}
          </div>
        </div>
        <p style="font-size: 14px; color: #64748b; margin-top: 20px;">此验证码有效期为10分钟，请尽快使用。</p>
        <p style="font-size: 14px; color: #64748b;">如果您没有注册 HappyHome，请忽略此邮件。</p>
        <p style="font-size: 14px; color: #64748b;">祝您使用愉快！</p>
      </div>
    </div>"#,
            username, code
        );
        send_async(cfg, email, subject, text, html).await
    }

    pub async fn test_connection_async(&self, db: &Arc<Mutex<Connection>>) -> Value {
        let cfg = {
            let conn = db.lock().unwrap();
            self.get_smtp_settings(&conn)
        };
        verify_async(cfg).await
    }

    pub async fn test_connection_with_config_async(&self, cfg: SmtpConfig) -> Value {
        verify_async(cfg).await
    }
}

fn read_line<R: Read>(reader: &mut R) -> Result<String, String> {
    let mut buf = Vec::new();
    let mut byte = [0u8; 1];
    loop {
        let n = reader.read(&mut byte).map_err(|e| e.to_string())?;
        if n == 0 {
            return Err("SMTP 连接意外关闭".to_string());
        }
        buf.push(byte[0]);
        if byte[0] == b'\n' || buf.len() > 65536 {
            break;
        }
    }
    Ok(String::from_utf8_lossy(&buf).to_string())
}

fn read_response<R: Read>(reader: &mut R) -> Result<(u16, String), String> {
    let mut code = 0u16;
    let mut lines = Vec::new();
    loop {
        let line = read_line(reader)?;
        if line.is_empty() {
            return Err("SMTP 连接意外关闭".to_string());
        }
        let trimmed = line.trim_end_matches(['\r', '\n']);
        if trimmed.len() >= 3 {
            code = trimmed[..3].parse().unwrap_or(0);
        }
        lines.push(trimmed.to_string());
        if trimmed.len() < 4 || trimmed.as_bytes().get(3) != Some(&b'-') {
            break;
        }
    }
    Ok((code, lines.join("\n")))
}

fn write_cmd<W: Write>(writer: &mut W, cmd: &str) -> Result<(), String> {
    writer.write_all(cmd.as_bytes()).map_err(|e| e.to_string())?;
    writer.write_all(b"\r\n").map_err(|e| e.to_string())?;
    writer.flush().map_err(|e| e.to_string())
}

enum SmtpConn {
    Plain(TcpStream),
    Tls(native_tls::TlsStream<TcpStream>),
}

impl SmtpConn {
    fn connect_tcp(cfg: &SmtpConfig) -> Result<TcpStream, String> {
        let addrs: Vec<_> = (cfg.host.as_str(), cfg.port)
            .to_socket_addrs()
            .map_err(|e| format!("无法解析 SMTP 主机: {}", e))?
            .collect();
        let stream = addrs
            .into_iter()
            .find_map(|addr| TcpStream::connect_timeout(&addr, Duration::from_secs(10)).ok())
            .ok_or_else(|| "无法连接 SMTP 服务器".to_string())?;
        let _ = stream.set_read_timeout(Some(Duration::from_secs(15)));
        let _ = stream.set_write_timeout(Some(Duration::from_secs(15)));
        Ok(stream)
    }

    fn upgrade_tls(stream: TcpStream, host: &str) -> Result<Self, String> {
        let connector = native_tls::TlsConnector::builder()
            .danger_accept_invalid_certs(true)
            .build()
            .map_err(|e| e.to_string())?;
        Ok(SmtpConn::Tls(connector.connect(host, stream).map_err(|e| e.to_string())?))
    }
}

impl Read for SmtpConn {
    fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
        match self {
            SmtpConn::Plain(s) => s.read(buf),
            SmtpConn::Tls(s) => s.read(buf),
        }
    }
}
impl Write for SmtpConn {
    fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
        match self {
            SmtpConn::Plain(s) => s.write(buf),
            SmtpConn::Tls(s) => s.write(buf),
        }
    }
    fn flush(&mut self) -> std::io::Result<()> {
        match self {
            SmtpConn::Plain(s) => s.flush(),
            SmtpConn::Tls(s) => s.flush(),
        }
    }
}

fn smtp_handshake(cfg: &SmtpConfig) -> Result<SmtpConn, String> {
    let stream = SmtpConn::connect_tcp(cfg)?;
    let mut conn = if cfg.secure || cfg.port == 465 {
        SmtpConn::upgrade_tls(stream, &cfg.host)?
    } else {
        SmtpConn::Plain(stream)
    };
    let (code, _) = read_response(&mut conn)?;
    if code != 220 {
        return Err(format!("SMTP greeting 失败: {}", code));
    }

    write_cmd(&mut conn, "EHLO localhost")?;
    let (code, ehlo) = read_response(&mut conn)?;
    if code != 250 {
        return Err(format!("SMTP EHLO 失败: {}", code));
    }

    if !cfg.secure && cfg.port != 465 && ehlo.to_uppercase().contains("STARTTLS") {
        write_cmd(&mut conn, "STARTTLS")?;
        let (code, _) = read_response(&mut conn)?;
        if code == 220 {
            let raw = match conn {
                SmtpConn::Plain(s) => s,
                SmtpConn::Tls(_) => return Err("TLS 连接不支持 STARTTLS".to_string()),
            };
            conn = SmtpConn::upgrade_tls(raw, &cfg.host)?;
            write_cmd(&mut conn, "EHLO localhost")?;
            let (code, _) = read_response(&mut conn)?;
            if code != 250 {
                return Err(format!("SMTP EHLO(STARTTLS) 失败: {}", code));
            }
        }
    }

    let plain = base64::engine::general_purpose::STANDARD.encode(format!("\0{}\0{}", cfg.user, cfg.pass));
    write_cmd(&mut conn, &format!("AUTH PLAIN {}", plain))?;
    let (code, _) = read_response(&mut conn)?;
    if code != 235 {
        let login = base64::engine::general_purpose::STANDARD.encode(&cfg.user);
        write_cmd(&mut conn, "AUTH LOGIN")?;
        let (code, _) = read_response(&mut conn)?;
        if code != 334 {
            return Err(format!("SMTP 认证失败: {}", code));
        }
        write_cmd(&mut conn, &login)?;
        let (code, _) = read_response(&mut conn)?;
        if code != 334 {
            return Err(format!("SMTP 认证失败: {}", code));
        }
        let pwd = base64::engine::general_purpose::STANDARD.encode(&cfg.pass);
        write_cmd(&mut conn, &pwd)?;
        let (code, _) = read_response(&mut conn)?;
        if code != 235 {
            return Err(format!("SMTP 认证失败: {}", code));
        }
    }
    Ok(conn)
}

fn smtp_verify(cfg: &SmtpConfig) -> Result<(), String> {
    let mut conn = smtp_handshake(cfg)?;
    write_cmd(&mut conn, "QUIT")?;
    Ok(())
}

fn encode_header_value(value: &str) -> String {
    if value.bytes().all(|b| b < 128) {
        value.to_string()
    } else {
        let encoded = base64::engine::general_purpose::STANDARD.encode(value);
        format!("=?UTF-8?B?{}?=", encoded)
    }
}

fn smtp_send(cfg: &SmtpConfig, to: &str, subject: &str, text: &str, html: &str) -> Result<String, String> {
    let mut conn = smtp_handshake(cfg)?;

    write_cmd(&mut conn, &format!("MAIL FROM:<{}>", cfg.from))?;
    let (code, _) = read_response(&mut conn)?;
    if code != 250 { return Err(format!("MAIL FROM 失败: {}", code)); }

    write_cmd(&mut conn, &format!("RCPT TO:<{}>", to))?;
    let (code, _) = read_response(&mut conn)?;
    if code != 250 && code != 251 { return Err(format!("RCPT TO 失败: {}", code)); }

    write_cmd(&mut conn, "DATA")?;
    let (code, _) = read_response(&mut conn)?;
    if code != 354 { return Err(format!("DATA 失败: {}", code)); }

    let message_id = format!("<{}@happyhome>", crate::db::uuid_v4());
    let body = if !html.is_empty() {
        format!(
            "From: {}\r\nTo: {}\r\nSubject: {}\r\nMessage-ID: {}\r\nMIME-Version: 1.0\r\nContent-Type: text/html; charset=utf-8\r\n\r\n{}",
            cfg.from, to, encode_header_value(subject), message_id, html
        )
    } else {
        format!(
            "From: {}\r\nTo: {}\r\nSubject: {}\r\nMessage-ID: {}\r\nMIME-Version: 1.0\r\nContent-Type: text/plain; charset=utf-8\r\n\r\n{}",
            cfg.from, to, encode_header_value(subject), message_id, text
        )
    };
    let escaped = body.replace("\r\n.\r\n", "\r\n..\r\n");
    write_cmd(&mut conn, &format!("{}\r\n.", escaped))?;
    let (code, _) = read_response(&mut conn)?;
    if code != 250 { return Err(format!("邮件提交失败: {}", code)); }
    let _ = write_cmd(&mut conn, "QUIT");
    Ok(message_id)
}
