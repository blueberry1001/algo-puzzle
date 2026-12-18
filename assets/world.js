import {assetRef} from './media-assets.js';
// Pure, browser-independent scenario engine. All effects are persisted by runtime.js.
import {safeAudio} from './audio-assets.js';
export const WORLD_KEY = 'algo-puzzle:world:v2';
export const CONFIG_KEY = 'algo-puzzle:scenario:v2';
export const randomHandle = () => Array.from(crypto.getRandomValues(new Uint8Array(6 + crypto.getRandomValues(new Uint8Array(1))[0] % 11)), n => 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'[n % 62]).join('');
export const safeImage = v => !v || assetRef(v) || (typeof v==='string' && ((/^media\/[a-zA-Z0-9_./-]+$/.test(v)&&!v.includes('..')) || /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)) && v.length<=450000);
const HOUR = 3600000;
const clone = value => structuredClone(value);
export function initialWorld(config, now = Date.now(), random = Math.random) {
  const world = { version:2, playerHandle:randomHandle(), playerName:'', startedAt:now, step:0, steps:{0:now}, contacts:['haru'], messages:[], scheduled:[], fired:[], randomAt:{}, posts:[], replies:[], dms:[], likes:[], notices:[], read:{}, member:null, signedIn:false, tickets:[], inquiries:[], reservations:[], offset:0 };
  for (const item of allItems(config)) if (item.randomMinutes) {
    const [min,max] = item.randomMinutes;
    world.randomAt[item.id] = now + (min + random() * (max-min)) * 60000;
  }
  return world;
}
export function allItems(c) { return [...c.posts,...c.blogs,...c.news,...c.diary,...(c.salonArticles||[]),...(c.salonQuestions||[]),...c.threads.flatMap(t=>t.comments)]; }
export function itemTime(item, w) {
  if (item.randomMinutes) return w.randomAt[item.id] ?? Infinity;
  const start = item.publishMode!=='time' && item.minStep > 0 ? w.steps[item.minStep] : w.startedAt;
  if (start === undefined) return Infinity;
  return start + (item.delaySeconds ?? (item.delayMinutes || 0)*60)*1000 - (item.ageHours || 0)*HOUR;
}
export function visible(item,w,now=Date.now()+w.offset) { return !(item.deleteAtStep!=null&&(w.step>=item.deleteAtStep||w.fired.includes(`deleted:${item.id}`))) && (item.publishMode==='time'||w.step >= (item.minStep||0)) && itemTime(item,w) <= now; }
export function relativeTime(time, now=Date.now()) {
  const seconds = Math.max(0,Math.floor((now-time)/1000));
  if (seconds < 60) return 'たった今';
  if (seconds < 3600) return `${Math.floor(seconds/60)}分前`;
  if (seconds < 86400) return `${Math.floor(seconds/3600)}時間前`;
  if (seconds < 2592000) return `${Math.floor(seconds/86400)}日前`;
  if (seconds < 31536000) return `${Math.floor(seconds/2592000)}カ月前`;
  return `${Math.floor(seconds/31536000)}年前`;
}
export function tomorrowJstHour(now,hour) {
 const d=new Date(now+9*HOUR);return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+1,hour)-9*HOUR;
}
export function nextJstHour(now, hour) {
  const d = new Date(now + 9*HOUR);
  let due = Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate(),hour)-9*HOUR;
  if (due <= now) due += 24*HOUR;
  return due;
}
export const imagesOf=item=>item.images??(item.image?[item.image]:[]);
function timedText(item,at){
 const range=item.textWindow;
 if(!range)return item.text;
 const hour=new Date(at+9*HOUR).getUTCHours();
 const inside=range.start<range.end?hour>=range.start&&hour<range.end:hour>=range.start||hour<range.end;
 return inside?range.text:item.text;
}
export function scheduleDue(s,origin){
 const h=new Date(origin+9*HOUR).getUTCHours(),v=s.timeWindow;
 const match=v&&(v.startHour===v.endHour|| (v.startHour<v.endHour?h>=v.startHour&&h<v.endHour:h>=v.startHour||h<v.endHour));
 const choice=match?v:s;
 return choice.type==='delay'?origin+(choice.seconds??choice.minutes*60)*1000:choice.type==='tomorrow'?tomorrowJstHour(origin,choice.hour):nextJstHour(origin,choice.hour);
}
function addNotice(w,id,title,text,route,at) {
  if (w.notices.some(n=>n.id===id)) return;
  w.notices.unshift({id,title,text,route,at}); w.notices=w.notices.slice(0,100);
}
// Legacy keyword/reply fields remain readable for existing shared scenario files.
export const ruleKeywords = r => r.keywords ?? [r.keyword];
export const ruleSchedules = r => r.schedules ?? (r.schedule ? [r.schedule] : []);
export const replyAudios = r => r.audios ?? (r.audio ? [r.audio] : []);
export const ruleReplies = r => r.replies ?? [{text:r.reply,image:r.image,invite:r.invite}];
let replySegmenter;
const replyDelayCache=new Map();let cachedReplyCharacters=0;
export function replyDelay(text) {
  if(replyDelayCache.has(text))return replyDelayCache.get(text);
  if(typeof Intl.Segmenter==='function')replySegmenter ||= new Intl.Segmenter('ja',{granularity:'grapheme'});
  const characters=replySegmenter?replySegmenter.segment(text):text;
  let length=0;for(const character of characters)length++;
  const delay=1000+length*100;replyDelayCache.set(text,delay);cachedReplyCharacters+=text.length;
  while(replyDelayCache.size>256||cachedReplyCharacters>100000){const oldest=replyDelayCache.keys().next().value;cachedReplyCharacters-=oldest.length;replyDelayCache.delete(oldest);}
  return delay;
}
export function matchesRule(r, text, sharedAccount) {
  const mode=r.matchMode||'exact';
  if(mode==='sharedAccount')return !!sharedAccount&&r.sharedAccount===sharedAccount;
  if(mode==='groups')return [r.keywords,r.keywordsB].every(group=>group?.some(k=>text.includes(k.trim())))&&!(r.excludeKeywords||[]).some(k=>text.includes(k.trim()));
  if((r.excludeKeywords||[]).some(k=>text.includes(k.trim())))return false;
  if(mode==='allContains')return ruleKeywords(r).every(k=>text.includes(k.trim()));
  if(mode==='notContains')return !ruleKeywords(r).some(k=>text.includes(k.trim()));
  return ['any','fallback','sharedAccount'].includes(mode) || ruleKeywords(r).some(k=>mode==='contains'?text.includes(k.trim()):text===k.trim());
}
export function pendingTyping(w,now=Date.now()+(w.offset||0)) {return w.scheduled.find(t=>!t.bodyAfter&&!w.fired.includes(t.id)&&(t.kind==='reply'||now>=t.at-replyDelay(t.text)));}
export function chatBusy(w,now) { return !!pendingTyping(w,now); }
function expedited(w,task){
  return w.speedMode===true && task.speedUp!==false && !task.waitingFor && !task.bodyAfter && (!task.speedAfter||w.fired.includes(task.speedAfter)||!w.scheduled.some(t=>t.id===task.speedAfter)) && task.id.startsWith('scheduled:') &&
    !w.scheduled.some(t=>t.kind==='reply'&&!w.fired.includes(t.id));
}
export function hasDueDelivery(w,now) {
  if(w.shopPending?.some(t=>t.at<=now))return true;
  if (w.pendingDms?.some(t=>t.at<=now)) return true;
  const fired=new Set(w.fired),heads=new Map(),last=new Map();
  for (const m of w.messages) if (m.role==='received') last.set(m.contact,m.at);
  for (const task of w.scheduled) if (!task.waitingFor&&!task.bodyAfter&&!fired.has(task.id)&&(!heads.has(task.contact)||task.at<heads.get(task.contact).at)) heads.set(task.contact,task);
  if(w.speedMode&&w.scheduled.some(t=>!fired.has(t.id)&&expedited(w,t)))return true;
  return [...heads.values()].some(task=>Math.max(task.at,last.has(task.contact)?last.get(task.contact)+replyDelay(task.text):task.at)<=now);
}
export function tickWorld(world,c,now) {
  return advanceDraft(clone(world),c,now);
}

// The caller owns this draft. Advance it without copying media and history again.
export function advanceDraft(w,c,now) {
  // Older versions could copy the pending parent's sentinel onto an independent
  // reservation without recording a dependency. Recover the original keyword time
  // from the first reply in the same rule execution whenever it is still available.
  for(const task of w.scheduled){
    if(task.at<Number.MAX_SAFE_INTEGER||task.waitingFor)continue;
    const match=/^scheduled:(.+):part(\d+)(:.*)?$/.exec(task.id);
    if(!match)continue;
    const rule=c.rules.find(r=>r.id===match[1]);
    const settings=rule&&ruleSchedules(rule)[Number(match[2])];
    if(!settings||settings.afterPrevious||settings.afterDelivery)continue;
    const first=w.scheduled.find(t=>t.id===`reply:${rule.id}:0${match[3]||''}`);
    task.at=scheduleDue(settings,first?first.at-replyDelay(first.text):now);
  }
  // Older saves can have thousands of delivery markers from tasks already retired.
  if(w.fired.length>4000){
    const active=new Set(w.scheduled.flatMap(task=>[task.id,'typing:'+task.id]));
    w.fired=w.fired.filter(id=>!/^(?:typing:)?(?:reply|scheduled):/.test(id)||active.has(id));
  }
  if(w.shopPending?.length){
    const due=w.shopPending.filter(m=>m.at<=now);
    (w.shopChats||=[]).push(...due);
    w.shopChats=w.shopChats.slice(-500);
    w.shopPending=w.shopPending.filter(m=>m.at>now);
  }
  w.pendingDms ||= [];
  for(const task of w.pendingDms.filter(t=>t.at<=now)) {
    w.dms.push({...task,at:now});
    addNotice(w,task.id,c.accounts.find(a=>a.id===task.account)?.name||'murmur',task.text,`sns/?view=dm&account=${task.target}`,now);
  }
  w.pendingDms=w.pendingDms.filter(t=>t.at>now);
  w.dms=w.dms.slice(-500);
  for(const p of c.posts)if(p.deleteAtStep!=null&&w.step>=p.deleteAtStep&&!w.fired.includes(`deleted:${p.id}`))w.fired.push(`deleted:${p.id}`);
  for(const t of w.scheduled)if(!t.waitingFor&&!t.bodyAfter&&!w.fired.includes(t.id)&&now>=t.at-replyDelay(t.text)&&!w.fired.includes(`typing:${t.id}`))w.fired.push(`typing:${t.id}`);
  const visited=new Set();
  for(const task of [...w.scheduled].sort((a,b)=>a.at-b.at)) if(!task.bodyAfter&&!w.fired.includes(task.id)&&!visited.has(task.contact)) {
    const last=w.messages.filter(m=>m.contact===task.contact&&m.role==='received').at(-1);
    // Use actual delivery times: overdue replies must not arrive in a burst on reopening.
    const due=Math.max(task.at,last?last.at+replyDelay(task.text):task.at);
    if(task.waitingFor||(due>now&&!expedited(w,task))){
      if(!w.speedMode)visited.add(task.contact);
      continue;
    }
    visited.add(task.contact);
    w.messages.push({id:task.id,contact:task.contact,role:'received',text:task.text,image:task.image,images:task.images,audio:task.audio,audios:task.audios,videos:task.videos,invite:task.invite,at:now});
    if(!w.contacts.includes(task.contact))w.contacts.push(task.contact);
    if(task.advanceStep&&w.step<100){w.step++;w.steps[w.step]=now;}
    w.fired.push(task.id);
    for(const next of w.scheduled)if(next.bodyAfter===task.id){next.text=timedText(next.bodyOptions,now);delete next.bodyAfter;delete next.bodyOptions;}
    for(const next of w.scheduled)if(next.waitingFor===task.id){next.at=scheduleDue(next.timing,now);delete next.waitingFor;delete next.timing;}
    addNotice(w,task.id,c.contacts.find(x=>x.id===task.contact)?.name||'TALK',task.text,`?contact=${task.contact}`,now);
  }
  for(const p of c.posts) if(p.account==='mio'&&!c.accounts.find(a=>a.id===p.account)?.searchOnly&&visible(p,w,now)&&!w.fired.includes(p.id)) {
    w.fired.push(p.id);
    if(itemTime(p,w)>=w.startedAt&&(!p.text.includes('{{date}}')||w.snsFirstOpenedAt!==undefined)) addNotice(w,p.id,'星宮 澪が投稿しました',socialText(p,w),'sns/',itemTime(p,w));
  }
  // Persist publication markers for every timed surface, so open tabs rerender once.
  for(const item of allItems(c)) if(visible(item,w,now)&&!w.fired.includes(`published:${item.id}`))w.fired.push(`published:${item.id}`);
  w.messages=w.messages.slice(-500);
  return w;
}
export function chatSend(world,c,contact,text,now,sharedAccount) {
  text=text.trim().slice(0,1000);
  if(!text||!world.contacts.includes(contact)) return world;
  const w=tickWorld(world,c,now);
  if(chatBusy(w,now))return w;
  // Completed deliveries already live in the conversation history.
  const done=new Set(w.fired);
  const completed=w.scheduled.filter(task=>done.has(task.id));
  const retired=new Set(completed.flatMap(task=>[task.id,'typing:'+task.id]));
  w.scheduled=w.scheduled.filter(task=>!done.has(task.id));
  w.fired=w.fired.filter(id=>!retired.has(id));
  w.messages.push({id:`sent-${now}-${w.messages.length}`,contact,role:'sent',text,at:now,...(sharedAccount?{sharedAccount}:{})});
  const candidates=c.rules.filter(r=>r.contact===contact&&(r.fromSteps||[r.fromStep]).includes(w.step));
  const rank={sharedAccount:-1,groups:0,exact:0,allContains:1,contains:2,notContains:3,any:4,fallback:5};
  const rule=candidates.sort((a,b)=>rank[a.matchMode||'exact']-rank[b.matchMode||'exact']).find(r=>matchesRule(r,text,sharedAccount));
  if(!rule) return w;
  const repeat=w.scheduled.filter(t=>t.kind==='reply'&&t.id.startsWith(`reply:${rule.id}:`)).length;
  const suffix=repeat||w.fired.includes(`rule:${rule.id}`)?`:${crypto.randomUUID()}`:'';
  if(!w.fired.includes(`rule:${rule.id}`))w.fired.push(`rule:${rule.id}`);
  if(w.step!==rule.toStep){w.step=rule.toStep;w.steps[w.step]=now;}
  let at=now;
  ruleReplies(rule).forEach((reply,i)=>{const body=timedText(reply,now);at+=replyDelay(body);w.scheduled.push({id:`reply:${rule.id}:${i}${suffix}`,kind:'reply',contact,...reply,text:body,at});});
  enqueueReservations(w,rule,contact,now,at,suffix);
  return advanceDraft(w,c,now);
}
function enqueueReservations(world,rule,contact,sentAt,lastReplyAt,suffix){
  let previous;
  for(const [index,settings] of ruleSchedules(rule).entries()){
    const recipient=settings.contact||contact;
    const followsPlan=Boolean(previous&&settings.afterPrevious);
    const waitsForDelivery=Boolean(previous&&(settings.afterDelivery||(followsPlan&&previous.waitingFor)));
    const origin=followsPlan?previous.at:sentAt;
    // Independent reservations must never inherit an unresolved delivery time.
    const previousDue=previous&&!previous.waitingFor?previous.at:lastReplyAt;
    const earliest=recipient!==contact&&!followsPlan?sentAt:previousDue;
    const body=timedText(settings,sentAt);
    const padding=settings.contact||settings.type==='tomorrow'?0:replyDelay(body);
    const task={
      id:`scheduled:${rule.id}${index?':part'+index:''}${suffix}`,
      contact:recipient,text:body,image:settings.image,images:settings.images,
      videos:settings.videos,audios:replyAudios(settings),advanceStep:settings.advanceStep,speedUp:settings.speedUp,
      at:waitsForDelivery?Number.MAX_SAFE_INTEGER:Math.max(earliest,scheduleDue(settings,origin))+padding
    };
    if(followsPlan&&!waitsForDelivery)task.speedAfter=previous.id;
    if(waitsForDelivery){
      task.waitingFor=previous.id;
      const {type,seconds,minutes,hour,timeWindow}=settings;
      task.timing={type,seconds,minutes,hour,timeWindow};
    }
    if(previous&&settings.textWindow?.clock==='delivery'){
      task.bodyAfter=previous.id;
      task.bodyOptions={text:settings.text,textWindow:settings.textWindow};
    }
    world.scheduled.push(task);
    previous=task;
  }
}
export function unlockContact(world,c,id) {
  const contact=c.contacts.find(x=>x.id===id);
  if(!contact||(world.step<contact.unlockStep&&!world.dms.some(m=>m.account!=='player'&&m.invite===id))) return world;
  const w=clone(world);if(!w.contacts.includes(id))w.contacts.push(id);return w;
}
export function socialSend(world,c,channel,text,target,now) {
  text=text.trim().slice(0,1000); if(!text)return world;
  if(channel==='dm'&&!c.accounts.some(a=>a.id===target))return world;
  if(channel==='reply'&&!socialPostAvailable(target,c,world,now))return world;
  const w=clone(world),id=`user-${now}-${w.posts.length+w.replies.length+w.dms.length}`;
  const record={id,text,at:now,account:'player',target};
  if(channel==='post')w.posts.unshift(record);
  if(channel==='reply')w.replies.push(record);
  if(channel==='dm')w.dms.push(record);
  const rules=c.socialRules.filter(r=>r.channel===channel&&w.step>=r.minStep&&text.includes(r.keyword)&&(channel!=='dm'||r.account===target)&&(channel!=='reply'||!r.targetPost||r.targetPost===target));
  for(const r of rules){const response={id:`${id}:${r.id}`,text:r.reply,invite:r.invite||'',at:channel==='dm'?now+10000:now,account:r.account,target:channel==='dm'?target:id};if(channel==='dm'){(w.pendingDms ||= []).push(response);continue;}else w.replies.push(response);if(c.accounts.find(a=>a.id===r.account)?.searchOnly)continue;addNotice(w,response.id,c.accounts.find(a=>a.id===r.account).name,r.reply,channel==='dm'?`sns/?view=dm&account=${target}`:`sns/?view=post&id=${channel==='post'?id:target}`,now);}
  w.posts=w.posts.slice(0,200);w.replies=w.replies.slice(-500);w.dms=w.dms.slice(-500);return w;
}
export function migrateLegacy(old,c,now) {
  const w=initialWorld(c,now);
  if(old?.version!==1||![0,1,2].includes(old.step))return w;
  w.step=old.step;
  for(let i=1;i<=w.step;i++)w.steps[i]=Number.isFinite(old.unlockedAt?.[i-1])?old.unlockedAt[i-1]:now;
  w.messages=(old.messages||[]).filter(m=>['sent','received'].includes(m.role)&&typeof m.text==='string'&&Number.isFinite(m.at)).slice(-200).map((m,i)=>({...m,id:`legacy-${i}`,contact:'haru'}));
  for(const r of c.rules)if(r.toStep<=w.step){
    w.fired.push(`rule:${r.id}`);
    ruleReplies(r).forEach((reply,i)=>{if(reply.invite)w.messages.push({id:`migration:${r.id}:${i}`,contact:r.contact,role:'received',...reply,at:w.steps[r.toStep]});});
    if(r.schedule){const s=r.schedule,at=w.steps[r.toStep];w.scheduled.push({id:`scheduled:${r.id}`,contact:r.contact,text:s.text,at:s.type==='delay'?at+(s.seconds??s.minutes*60)*1000:nextJstHour(at,s.hour)});}
  }
  return w;
}
export function normalizeHandles(c){
 const seen=new Set();for(const a of c.accounts||[]){if(!a||typeof a!=='object')continue;if(!/^[A-Za-z0-9_]{6,16}$/.test(a.handle)||seen.has(a.handle.toLowerCase()))a.handle=randomHandle();seen.add(a.handle.toLowerCase());}return c;
}
export function validateConfig(c) {
  const errors=[]; const err=s=>errors.push(s);
  if(!c||c.version!==2)return ['version は 2 にしてください。'];
  for(const key of ['contacts','rules','accounts','posts','socialRules','threads','blogs','news','diary','events','gallery'])if(!Array.isArray(c[key]))err(`${key} は配列が必要です。`);
  if(errors.length)return errors;
  for(const key of ['salonArticles','salonQuestions'])if(c[key]!==undefined&&(!Array.isArray(c[key])||c[key].some(v=>!v||typeof v.id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(v.id)||typeof v.title!=='string'||typeof v.text!=='string'||v.title.length>20000||v.text.length>20000)))err('サロンの記事・質問の形式が不正です。');
  if(errors.length)return errors;
  const ids=new Set();
  for(const group of ['contacts','rules','accounts','posts','socialRules','threads','blogs','news','diary','events']){
    const seen=new Set();for(const x of c[group]){if(!x||typeof x.id!=='string'||!/^[a-zA-Z0-9_-]+$/.test(x.id)||seen.has(x.id))err(`${group}: IDが不正または重複しています。`);seen.add(x?.id);}
  }
  if(errors.length)return errors;
  if(!c.contacts.some(x=>x.id==='haru'))err('最初の連絡先 haru が必要です。');
  const text=(v,label)=>{if(typeof v!=='string'||v.length>20000)err(`${label}: 文字列が必要です（20,000文字以内）。`);};
  const step=(v,label)=>{if(!Number.isInteger(v)||v<0||v>100)err(`${label}: 段階は0〜100の整数です。`);};
  const asset=(v)=>{if(v!==undefined&&v!==''&&(!safeImage(v)))err('画像・音声は media/ 内の相対パスを指定してください。');};
  const audio=(v)=>{if(v!==undefined&&v!==''&&!safeAudio(v))err('音声を添付するか、media/ 内の音声パスを指定してください。');};
  if(['blogs','news','diary'].some(key=>c[key].length===0))err('会話・投稿・ブログ・お知らせ・日記には最低1件必要です。');
  for(const r of c.rules){
    const mode=r.matchMode||'exact';
    if(!['exact','contains','allContains','notContains','any','fallback','groups','sharedAccount'].includes(mode))err('一致方法が不正です。');
    const keys=ruleKeywords(r);
    if(!Array.isArray(keys)|| (!['any','fallback','sharedAccount'].includes(mode)&&!keys.length))err('キーワードを1つ以上指定してください。');
    else if(!['any','fallback','sharedAccount'].includes(mode))for(const k of keys){text(k,'キーワード');if(typeof k!=='string'||!k.trim())err('キーワードは空にできません。');}
    if(r.excludeKeywords!==undefined&&(!Array.isArray(r.excludeKeywords)||!r.excludeKeywords.every(k=>typeof k==='string'&&k.trim()&&k.length<=1000)))err('除外キーワードが不正です。');
    if(mode==='groups'&&(!Array.isArray(r.keywordsB)||!r.keywordsB.length||!r.keywordsB.every(k=>typeof k==='string'&&k.trim()&&k.length<=1000)))err('キーワード群Bを入力してください。');
    if(mode==='sharedAccount'&&!c.accounts.some(a=>a.id===r.sharedAccount))err('共有対象のアカウントを選択してください。');
    const replies=ruleReplies(r);
    if(!Array.isArray(replies)||!replies.length||replies.length>50)err('返信は1〜50通で指定してください。');
    else for(const reply of replies){if(!reply||typeof reply!=='object'){err('返信の形式が不正です。');continue;}text(reply.text,'返信');asset(reply.image);audio(reply.audio);if(reply.audios!==undefined){if(!Array.isArray(reply.audios)||reply.audios.length>20)err('音声は20件までです。');else reply.audios.forEach(audio);}if(typeof reply.text==='string'&&!reply.text.trim()&&!reply.image&&!reply.images?.length&&!reply.audio&&!reply.audios?.length&&!reply.videos?.length&&!reply.invite)err('空の返信は送信できません。');if(reply.invite&&!c.contacts.some(a=>a.id===reply.invite))err('招待先が存在しません。');}
    // Also reject unsafe legacy fields, even when the new fields take precedence.
    asset(r.image);
    if(r.fromSteps!==undefined){if(!Array.isArray(r.fromSteps)||!r.fromSteps.length)err('必要な段階を指定してください。');else r.fromSteps.forEach(v=>step(v,r.id));}step(r.fromStep,r.id);step(r.toStep,r.id);if(r.name!==undefined)text(r.name,'ルール名');
    if(!c.contacts.some(a=>a.id===r.contact))err(`${r.id}: 連絡先が存在しません。`);
    if(r.schedules!==undefined&&(!Array.isArray(r.schedules)||r.schedules.length>30)){err('予約返信は30件までです。');continue;}
    for(const schedule of ruleSchedules(r)){if(!schedule||typeof schedule!=='object'){err('予約返信の形式が不正です。');continue;}if(schedule.timeWindow){const v=schedule.timeWindow;if(![v.startHour,v.endHour].every(h=>Number.isInteger(h)&&h>=0&&h<=23)||!['delay','daily','tomorrow'].includes(v.type)||(v.type==='delay'?(!Number.isFinite(v.seconds)||v.seconds<0):(!Number.isInteger(v.hour)||v.hour<0||v.hour>23)))err('時間帯ごとの予約設定が不正です。');}audio(schedule.audio);if(schedule.audios!==undefined){if(!Array.isArray(schedule.audios)||schedule.audios.length>20)err('音声は20件までです。');else schedule.audios.forEach(audio);}if(schedule.contact&&!c.contacts.some(a=>a.id===schedule.contact))err('予約返信の連絡先が存在しません。');for(const k of ['advanceStep','afterPrevious','speedUp'])if(schedule[k]!==undefined&&typeof schedule[k]!=='boolean')err('予約返信の設定が不正です。');text(schedule.text,'予約返信');if(!['delay','daily','tomorrow'].includes(schedule.type))err('予約の種類が不正です。');if(schedule.type==='delay'&&(!Number.isFinite(schedule.seconds??schedule.minutes*60)||(schedule.seconds??schedule.minutes*60)<0))err('遅延時間は0以上です。');if(['daily','tomorrow'].includes(schedule.type)&&(!Number.isInteger(schedule.hour)||schedule.hour<0||schedule.hour>23))err('時刻は0〜23です。');}
  }
  for(const a of c.contacts){text(a.name,'連絡先名');text(a.initial,'頭文字');step(a.unlockStep,a.id);if(!Array.isArray(a.intro)||!a.intro.every(x=>typeof x==='string'))err('初期メッセージが不正です。');}
  for(const item of [...c.accounts,...c.posts]){for(const key of ['tags','searchKeywords'])if(item[key]!==undefined&&(!Array.isArray(item[key])||item[key].length>(key==='searchKeywords'?2:50)||!item[key].every(v=>typeof v==='string'&&v.trim()&&v.length<=100)))err('管理タグ・検索キーワードが不正です。');}
  for(const a of c.contacts)if(!safeImage(a.icon))err('連絡先画像が不正です。');
  for(const item of [...c.posts,...c.rules.flatMap(r=>[...ruleReplies(r),...ruleSchedules(r)])]){if(!item)continue;
    if(item.images!==undefined&&(!Array.isArray(item.images)||item.images.length>20||!item.images.every(v=>typeof v==='string'&&v&&safeImage(v))))err('画像は20件まで添付できます。');
    if(item.textWindow){const v=item.textWindow;if(!['keyword','delivery'].includes(v.clock)||![v.start,v.end].every(n=>Number.isInteger(n)&&n>=0&&n<=23)||typeof v.text!=='string'||!v.text.trim()||v.text.length>20000)err('時間帯別の本文と時刻を確認してください。');}
    if(item.videos!==undefined&&(!Array.isArray(item.videos)||item.videos.length>20||!item.videos.every(v=>assetRef(v)&&/\.(mp4|webm)$/.test(v))))err('動画はMP4・WebMを20件まで添付できます。');if(item.audios!==undefined&&(!Array.isArray(item.audios)||item.audios.length>20||!item.audios.every(safeAudio)))err('音声の添付が不正です。');}
  if(c.clubSettings!==undefined){if(!Array.isArray(c.clubSettings)||!c.clubSettings.length)err('会員ページ設定が不正です。');else for(const settings of c.clubSettings){
 if(settings?.plan!==undefined&&!['Free','Standard','Premium'].includes(settings.plan))err('加入プランが不正です。');
 if(settings?.memberNumber&&c.clubSettings.some(a=>a!==settings&&a.memberNumber===settings.memberNumber))err('通常ログインの会員番号が重複しています。');
 if(settings?.numberKeyword&&settings.nameKeyword&&c.clubSettings.some(a=>a!==settings&&a.numberKeyword===settings.numberKeyword&&a.nameKeyword===settings.nameKeyword))err('ログイン用の会員番号と氏名が重複しています。');
 for(const key of ['numberKeyword','nameKeyword','displayNumber','displayName'])text(settings?.[key],key);if(!settings?.pages||typeof settings.pages!=='object')err('会員ページ本文が不正です。');else for(const page of Object.values(settings.pages)){if(page?.hidden!==undefined&&typeof page.hidden!=='boolean')err('会員ページの表示設定が不正です。');text(page?.title,'会員ページ見出し');text(page?.text,'会員ページ本文');}}}
  const handles=new Set();
  for(const a of c.accounts){if(a.searchOnly!==undefined&&typeof a.searchOnly!=='boolean')err('検索限定の設定が不正です。');if(!/^[A-Za-z0-9_]{6,16}$/.test(a.handle)||handles.has(String(a.handle).toLowerCase()))err('SNSのIDは重複しない英数字・_の6〜16文字です。');handles.add(String(a.handle).toLowerCase());if(a.id==='player')err('playerはプレイヤー専用IDです。');text(a.name,'アカウント名');text(a.handle,'ハンドル');text(a.bio,'自己紹介');text(a.initial,'頭文字');if(!safeImage(a.icon)||!safeImage(a.header))err('アカウント画像はmedia/内のパスまたは450KB以内のPNG・JPEG・WebPです。');}
  for(const t of c.threads){text(t.title,'スレッド名');if(!Array.isArray(t.comments)){err('comments は配列です。');continue;}for(const m of t.comments){if(!m||typeof m!=='object'){err('コメントの形式が不正です。');continue;}text(m.text,'コメント');text(m.uid,'ID');text(m.name,'投稿者');}}
  for(const p of c.posts){text(p.text,'投稿');if(p.dateDaysAgo!==undefined&&(!Number.isInteger(p.dateDaysAgo)||p.dateDaysAgo<0||p.dateDaysAgo>36500))err('投稿の日付は0〜36500日前の整数で指定してください。');if(p.quotePost&&!c.posts.some(q=>q.id===p.quotePost&&q.id!==p.id&&!q.replyTo))err('引用元の投稿が不正です。');if(p.replyTo&&!c.posts.some(parent=>parent.id===p.replyTo&&parent.id!==p.id))err('返信先が存在しません。');if(p.replyTo){const visited=new Set([p.id]);let parent=p.replyTo;while(parent){if(visited.has(parent)){err('返信先が循環しています。');break;}visited.add(parent);parent=c.posts.find(x=>x.id===parent)?.replyTo;}}for(const k of ['initialOrder','homePosition'])if(p[k]!=null&&(!Number.isInteger(p[k])||p[k]<1||p[k]>(k==='homePosition'?10:10000)))err('表示順が不正です。');if(p.homeSteps!==undefined){if(!Array.isArray(p.homeSteps))err('固定する段階が不正です。');else p.homeSteps.forEach(v=>step(v,p.id));}if(p.deleteAtStep!=null)step(p.deleteAtStep,p.id);if(!c.accounts.some(a=>a.id===p.account))err('投稿アカウントが存在しません。');}
  for(let stage=0;stage<=100;stage++){const pins=c.posts.filter(p=>Array.isArray(p.homeSteps)&&p.homeSteps.includes(stage));const positions=pins.map(p=>p.homePosition);if(pins.some(p=>p.replyTo||!p.homePosition)||new Set(positions).size!==positions.length)err(`段階${stage}の固定位置が重複しているか、返信を固定しています。`);}
  if(c.shopRules!==undefined){if(!Array.isArray(c.shopRules)||c.shopRules.length>200)err('出品者の返信設定が不正です。');else {const ids=new Set();for(const r of c.shopRules){if(!r||typeof r.id!=='string'||ids.has(r.id)||!['all','goods','charm'].includes(r.product)||!['exact','contains','any'].includes(r.matchMode)||!Array.isArray(r.keywords)||!r.keywords.every(k=>typeof k==='string'&&k.trim())||(r.matchMode!=='any'&&!r.keywords.length)){err('出品者の返信設定が不正です。');continue;}ids.add(r.id);text(r.reply,'出品者の返信');}}}
  for(const b of c.blogs){text(b.title,'ブログタイトル');text(b.body,'ブログ本文');text(b.excerpt,'ブログ概要');}
  for(const b of [...c.news,...c.diary]){text(b.title,'記事タイトル');text(b.text,'記事本文');}
  for(const r of c.socialRules){if(!['post','reply','dm'].includes(r.channel))err('SNS返信先が不正です。');text(r.keyword,'SNSキーワード');text(r.reply,'SNS返信');if((typeof r.keyword!=='string'||!r.keyword.trim()))err('SNSキーワードは空にできません。');if(!c.accounts.some(a=>a.id===r.account))err('SNS返信アカウントが存在しません。');if(r.invite&&!c.contacts.some(a=>a.id===r.invite))err('DMの招待先が存在しません。');step(r.minStep,r.id);if(r.targetPost&&!c.posts.some(p=>p.id===r.targetPost))err('返信対象ポストが存在しません。');}
  if(errors.length)return errors;
  for(const item of allItems(c)){if(ids.has(item.id))err(`公開記事IDが重複: ${item.id}`);ids.add(item.id);step(item.minStep,item.id);if(item.publishMode&&!['time','progress'].includes(item.publishMode))err('公開方法が不正です。');asset(item.image);if(item.delaySeconds!==undefined&&(!Number.isFinite(item.delaySeconds)||item.delaySeconds<0))err('公開までの秒数は0以上です。');if(item.ageHours!==undefined&&(!Number.isFinite(item.ageHours)||item.ageHours<0))err('ageHoursは0以上です。');if(item.delayMinutes!==undefined&&(!Number.isFinite(item.delayMinutes)||item.delayMinutes<0))err('delayMinutesは0以上です。');if(item.randomMinutes&&(!Array.isArray(item.randomMinutes)||item.randomMinutes.length!==2||!item.randomMinutes.every(Number.isFinite)||item.randomMinutes[0]<0||item.randomMinutes[1]<item.randomMinutes[0]))err('randomMinutes は [最短分, 最長分] です。');}
  if(!c.management||typeof c.management.password!=='string'||!c.management.password||!Array.isArray(c.management.members))err('管理画面の設定が不正です。');
  if(!c.recorder||!c.recorder.serial||!c.recorder.password||!Array.isArray(c.recorder.tracks))err('音声サイトの設定が不正です。');else for(const t of c.recorder.tracks)asset(t?.file);
  if(!c.venue||!Array.isArray(c.venue.closedWeekdays)||!Array.isArray(c.venue.reservedDays))err('施設設定が不正です。');
  if(errors.length)return errors;
  for(const e of c.events){for(const k of ['title','place','time','description'])text(e[k],k);step(e.minStep,e.id);if(!Number.isFinite(e.daysFromStart)||!Number.isFinite(e.price)||e.price<0)err('イベント日程・価格が不正です。');}
  for(const g of c.gallery){if(!g){err('写真設定が不正です。');continue;}asset(g.image);text(g.title,'写真タイトル');}
  if(c.management){text(c.management.recovery,'復旧ヒント');for(const m of c.management.members||[]){if(!m){err('会員設定が不正です。');continue;}for(const k of ['number','name','birth','gender','joined','plan'])text(m[k],k);for(const k of ['past','future'])if(!Array.isArray(m[k])||!m[k].every(x=>typeof x==='string'))err('イベント履歴が不正です。');if(!Array.isArray(m.gifts))err('ギフト履歴が不正です。');else for(const g of m.gifts){if(!g||typeof g.name!=='string'||typeof g.date!=='string'||!Number.isFinite(g.price))err('ギフトの形式が不正です。');}}}
  if(c.recorder){asset(c.recorder.profileAudio);text(c.recorder.serial,'シリアル');text(c.recorder.password,'音声パスワード');text(c.recorder.description,'製品説明');for(const t of c.recorder.tracks||[])for(const k of ['id','title','date','transcript'])text(t?.[k],k);}
  if(c.venue){for(const k of ['name','address','description'])text(c.venue[k],k);if(!Number.isFinite(c.venue.hourlyPrice)||c.venue.hourlyPrice<0||!Number.isInteger(c.venue.capacity)||c.venue.capacity<1||c.venue.capacity>20)err('施設料金・定員が不正です。');}
  return errors;
}
export function validateWorld(w) {
  if(!w||w.version!==2||!Number.isFinite(w.startedAt)||Math.abs(w.startedAt)>8e15||!Number.isInteger(w.step)||w.step<0||w.step>100||!Number.isFinite(w.offset)||Math.abs(w.offset)>31536000000)return false;
  for(const k of ['contacts','messages','scheduled','fired','posts','replies','dms','likes','notices','tickets','inquiries','reservations'])if(!Array.isArray(w[k])||w[k].length>5000)return false;
  if(!w.steps||typeof w.steps!=='object'||!Object.values(w.steps).every(Number.isFinite)||!w.randomAt||!Object.values(w.randomAt).every(Number.isFinite)||!w.read||typeof w.read!=='object')return false;
  if(w.pendingDms!==undefined&&(!Array.isArray(w.pendingDms)||w.pendingDms.length>5000||!w.pendingDms.every(m=>m&&typeof m.id==='string'&&typeof m.text==='string'&&typeof m.account==='string'&&typeof m.target==='string'&&Number.isFinite(m.at)&&(!m.invite||typeof m.invite==='string'))))return false;
  if(w.playerName!==undefined&&(typeof w.playerName!=='string'||w.playerName.length>40))return false;
  if(w.shopPurchasedAt!==undefined&&(!Number.isFinite(w.shopPurchasedAt)||Math.abs(w.shopPurchasedAt)>8e15))return false;
  if(w.snsFirstOpenedAt!==undefined&&(!Number.isFinite(w.snsFirstOpenedAt)||Math.abs(w.snsFirstOpenedAt)>8e15))return false;
  if(!w.contacts.every(x=>typeof x==='string')||!w.fired.every(x=>typeof x==='string'))return false;
  for(const k of ['messages','posts','replies','dms'])if(!w[k].every(m=>m&&typeof m.text==='string'&&m.text.length<=20000&&Number.isFinite(m.at)&&Math.abs(m.at)<8e15))return false;
  if(!w.scheduled.every(m=>m&&typeof m.id==='string'&&typeof m.contact==='string'&&typeof m.text==='string'&&Number.isFinite(m.at)&&(!m.image||safeImage(m.image))&&(!m.invite||typeof m.invite==='string')&&(!m.kind||m.kind==='reply')))return false;
  if(w.salonMember!=null&&(typeof w.salonMember.name!=='string'||!w.salonMember.name.trim()||w.salonMember.name.length>40||!Number.isFinite(w.salonMember.joined)))return false;
  if(w.member&&(!w.member.username||!w.member.number||typeof w.member.name!=='string'||typeof w.member.hash!=='string'||typeof w.member.salt!=='string'||!Number.isFinite(w.member.joined)))return false;
  if(!w.likes.every(x=>typeof x==='string')||!w.tickets.every(x=>typeof x==='string'))return false;
  if(!w.notices.every(n=>n&&typeof n.id==='string'&&typeof n.title==='string'&&typeof n.text==='string'&&typeof n.route==='string'&&!/^[a-z]+:|^\/\//i.test(n.route)&&Number.isFinite(n.at)))return false;
  if(!w.reservations.every(r=>r&&/^\d{4}-\d{2}-\d{2}$/.test(r.date)&&typeof r.name==='string'&&Number.isInteger(r.start)&&r.start>=10&&r.start<=19&&[2,3,4].includes(r.hours)&&r.start+r.hours<=21&&Number.isInteger(r.people)&&r.people>=1&&r.people<=20&&Number.isFinite(r.price)))return false;
  if(!w.inquiries.every(r=>r&&typeof r.text==='string'&&typeof r.name==='string'&&Number.isFinite(r.at)))return false;
  if(w.shopChats!==undefined&&(!Array.isArray(w.shopChats)||w.shopChats.length>500||!w.shopChats.every(m=>m&&['goods','charm'].includes(m.product)&&['sent','received'].includes(m.role)&&typeof m.text==='string'&&m.text.length<=20000&&Number.isFinite(m.at))))return false;
  if([...w.messages,...w.scheduled].some(m=>m.images!==undefined&&(!Array.isArray(m.images)||m.images.length>20||!m.images.every(v=>typeof v==='string'&&v&&safeImage(v)))))return false;
  if([...w.messages,...w.scheduled].some(m=>m.videos!==undefined&&(!Array.isArray(m.videos)||m.videos.length>20||!m.videos.every(v=>assetRef(v)&&/\.(mp4|webm)$/.test(v)))))return false;
  if([...w.messages,...w.scheduled].some(m=>m.audios!==undefined&&(!Array.isArray(m.audios)||m.audios.length>20||!m.audios.every(safeAudio))))return false;
  if([...w.messages,...w.scheduled].some(m=>m.audio&&!safeAudio(m.audio)))return false;
  if(w.scheduled.some(m=>m.advanceStep!==undefined&&typeof m.advanceStep!=='boolean'))return false;
  if(!w.messages.every(m=>['sent','received'].includes(m.role)&&typeof m.contact==='string'&&(!m.image||safeImage(m.image))))return false;
  return true;
}

export function hashtags(text) { return [...text.matchAll(/[#＃]([\p{L}\p{N}\p{M}_]+)/gu)].map(m=>m[1].normalize('NFKC').toLocaleLowerCase()); }
export function shareAccount(world,c,contact,account,now) {
 const a=c.accounts.find(a=>a.id===account);if(!a||!world.contacts.includes(contact))return world;
 return chatSend(world,c,contact,`@${a.handle}`,now,account);
}

export function markSnsOpened(world,now=Date.now()) {
 if(world.snsFirstOpenedAt!==undefined)return world;
 return {...world,snsFirstOpenedAt:now};
}
export function socialText(post,world) {
 if(!post.text.includes('{{date}}')||world.snsFirstOpenedAt===undefined)return post.text;
 const d=new Date(world.snsFirstOpenedAt+9*3600000-(post.dateDaysAgo||0)*86400000);
 return post.text.replaceAll('{{date}}',`${d.getUTCMonth()+1}月${d.getUTCDate()}日`);
}

export function socialPostAvailable(id,c,w,now=Date.now()+(w.offset||0)) {
 const seen=new Set();let next=id;
 while(next){if(seen.has(next))return false;seen.add(next);const configured=c.posts.find(p=>p.id===next),post=configured||w.posts.find(p=>p.id===next)||w.replies.find(p=>p.id===next);if(!post||(configured&&!visible(post,w,now)))return false;next=post.replyTo||post.target;}
 return true;
}
export function setTestStep(world,step,now){if(!Number.isInteger(step)||step<0||step>100)throw Error('段階は0〜100の整数で指定してください。');const w=clone(world);w.step=step;for(let n=0;n<=step;n++)w.steps[n]??=now;w.steps[step]=now;w.fired=w.fired.filter(id=>!id.startsWith('deleted:'));return w;}
export function shopSend(world,c,product,text,now){text=text.trim().slice(0,1000);if(world.shopPending?.some(m=>m.product===product)||!text||!['goods','charm'].includes(product))return world;const w=clone(world);w.shopChats ||= [];w.shopChats.push({id:crypto.randomUUID(),product,role:'sent',text,at:now});const rule=(c.shopRules||[]).filter(r=>r.product==='all'||r.product===product).sort((a,b)=>({exact:0,contains:1,any:2}[a.matchMode]-{exact:0,contains:1,any:2}[b.matchMode])).find(r=>matchesRule(r,text));if(rule&&!w.fired.includes('shop:'+rule.id)){w.fired.push('shop:'+rule.id);(w.shopPending||=[]).push({id:crypto.randomUUID(),product,role:'received',text:rule.reply,at:now+replyDelay(rule.reply)});}w.shopChats=w.shopChats.slice(-500);return w;}
