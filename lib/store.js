'use strict';
const fs = require('fs');
const path = require('path');

// A single JSON file is plenty for a prototype and needs no database container.
// On Vercel only /tmp is writable, and it is temporary and not shared between instances.
// Fine for a demo; use a hosted database (see README) for data that must last.
const DIR = process.env.DATA_DIR
  || (process.env.VERCEL ? '/tmp/gaadi-mitra' : path.join(__dirname, '..', 'data'));
const FILE = path.join(DIR, 'db.json');

let db = { seq: 1000, orders: [], waitlist: [], jobs: [], reminders: [] };

function save() {
  try {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(db, null, 2));
  } catch (e) {
    console.error('Could not save data:', e.message);
  }
}

function load() {
  try {
    db = Object.assign(db, JSON.parse(fs.readFileSync(FILE, 'utf8')));
  } catch (e) {
    save(); // first run: create the file
  }
}

function nextId(prefix) {
  db.seq += 1;
  return prefix + '-' + db.seq;
}

function add(table, row) {
  db[table].push(row);
  save();
  return row;
}

load();
module.exports = { db: () => db, add, nextId, save };
