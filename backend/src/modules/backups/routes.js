const express = require('express');
const fs = require('fs');
const backupFiles = require('../../lib/backupFiles');

// ---------------------------------------------------------------- 备份管理
//
// 原来 /api/backups 一组接口完全不存在，前端 Backup 页的 10 个操作全是
// 「暂未实现」的提示。这里做真实的文件级备份。
//
// 文件级操作（列出 / 创建 / 校验路径 / 清理）已抽到 lib/backupFiles.js ——
// 「定时备份」插件要创建备份，不该为此 require 一个 HTTP 路由模块。
// 本模块只负责鉴权、响应与恢复流程。
module.exports = function createBackupsRoutes(deps) {
  const { ok, fail, asyncHandler, initDatabase, requireAccess, ROLE_ADMIN_ONLY } = deps;
  const router = express.Router();

  const { DB_FILE, listBackups, resolveBackupPath, createBackup } = backupFiles;

  router.get('/backups', requireAccess('backups:read', { roles: ROLE_ADMIN_ONLY }), (req, res) => {
    try {
      const backups = listBackups();
      ok(res, { data: backups, count: backups.length });
    } catch (error) {
      console.error(error);
      fail(res, 500, '服务器错误');
    }
  });

  router.post('/backups', requireAccess('backups:write', { roles: ROLE_ADMIN_ONLY }), (req, res) => {
    try {
      if (!fs.existsSync(DB_FILE)) {
        return fail(res, 400, '数据库文件不存在，无法备份');
      }
      ok(res, { message: '备份创建成功', data: createBackup('manual') }, 201);
    } catch (error) {
      console.error(error);
      fail(res, 500, '服务器错误');
    }
  });

  router.get('/backups/:id/download', requireAccess('backups:read', { roles: ROLE_ADMIN_ONLY }), (req, res) => {
    const filePath = resolveBackupPath(req.params.id);
    if (!filePath) {
      return fail(res, 404, '备份不存在');
    }
    res.download(filePath, req.params.id);
  });

  router.delete('/backups/:id', requireAccess('backups:write', { roles: ROLE_ADMIN_ONLY }), (req, res) => {
    try {
      const filePath = resolveBackupPath(req.params.id);
      if (!filePath) {
        return fail(res, 404, '备份不存在');
      }
      fs.unlinkSync(filePath);
      ok(res, { message: '备份已删除' });
    } catch (error) {
      console.error(error);
      fail(res, 500, '服务器错误');
    }
  });

  router.post('/backups/:id/restore', requireAccess('backups:restore', { roles: ROLE_ADMIN_ONLY }), asyncHandler(async (req, res) => {
    try {
      const filePath = resolveBackupPath(req.params.id);
      if (!filePath) {
        return fail(res, 404, '备份不存在');
      }

      // 恢复前先把当前状态存一份，误操作还有回头路
      const safety = createBackup('auto');

      fs.copyFileSync(filePath, DB_FILE);

      // 内存里的 sql.js 实例还持有旧数据，必须重新加载，否则接口返回的仍是恢复前的内容
      await initDatabase();

      ok(res, {
        message: `已从备份恢复，恢复前的数据已自动保存为 ${safety.name}`,
        data: { safetyBackup: safety.name },
      });
    } catch (error) {
      console.error(error);
      fail(res, 500, '恢复失败：' + error.message);
    }
  }));

  return router;
};
