'use strict';
const fs = require('node:fs');
const path = require('node:path');
const catalog = new Map();
const q = value => '"' + String(value).replace(/"/g, '""') + '"';
const table = name => `app.${q(name)}`;

function register(model) {
  const fields = {};
  for (const [key, item] of Object.entries(model.schema.paths)) {
    if (key.includes('.')) continue;
    fields[key] = { type: item.instance, ref: item.options.ref || null, unique: !!item.options.unique, required:!!item.isRequired };
  }
  // Nested schemas have dotted paths. Store bounded, non-relational metadata as JSONB.
  for (const key of Object.keys(model.schema.obj)) {
    if (!fields[key]) fields[key] = { type: 'Mixed', ref: null, unique: false, required:false };
  }
  const entry = { name: model.modelName, collection: model.collection.name, fields, indexes: model.schema.indexes() };
  catalog.set(entry.collection, entry);
  return entry;
}
function load() {
  const dir = path.join(__dirname, '../dist/models');
  if (!fs.existsSync(dir)) throw new Error('Run npm run build before migration commands');
  for (const file of fs.readdirSync(dir).filter(name => name.endsWith('.js'))) require(path.join(dir, file));
  return catalog;
}
function get(name) {
  const entry = catalog.get(name);
  if (!entry) throw new Error('Unknown application collection');
  return entry;
}
const normalizedArrays = {
  academics: ['subjects'], companies: ['applicants'], counsellors: ['assignedStudentIds', 'assignedRollNumbers'],
};
function sqlType(field) {
  if (field.ref || field.type === 'ObjectId') return 'text';
  return ({ String: 'text', Number: 'double precision', Boolean: 'boolean', Date: 'timestamptz' })[field.type] || 'jsonb';
}
module.exports = { catalog, register, load, get, q, table, sqlType, normalizedArrays };
