const fs = require('fs');
const path = require('path');

/**
 * 备份文件的操作（从 modules/backups/routes.js 抽出来）。
 *
 * 抽出来的原因：「定时备份」插件也要创建备份，而它不该去 require 一个路由模块 ——
 * 那等于让插件依赖 HTTP 层。现在文件级操作在这里，路由模块只负责鉴权与响应，
 * 插件与路由共用同一份实现，不会出现「手动备份与定时备份命名规则不一样」这种漂移。
 *
 * 备份文件放在 backend/backups/，以文件系统为唯一真源：
 * 备份的意义就是在数据库本身损坏时还能救回来，把它存进同一个库是自我循环。
 */

// 本文件位于 backend/src/lib/，向上两级回到 backend/
const ROOT_DIR = path.join(__dirname, '..', '..');
const BACKUP_DIR = path.join(ROOT_DIR, 'backups');
const DB_FILE = path.join(ROOT_DIR, 'happyhome.db');

// 三种来源：manual 手动、auto 自动（恢复前留存与定时备份）
const BACKUP_FILE_PATTERN = /^happyhome-[\dT\-Z]+-(manual|auto)\.db$/;

function ensureBackupDir() {
  if (!fs.existsSync(BACKUP_DIR)) {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
  }
}

function backupFileName(type) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  return `happyhome-${stamp}-${type}.db`;
}

function describeBackup(fileName) {
  const stat = fs.statSync(path.join(BACKUP_DIR, fileName));
  const match = fileName.match(/-(manual|auto)\.db$/);
  return {
    id: fileName,
    name: fileName,
    type: match ? match[1] : 'unknown',
    size: stat.size,
    createdAt: stat.mtime.toISOString(),
  };
}

function listBackups() {
  ensureBackupDir();
  return fs.readdirSync(BACKUP_DIR)
    .filter((name) => BACKUP_FILE_PATTERN.test(name))
    .map(describeBackup)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}

/** 备份 id 来自 URL，必须挡住 ../ 之类的路径穿越。 */
function resolveBackupPath(id) {
  if (!BACKUP_FILE_PATTERN.test(id)) return null;
  const full = path.join(BACKUP_DIR, id);
  if (path.dirname(full) !== BACKUP_DIR) return null;
  return fs.existsSync(full) ? full : null;
}

/** 创建一份备份。先写临时文件再改名，避免列表里出现半截文件。 */
function createBackup(type = 'manual') {
  if (!fs.existsSync(DB_FILE)) {
    throw new Error('数据库文件不存在，无法备份');
  }
  ensureBackupDir();
  const fileName = backupFileName(type);
  const target = path.join(BACKUP_DIR, fileName);
  fs.copyFileSync(DB_FILE, `${target}.tmp`);
  fs.renameSync(`${target}.tmp`, target);
  return describeBackup(fileName);
}

/**
 * 只保留最近的 N 份自动备份，返回删除的份数。
 *
 * 只清理 auto：手动备份是有人特意留的，定时任务不该替人做删除决定。
 */
function pruneBackups(keep) {
  const limit = Math.max(Number(keep) || 0, 1);
  const autoBackups = listBackups().filter((item) => item.type === 'auto');
  const stale = autoBackups.slice(limit);
  for (const item of stale) {
    try {
      fs.unlinkSync(path.join(BACKUP_DIR, item.id));
    } catch (error) {
      console.error(`清理旧备份失败（${item.id}）:`, error);
    }
  }
  return stale.length;
}

module.exports = {
  ROOT_DIR,
  BACKUP_DIR,
  DB_FILE,
  BACKUP_FILE_PATTERN,
  ensureBackupDir,
  backupFileName,
  describeBackup,
  listBackups,
  resolveBackupPath,
  createBackup,
  pruneBackups,
};
