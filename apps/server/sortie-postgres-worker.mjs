import { parentPort, workerData } from 'node:worker_threads';
import pg from 'pg';
import { createWriteQueue, RESULT_SAVED, RESULT_FAILED, RESULT_UNCERTAIN } from './sortie-write-queue.mjs';

const { connectionString, campaign } = workerData;
const BACKUP_EVERY_MS = 10*60*1000, BACKUP_KEEP = 6;
let client;
let connected = false;
let lastBackup = 0;

function newClient() {
  const next = new pg.Client({connectionString,connectionTimeoutMillis:3000,statement_timeout:4000,query_timeout:4000});
  next.on('error',()=>{ if (next===client) connected = false; });
  return next;
}

// Opens a connection and takes the campaign's advisory lock. Returns false when another host holds the lock.
async function connect(retries=0) {
  if (client) { const old = client; client = undefined; connected = false; old.end().catch(()=>{}); }
  client = newClient();
  await client.connect();
  for (let attempt = 0; ; attempt++) {
    const lock = await client.query('SELECT pg_try_advisory_lock(hashtextextended($1,0)) AS locked',['b5-pilot-roster:'+campaign]);
    if (lock.rows[0].locked) { connected = true; return true; }
    if (attempt >= retries) return false;
    // After a lost connection the database may still hold the old session's lock for a moment.
    await new Promise(resolve=>setTimeout(resolve,500));
  }
}

// Rotating backups (review SRV-3): the stored checkpoint is copied every 10 minutes, the newest 6 are kept.
async function backup(force=false) {
  const now = Date.now();
  if (!force && now-lastBackup<BACKUP_EVERY_MS) return;
  lastBackup = now;
  try {
    await client.query(`INSERT INTO b5_lan_sortie_backup (campaign,payload) SELECT campaign,payload FROM b5_lan_sortie WHERE campaign=$1
      ON CONFLICT DO NOTHING`,[campaign]);
    await client.query(`DELETE FROM b5_lan_sortie_backup WHERE campaign=$1 AND taken_at NOT IN
      (SELECT taken_at FROM b5_lan_sortie_backup WHERE campaign=$1 ORDER BY taken_at DESC LIMIT ${BACKUP_KEEP})`,[campaign]);
  } catch {
    // A failed backup never affects saving.
  }
}

try {
  if (!await connect()) {
    parentPort.postMessage({error:'This pilot campaign is already open in another host.'});
    await client.end().catch(()=>{});
  } else {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended('b5-pilot-roster-schema',0))");
    await client.query(`CREATE TABLE IF NOT EXISTS b5_lan_sortie (
      campaign text PRIMARY KEY,
      payload jsonb NOT NULL
    )`);
    await client.query(`CREATE TABLE IF NOT EXISTS b5_lan_sortie_backup (
      campaign text NOT NULL,
      taken_at timestamptz NOT NULL DEFAULT clock_timestamp(),
      payload jsonb NOT NULL,
      PRIMARY KEY (campaign,taken_at)
    )`);
    await client.query('COMMIT');
    // A transactional commit blocks the host's tick until PostgreSQL has stored the whole ~2 MB payload (diag 2026-12-02: 50-85 ms,
    // most of it TOAST compression). lz4 stores it in about 40% of pglz's time. The setting only applies to values written from now on;
    // older values stay readable. A server built without lz4 refuses it, and the default stays. ALTER TABLE briefly locks the table
    // (other campaigns' writes wait), so it runs only once, while the column is not yet lz4.
    for (const table of ['b5_lan_sortie','b5_lan_sortie_backup']) {
      try {
        const { rows:[column] } = await client.query(`SELECT attcompression FROM pg_attribute WHERE attrelid=$1::regclass AND attname='payload'`,[table]);
        if (column && column.attcompression !== 'l') await client.query(`ALTER TABLE ${table} ALTER COLUMN payload SET COMPRESSION lz4`);
      } catch { /* keep the default */ }
    }
    const { rows } = await client.query('SELECT payload FROM b5_lan_sortie WHERE campaign=$1',[campaign]);
    await backup(true);
    parentPort.postMessage({saved:rows[0]?.payload});
    // Writes are serialised through a queue with latest-wins coalescing for write-behind payloads (sortie-write-queue.mjs).
    const queue = createWriteQueue({
      reply: message=>parentPort.postMessage(message),
      after: ()=>backup(),
      async perform(payload) {
        let sent = false;
        try {
          if (!connected) {
            // Reconnect on demand; the host's backoff spaces the attempts.
            if (!await connect(3)) throw Object.assign(new Error('Campaign lock lost'),{code:'lock'});
          }
          sent = true;
          await client.query(`INSERT INTO b5_lan_sortie (campaign,payload) VALUES ($1,$2)
            ON CONFLICT (campaign) DO UPDATE SET payload=EXCLUDED.payload`,[campaign,payload]);
          return RESULT_SAVED;
        } catch (error) {
          // An error the server or the connect step reported means nothing was written. Anything else (a dropped or timed-out
          // connection mid-write) may have landed: uncertain.
          connected = false;
          return (!sent || typeof error?.code === 'string') ? RESULT_FAILED : RESULT_UNCERTAIN;
        }
      },
    });
    parentPort.on('message',message=>queue.push(message));
  }
} catch {
  parentPort.postMessage({error:'Could not open the PostgreSQL pilot campaign. Check the database service and credentials.'});
  await client?.end().catch(()=>{});
}
