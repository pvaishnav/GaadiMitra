'use strict';
/*
 * LangGraph checkpoints in the app's own key-value store (lib/store.js: a file, or Upstash Redis on Vercel).
 *
 * MemorySaver does the bookkeeping; this class loads one thread's slice from the store before it is read and writes it
 * back once at the end of a request (flush). One instance serves one request, so another server instance's newer
 * state is never shadowed by a stale cache. Only the last few checkpoints of a thread are kept: the agent's state
 * (createAgent uses a full-value messages channel, not deltas) lives whole in the latest one.
 */
const { MemorySaver } = require('@langchain/langgraph-checkpoint');

const td = new TextDecoder();
const asText = (v) => (v instanceof Uint8Array ? td.decode(v) : v);

class KvSaver extends MemorySaver {
  /** @param {object} kv lib/store.js (kvGet / kvSet / kvDel) */
  constructor(kv, { ttlSec = 7 * 86400, keep = 3, maxBytes = 900 * 1024, prefix = 'lg:' } = {}) {
    super();
    this.kv = kv; this.ttlSec = ttlSec; this.keep = keep; this.maxBytes = maxBytes; this.prefix = prefix;
    this.loaded = new Set(); this.dirty = new Set();
  }

  key(threadId) { return this.prefix + threadId; }

  async load(threadId) {
    if (!threadId || this.loaded.has(threadId)) return;
    this.loaded.add(threadId);
    const v = await this.kv.kvGet(this.key(threadId));
    if (!v || typeof v !== 'object') return;
    const storage = Object.create(null);
    for (const [ns, cps] of Object.entries(v.storage || {})) storage[ns] = Object.assign(Object.create(null), cps);
    this.storage[threadId] = storage;
    for (const [k, w] of Object.entries(v.writes || {})) this.writes[k] = Object.assign(Object.create(null), w);
  }

  /** The thread's slice as plain JSON, keeping only the newest `keep` checkpoints (fewer if it is too big). */
  slice(threadId, keep) {
    const storage = {}; const writes = {}; const kept = new Set();
    for (const [ns, cps] of Object.entries(this.storage[threadId] || {})) {
      const ids = Object.keys(cps).sort().reverse().slice(0, keep);
      storage[ns] = {};
      for (const id of ids) { const [cp, meta, parent] = cps[id]; storage[ns][id] = [asText(cp), asText(meta), parent]; kept.add(JSON.stringify([threadId, ns, id])); }
    }
    for (const [k, w] of Object.entries(this.writes)) {
      if (!kept.has(k)) continue;
      writes[k] = {};
      for (const [ik, rec] of Object.entries(w)) writes[k][ik] = [rec[0], rec[1], asText(rec[2]), rec[3] || ''];
    }
    return { storage, writes };
  }

  /** Writes every thread changed in this request back to the store. */
  async flush() {
    for (const threadId of [...this.dirty]) {
      let data = this.slice(threadId, this.keep);
      if (JSON.stringify(data).length > this.maxBytes) data = this.slice(threadId, 1);
      await this.kv.kvSet(this.key(threadId), data, this.ttlSec);
      this.dirty.delete(threadId);
    }
  }

  async getTuple(config) { await this.load(config.configurable && config.configurable.thread_id); return super.getTuple(config); }

  async *list(config, options) {
    await this.load(config.configurable && config.configurable.thread_id);
    yield* super.list(config, options);
  }

  async put(config, checkpoint, metadata, newVersions) {
    const t = config.configurable && config.configurable.thread_id;
    await this.load(t);
    const out = await super.put(config, checkpoint, metadata, newVersions);
    if (t) this.dirty.add(t);
    return out;
  }

  async putWrites(config, writes, taskId, taskPath) {
    const t = config.configurable && config.configurable.thread_id;
    await this.load(t);
    await super.putWrites(config, writes, taskId, taskPath);
    if (t) this.dirty.add(t);
  }

  async deleteThread(threadId) {
    await super.deleteThread(threadId);
    this.dirty.delete(threadId);
    await this.kv.kvDel(this.key(threadId));
  }

  async getDeltaChannelHistory(options) {
    await this.load(options && options.config && options.config.configurable && options.config.configurable.thread_id);
    return super.getDeltaChannelHistory(options);
  }
}

module.exports = { KvSaver };
