import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chatSend,initialWorld,tickWorld,replyDelay,validateConfig} from '../assets/world.js';
import {clubSettings} from '../assets/club-content.js';
import worker from '../cloud/worker.js';

const base=JSON.parse(readFileSync(new URL('../content/scenario.json',import.meta.url)));
test('speed mode skips delayed and chained reservations only after normal replies',()=>{
 const c={...base,rules:[{id:'test',contact:'haru',fromStep:0,toStep:1,keywords:['go'],replies:[{text:'first'}],schedules:[
  {type:'delay',seconds:600,text:'later'},{type:'tomorrow',hour:12,afterDelivery:true,advanceStep:true,text:'last'}
 ]}]};
 const now=Date.now(),due=now+replyDelay('first');
 const start=chatSend(initialWorld(c,now),c,'haru','go',now);
 assert.equal(tickWorld(start,c,due+5000).messages.at(-1).text,'first');
 start.speedMode=true;
 assert.equal(tickWorld(start,c,now).messages.at(-1).text,'go');
 let result=tickWorld(start,c,due);
 for(let i=1;i<=4;i++)result=tickWorld(result,c,due+i*250);
 assert.deepEqual(result.messages.map(m=>m.text),['go','first','later','last']);
 assert.equal(result.step,2);
});
test('preserve legacy accounts and match individual club pages',()=>{
 const common={id:'common',numberKeyword:'',nameKeyword:'',displayNumber:'',displayName:'',pages:{}};
 const legacy={...common,id:undefined,numberKeyword:'A',nameKeyword:'B'};
 const custom={...common,id:'custom',memberNumber:'F123'};
 const c={...base,clubSettings:[common,legacy,custom]};
 assert.equal(clubSettings(c,{adminMode:true}),legacy);
 assert.equal(clubSettings(c,{number:'F123'}),custom);
 assert.equal(clubSettings(c,{adminMode:true,clubId:'custom'}),custom);
 assert.equal(clubSettings(c,{number:'F456'}),common);
 assert.deepEqual(validateConfig(c),[]);
});
test('TALK log visibility follows STUDIO editing access without a separate key',async()=>{
 const read=PUBLIC_EDITING=>worker.fetch(new Request('https://example.org/playtest',{method:'POST',body:JSON.stringify({action:'read'})}),{
   PUBLIC_EDITING,DB:{prepare:()=>({bind:()=>({all:async()=>({results:[{id:1}]})})})}
 });
 assert.equal((await read('false')).status,403);
 const response=await read('true');
 assert.equal(response.status,200);
 assert.deepEqual(await response.json(),{results:[{id:1}]});
});
test('speed settings are per reservation, preserving dependencies and normal mode',()=>{
 const c={...base,rules:[{id:'mix',contact:'haru',fromStep:0,toStep:1,keywords:['go'],replies:[{text:'first'}],schedules:[
  {type:'delay',seconds:600,text:'wait',speedUp:false},
  {type:'delay',seconds:100,text:'dependent',afterPrevious:true},
  {type:'delay',seconds:900,text:'fast',speedUp:true}
 ]}]};
 const now=Date.now();
 const start=chatSend(initialWorld(c,now),c,'haru','go',now);
 const normal=tickWorld(start,c,now+3000);
 assert.equal(tickWorld(normal,c,now+6000).messages.at(-1).text,'first');
 normal.speedMode=true;
 const fast=tickWorld(normal,c,now+6000);
 assert.equal(fast.messages.at(-1).text,'fast');
 assert.equal(tickWorld(fast,c,now+10000).messages.length,3);
 const waited=tickWorld(fast,c,now+610000);
 assert.equal(waited.messages.at(-1).text,'wait');
 assert.equal(tickWorld(waited,c,now+611000).messages.at(-1).text,'dependent');
});
test('read MP3 metadata without decoding the full audio',async()=>{
 const {mp3HeaderDuration}=await import('../assets/audio-assets.js');
 const bytes=new Uint8Array(900);
 for(const at of [0,417])bytes.set([255,251,144,0],at);
 bytes.set([88,105,110,103,0,0,0,1,0,0,7,122],36);
 assert.equal(Math.round(mp3HeaderDuration(bytes)),50);
 assert.equal(mp3HeaderDuration(bytes.slice(0,10)),0);
});
