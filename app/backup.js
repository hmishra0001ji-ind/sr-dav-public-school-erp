import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.join(import.meta.dirname, 'data');
const dbPath = path.join(dataDir, 'erp.db');
const backupsDir = path.join(dataDir, 'backups');
if (!fs.existsSync(dbPath)) {
  console.error('No database found at', dbPath);
  process.exit(1);
}
fs.mkdirSync(backupsDir, { recursive: true });
const ts = new Date().toISOString().replace(/[:.]/g,'-');
const out = path.join(backupsDir, `erp-backup-${ts}.db`);
fs.copyFileSync(dbPath, out);
// also copy wal/shm if present
for (const ext of ['-wal','-shm']) {
  if (fs.existsSync(dbPath + ext)) fs.copyFileSync(dbPath + ext, out + ext);
}
console.log('Backup created:', out);
console.log('Restore test: copy backup over app/data/erp.db while server is stopped, then start server and verify login/data.');
