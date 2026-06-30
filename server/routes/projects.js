// Project CRUD + version snapshots.
// GET    /api/projects
// GET    /api/projects/:id
// PUT    /api/projects/:id        (upsert)
// DELETE /api/projects/:id
// GET    /api/projects/:id/versions
// POST   /api/projects/:id/versions

import { Router } from 'express';
import { listProjects, getProject, upsertProject, deleteProject, getVersions, addVersion } from '../db.js';

const router = Router();
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

router.get('/', (_req, res) => res.json(listProjects()));

router.get('/:id', (req, res) => {
  const p = getProject(req.params.id);
  if (!p) return res.status(404).json({ error: 'not found' });
  res.json(p);
});

router.put('/:id', (req, res) => {
  const { name, ir } = req.body;
  if (!ir) return res.status(400).json({ error: 'ir required' });
  const p = upsertProject({ id: req.params.id, name: name || 'Untitled', ir });
  res.json(p);
});

router.delete('/:id', (req, res) => {
  deleteProject(req.params.id);
  res.json({ ok: true });
});

router.get('/:id/versions', (req, res) => res.json(getVersions(req.params.id)));

router.post('/:id/versions', (req, res) => {
  const { label, ir } = req.body;
  if (!ir) return res.status(400).json({ error: 'ir required' });
  const v = { id: uid(), projectId: req.params.id, label: label || `v${Date.now()}`, ir };
  addVersion(v);
  res.status(201).json(v);
});

export default router;
