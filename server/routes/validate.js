// POST /api/validate  — lint a schema IR and return issues array.

import { Router } from 'express';
import { lint } from '../linter.js';

const router = Router();

router.post('/', (req, res) => {
  const { ir } = req.body;
  if (!ir || !ir.tables) return res.status(400).json({ error: 'ir required' });
  res.json({ issues: lint(ir) });
});

export default router;
