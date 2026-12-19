import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {validateConfig,ruleReplies,ruleSchedules} from '../assets/world.js';

const scenario=JSON.parse(readFileSync(new URL('../content/scenario.json',import.meta.url)));

// validateConfig checks references and shapes, but not whether the shipped
// scenario can actually be played through: a rule whose fromStep is never
// reached, a contact nobody invites, or content gated behind a step beyond
// the last rule would all pass validation and silently never appear.
// This walks the same gating rules the engine uses (chatSend fires a rule
// only at an exact fromStep for an unlocked contact; unlockContact needs an
// invite plus step >= unlockStep, unless the invite arrived by DM; social
// rules and item visibility use step >= minStep) and reports what is stranded.
function stranded(c){
  const steps=new Set([0]),contacts=new Set(['haru']),invited=new Set(),dmInvited=new Set();
  const firedRules=new Set(),firedSocial=new Set();
  const maxStep=()=>Math.max(...steps);
  let changed=true;
  while(changed){
    changed=false;
    const add=(set,value)=>{if(!set.has(value)){set.add(value);changed=true;}};
    for(const r of c.socialRules){
      if(firedSocial.has(r.id)||r.minStep>maxStep())continue;
      add(firedSocial,r.id);
      if(r.invite){add(invited,r.invite);if(r.channel==='dm')add(dmInvited,r.invite);}
    }
    for(const contact of c.contacts)
      if(invited.has(contact.id)&&(dmInvited.has(contact.id)||contact.unlockStep<=maxStep()))add(contacts,contact.id);
    for(const r of c.rules){
      if(firedRules.has(r.id)||!contacts.has(r.contact))continue;
      if(!(r.fromSteps||[r.fromStep]).some(s=>steps.has(s)))continue;
      add(firedRules,r.id);add(steps,r.toStep);
      for(const reply of ruleReplies(r))if(reply.invite)add(invited,reply.invite);
      for(const s of ruleSchedules(r)){
        if(s.invite)add(invited,s.invite);
        if(s.advanceStep&&r.toStep<100)add(steps,r.toStep+1);
      }
    }
  }
  const gated=[...c.posts,...c.blogs,...c.news,...c.diary,...c.events,...(c.salonArticles||[]),...(c.salonQuestions||[])]
    .filter(item=>item.publishMode!=='time'&&(item.minStep||0)>maxStep()).map(item=>item.id);
  return {
    maxStep:maxStep(),
    rules:c.rules.filter(r=>!firedRules.has(r.id)).map(r=>r.id),
    contacts:c.contacts.filter(x=>!contacts.has(x.id)).map(x=>x.id),
    socialRules:c.socialRules.filter(r=>!firedSocial.has(r.id)).map(r=>r.id),
    gated,
  };
}

test('shipped scenario validates and every branch is reachable',()=>{
  assert.deepEqual(validateConfig(scenario),[]);
  const s=stranded(scenario);
  assert.deepEqual(s.rules,[],'unreachable rules');
  assert.deepEqual(s.contacts,[],'contacts nobody can unlock');
  assert.deepEqual(s.socialRules,[],'unreachable social rules');
  assert.deepEqual(s.gated,[],'content gated beyond the last reachable step');
});

test('reachability check catches a broken step chain',()=>{
  const broken=structuredClone(scenario);
  broken.rules[1].fromStep=99; // second link of the chain never fires
  const s=stranded(broken);
  assert.ok(s.rules.includes(broken.rules[1].id));
  assert.ok(s.rules.length>1,'later rules strand behind it');
  assert.ok(s.gated.length>0,'late content strands too');
  const uninvited=structuredClone(scenario);
  for(const reply of uninvited.rules[0].replies)delete reply.invite;
  assert.ok(stranded(uninvited).contacts.length>0,'a contact with no invite is reported');
});

test('media referenced by the scenario exists in the repository',()=>{
  const refs=new Set();
  const walk=v=>{
    if(typeof v==='string'){if(/^media\/[a-zA-Z0-9_./-]+$/.test(v)&&!v.includes('..'))refs.add(v);}
    else if(Array.isArray(v))v.forEach(walk);
    else if(v&&typeof v==='object')Object.values(v).forEach(walk);
  };
  walk(scenario);
  assert.ok(refs.size>0);
  for(const ref of refs)assert.ok(existsSync(new URL('../'+ref,import.meta.url)),ref);
});
