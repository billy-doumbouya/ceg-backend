const Source = require('../models/Source');

async function listSources(req, res) {
  const sources = await Source.find().sort('-createdAt');
  res.json(sources);
}

async function createSource(req, res) {
  const source = await Source.create(req.body);
  res.status(201).json(source);
}

async function updateSource(req, res) {
  const source = await Source.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!source) return res.status(404).json({ error: 'Source introuvable' });
  res.json(source);
}

async function deleteSource(req, res) {
  const source = await Source.findByIdAndDelete(req.params.id);
  if (!source) return res.status(404).json({ error: 'Source introuvable' });
  res.json({ message: 'Source supprimée' });
}

module.exports = { listSources, createSource, updateSource, deleteSource };
