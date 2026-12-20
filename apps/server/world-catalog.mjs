import pg from 'pg';
import {randomUUID} from 'node:crypto';

// Catalog entries belong to a server identity. Each campaign row remains
// independently locked by its save worker while its room is registered.
export async function openWorldCatalog(connectionString,serverKey,saves,mainSave){
  const db=new pg.Client({connectionString});
  await db.connect();
  try{
    await db.query(`CREATE TABLE IF NOT EXISTS b5_server_world (
    server_key text NOT NULL, id text NOT NULL, name text NOT NULL,
    campaign text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY(server_key,id), UNIQUE(server_key,name))`);
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['b5-world-catalog:'+serverKey]);
    const existing=await db.query('SELECT id FROM b5_server_world WHERE server_key=$1',[serverKey]);
    if(!existing.rows.length){
      const testCampaign='w-'+randomUUID();
      await db.query('INSERT INTO b5_server_world(server_key,id,name,campaign) VALUES ($1,$2,$3,$4),($1,$5,$6,$7)',
        [serverKey,'main','Main',serverKey,'test','Test',testCampaign]);
      await db.query('INSERT INTO b5_lan_sortie(campaign,payload) VALUES ($1,$2)',[testCampaign,saves.freshWorldSnapshot(true)]);
    }
    await db.query('COMMIT');
  }catch(error){await db.query('ROLLBACK');await db.end();throw error;}
  const entries=new Map();
  try{
    const records=await db.query('SELECT id,name,campaign FROM b5_server_world WHERE server_key=$1 ORDER BY created_at,id',[serverKey]);
    for(const record of records.rows){
      const save=record.id==='main'?mainSave:await saves.openPilotCampaign(record.campaign,connectionString);
      entries.set(record.id,{...record,save,roomName:record.id==='main'?'epsilon':'epsilon-'+record.id});
    }
  }catch(error){await Promise.all([...entries.values()].filter(e=>e.save!==mainSave).map(e=>e.save.close()));await db.end();throw error;}
  let queue=Promise.resolve();
  return {
    entries,
    list(){return [...entries.values()].map(e=>({id:e.id,name:e.name,roomName:e.roomName,
      players:e.room?.clients.length ?? 0,testMode:e.room?.region.testMode===true}));},
    create(name,sourceId,register){
      const task=queue.then(async()=>{
        if(typeof name!=='string'||!name.trim()||name.trim().length>40)throw Error('Enter a world name of 1–40 characters.');
        name=name.normalize('NFC').trim();
        if(entries.size>=16)throw Error('This server supports up to 16 worlds.');
        if([...entries.values()].some(e=>e.name.toLowerCase()===name.toLowerCase()))throw Error('A world already uses this name.');
        const source=sourceId && entries.get(sourceId);
        if(sourceId && !source)throw Error('Choose an existing world to duplicate.');
        const payload=source?source.save.snapshot(source.room.region):saves.freshWorldSnapshot(true);
        // Public pilot selections are scoped to their new world. Persistent seat
        // keys remain stable inside quest references and the copied ledger.
        if(source){payload.testMode=true;payload.memberships={};for(const seat of Object.values(payload.seats))seat.publicHandle=randomUUID();}
        const id=randomUUID(),campaign='w-'+id;
        await db.query('BEGIN');
        try{
          await db.query('INSERT INTO b5_lan_sortie(campaign,payload) VALUES ($1,$2)',[campaign,payload]);
          await db.query('INSERT INTO b5_server_world(server_key,id,name,campaign) VALUES ($1,$2,$3,$4)',[serverKey,id,name,campaign]);
          await db.query('COMMIT');
        }catch(error){await db.query('ROLLBACK');throw error;}
        let entry;
        try{
          entry={id,name,campaign,save:await saves.openPilotCampaign(campaign,connectionString),roomName:'epsilon-'+id};
          await register(entry);entries.set(id,entry);return {id};
        }catch(error){
          await entry?.save.close();
          await db.query('BEGIN');
          try{
            await db.query('DELETE FROM b5_server_world WHERE server_key=$1 AND id=$2',[serverKey,id]);
            await db.query('DELETE FROM b5_lan_sortie WHERE campaign=$1',[campaign]);
            await db.query('COMMIT');
          }catch(cleanup){await db.query('ROLLBACK');console.error('Incomplete world cleanup',id,cleanup.message);}
          throw error;
        }
      });
      queue=task.catch(()=>{});return task;
    },
    async close(){await queue;await db.end();},
  };
}
