import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chatSend,initialWorld,tickWorld,replyDelay,validateConfig} from '../assets/world.js';
import {clubSettings} from '../assets/club-content.js';
import {playtest} from '../cloud/playtest.js';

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
test('public STUDIO editing does not grant access to TALK logs',async()=>{
 const status=await playtest({PUBLIC_EDITING:'true'},{action:'read',key:'f'.repeat(64)},(_,status)=>status);
 assert.equal(status,403);
});
