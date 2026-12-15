import {current,transact,scenario,advance} from './runtime.js';
import {action,modal,esc,toast} from './ui.js';
import {cloudEndpoint,cloudRequest} from './cloud/client.js';

const storageKey='algo:talk-player-id';
function playerId(){
 let id=localStorage.getItem(storageKey);
 if(!id||!/^[0-9a-f]{12}$/.test(id)){
   id=crypto.randomUUID().replaceAll('-','').slice(0,12);
   localStorage.setItem(storageKey,id);
 }
 return id;
}
export function testStatus(){
 return '<small class="test-note">TALKで送った内容・宛先・時刻・進捗は参加者IDとともに主催者が30日間確認できます。個人情報は送らないでください。</small>';
}
export async function recordSend(m,step){
 const contact=scenario().contacts.find(a=>a.id===m.contact)?.name||m.contact;
 try{
   const endpoint=await cloudEndpoint();
   if(!endpoint)return;
   const response=await fetch(endpoint+'/playtest',{method:'POST',keepalive:true,headers:{'Content-Type':'application/json'},
     body:JSON.stringify({action:'send',player:playerId(),contact,step,message:m.text})});
   if(!response.ok)throw Error();
 }catch{toast('今回の送信記録を主催者に送れませんでした。');}
}
export function talkSettings(){
 const d=modal('設定','<div class="editor-form"><label class="field full">返信モード<select><option value="normal">通常モード</option><option value="fast">スピードモード</option></select></label><p>参加者ID　'+playerId()+'</p></div>');
 const select=d.querySelector('select');
 select.value=current().speedMode?'fast':'normal';
 select.onchange=()=>action(async()=>{
   await transact(w=>{w.speedMode=select.value==='fast';return w;});
   d.close();await advance();
 });
}
export function viewer(){
 const d=modal('TALKの送信記録','<form class="log-tools"><label>閲覧キー<input required type="password" autocomplete="off"></label><label>参加者ID<input placeholder="全員" maxlength="12"></label><button class="button">記録を表示・更新</button><div role="status"></div><button hidden type="button" class="button secondary">さらに表示</button></form>');
 const [key,filter]=d.querySelectorAll('input'),list=d.querySelector('[role=status]'),more=d.querySelector('.secondary');
 let before,version=0;
 function clear(){version++;list.replaceChildren();more.hidden=true;before=undefined;}
 d.querySelector('form').oninput=clear;
 function refresh(){
   const request=++version;
   more.hidden=true;
   async function load(){
     const {results}=await cloudRequest('/playtest','POST',{action:'read',key:key.value.trim(),player:filter.value.trim().toLowerCase(),before});
     if(request!==version)return;
     if(!results.length&&!before)list.textContent='送信記録はありません。';
     for(const r of results){
       list.insertAdjacentHTML('beforeend','<article><small>'+esc(new Date(r.sent).toLocaleString('ja-JP'))+'　段階'+r.step+'<br><button type="button" class="text-button">'+esc(r.player)+'</button> → '+esc(r.contact)+'</small><div>'+esc(r.message)+'</div></article>');
       list.lastElementChild.querySelector('button').onclick=()=>{filter.value=r.player;clear();refresh();};
       before=r.id;
     }
     more.hidden=results.length<100;
   }
   return load().catch(error=>{
     if(request!==version)return;
     if(before)more.hidden=false;
     const warning=document.createElement('p');
     warning.textContent=error.message||'送信記録を読み込めませんでした。';
     list.append(warning);
   });
 }
 d.querySelector('form').onsubmit=e=>{e.preventDefault();clear();refresh();};
 more.onclick=refresh;
}
