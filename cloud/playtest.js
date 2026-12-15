import {digest} from '../assets/test-key.js';
export async function playtest(env,data,json){
 const db=env.DB,session='talk';
 const bad=()=>json({error:'記録の形式が正しくありません。'},400);
 const now=Date.now(),cutoff=now-30*86400000;
 const validPlayer=p=>typeof p==='string'&&/^[0-9a-f]{12}$/.test(p);
 if(data?.action==='read'){
   if(typeof data.key!=='string'||!/^[0-9a-f]{64}$/.test(data.key)||await digest(data.key)!==env.PLAY_READER_HASH)
     return json({error:'閲覧キーを確認してください。'},403);
   if(data.player&&!validPlayer(data.player))return bad();
   const before=Number.isSafeInteger(data.before)?data.before:Number.MAX_SAFE_INTEGER;
   const sql='SELECT id,player,contact,step,message,sent FROM play_log WHERE session=? AND sent>? AND id<?'+(data.player?' AND player=?':'')+' ORDER BY id DESC LIMIT 100';
   const {results}=await db.prepare(sql).bind(session,cutoff,before,...(data.player?[data.player]:[])).all();
   return json({results});
 }
 const {player,contact,step,message}=data||{};
 if(data?.action!=='send'||!validPlayer(player)||typeof contact!=='string'||contact.length>150||
   !Number.isInteger(step)||typeof message!=='string'||!message.length||message.length>1000)return bad();
 await db.prepare('INSERT INTO play_log(session,player,contact,step,message,sent) VALUES(?,?,?,?,?,?)')
   .bind(session,player,contact,step,message,now).run();
 return json({ok:true});
}
