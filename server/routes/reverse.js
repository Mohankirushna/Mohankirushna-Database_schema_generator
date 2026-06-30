// Reverse-engineer a SQL file into an IR.
// POST /api/reverse   multipart: file (*.sql) OR body: { sql: string, name: string }

import { Router } from 'express';
import multer from 'multer';
import { parseSQLtoIR } from '../sqlParser.js';

const router  = Router();
const storage = multer.memoryStorage();
const upload  = multer({ storage, limits: { fileSize: 2 * 1024 * 1024 } }); // 2 MB

// POST /api/reverse  — upload .sql file
router.post('/', upload.single('file'), (req, res) => {
  let sql, name;
  if (req.file) {
    sql  = req.file.buffer.toString('utf-8');
    name = req.file.originalname.replace(/\.sql$/i, '').replace(/[^a-z0-9_]/gi, '_').toLowerCase() || 'imported';
  } else if (req.body?.sql) {
    sql  = req.body.sql;
    name = req.body.name || 'imported';
  } else {
    return res.status(400).json({ error: 'Provide a .sql file (multipart) or { sql, name } in body' });
  }
  try {
    const ir = parseSQLtoIR(sql, name);
    if (!ir.tables.length) return res.status(422).json({ error: 'No CREATE TABLE statements found in file.' });
    res.json({ ir });
  } catch (err) {
    res.status(422).json({ error: `Parse error: ${err.message}` });
  }
});

export default router;
