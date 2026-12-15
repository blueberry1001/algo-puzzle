import {imagesOf} from '../world.js';
import {audioPlayer,keepAudioPlayers,bindAudioPlayers} from '../audio-player.js';
import {videosHTML,keepVideos} from './studio-media.js';
import {searchWords,searchAllowed,matchesSearch} from '../social-search.js';
import {accountMatches,socialPosts,homeTimeline} from '../social-model.js';
import {current,scenario,transact,subscribe,url,clock} from '../runtime.js';
import {socialSend,hashtags,shareAccount,chatBusy,markSnsOpened,socialText} from '../world.js';
import {esc,icon,avatar,link,photo,empty,onForm,action,toast,modal,textLinks} from '../ui.js';
const app=document.querySelector('#app'),params=new URLSearchParams(location.search);
let view=params.get('view')||'home',account=params.get('account')||'',postId=params.get('id')||'',query=params.get('q')||'',draft='',markingVisit=false,searchComposing=false;
await transact(w=>markSnsOpened(w,Date.now()));
const timelineRanks=new Map();const timelineRank=id=>{if(!timelineRanks.has(id))timelineRanks.set(id,Math.random());return timelineRanks.get(id);};
const accountData=id=>scenario().accounts.find(a=>a.id===id)||{id:'player',name:current().playerName||'未設定',handle:current().playerHandle,initial:'Y',color:'#647483',bio:''};
const postText=text=>textLinks(text,{hashtag:(tag,label)=>link(`sns/?view=search&q=${encodeURIComponent('#'+tag)}`,esc(label),'hashtag'),mention:(handle,label)=>{const a=[...scenario().accounts,accountData('player')].find(a=>a.handle.toLowerCase()===handle.toLowerCase());return a?link(`sns/?view=profile&account=${a.id}`,esc(label),'mention'):esc(label);}});
const profileLink=(a,body,cls='')=>link(`sns/?view=profile&account=${a.id}`,body,cls);
const parentId=p=>p.replyTo||p.target;
function quoteCard(p){if(!p.quotePost)return '';const q=socialPosts(scenario(),current()).find(x=>x.id===p.quotePost);if(!q||accountData(q.account).searchOnly)return '<div class="quoted-post unavailable">この投稿は表示できません</div>';const a=accountData(q.account);return link(`sns/?view=post&id=${q.id}`,`<div class="quote-author">${avatar(a,'small')}<strong>${esc(a.name)}</strong><span>@${esc(a.handle)}</span></div><p>${esc(socialText(q,current())).replaceAll('\n','<br>')}</p>${imagesOf(q).map(path=>photo(path,'引用された写真','post-photo')).join('')}`,'quoted-post');}
function replyThread(replies,all){
 const stack=replies.map(r=>({r,depth:0})).reverse(),seen=new Set(),parts=[];
 while(stack.length){const {r,depth}=stack.pop();if(seen.has(r.id))continue;seen.add(r.id);const author=accountData(r.account);if(author.searchOnly)continue;const parent=all.find(p=>p.id===parentId(r));
 parts.push(`<div class="social-reply" data-reply-id="${esc(r.id)}" style="--reply-depth:${Math.min(depth,2)}">${profileLink(author,avatar(author,'small'))}<div>${depth&&parent?`<div class="reply-context">${esc(accountData(parent.account).name)}への返信</div>`:''}${profileLink(author,`<strong>${esc(author.name)}</strong>`)}<small>@${esc(author.handle)}</small><p>${postText(socialText(r,current()))}</p>${imagesOf(r).map(path=>photo(path,'返信に添えられた写真','post-photo')).join('')}${(r.audios||[]).map((a,i)=>audioPlayer(a,r.id+':'+i)).join('')}${videosHTML(r.videos,r.id)}${quoteCard(r)}${link(`sns/?view=post&id=${encodeURIComponent(r.id)}`,'返信する','nested-reply-link')}</div></div>`);
 stack.push(...all.filter(p=>parentId(p)===r.id).map(r=>({r,depth:depth+1})).reverse());
 }return parts.join('');
}
function postCard(p,detail=false){
 const a=accountData(p.account),all=socialPosts(scenario(),current()),replies=all.filter(r=>parentId(r)===p.id&&!accountData(r.account).searchOnly),liked=current().likes.includes(p.id),parent=all.find(r=>r.id===parentId(p));
 return `<article class="social-post" data-post-id="${esc(p.id)}">${profileLink(a,avatar(a),'avatar-link')}<div class="post-main">${parent?`<div class="reply-context">${link(`sns/?view=post&id=${parent.id}`,esc(accountData(parent.account).name)+'への返信')}</div>`:''}<header>${profileLink(a,`<strong>${esc(a.name)}${a.official&&a.id!=='mio'&&a.name!=='サイペンギン'?'<span class="verified" aria-label="公式">✓</span>':''}</strong>`)}<span>@${esc(a.handle)}</span></header><p class="post-body">${postText(socialText(p,current()))}</p>${imagesOf(p).map(path=>photo(path,'投稿に添えられた写真','post-photo')).join('')}${(p.audios||[]).map((a,i)=>audioPlayer(a,p.id+':'+i)).join('')}${videosHTML(p.videos,p.id)}${quoteCard(p)}<div class="post-actions"><button data-like="${esc(p.id)}" class="${liked?'liked':''}" aria-label="いいね" aria-pressed="${liked}">${icon('heart',18)} ${liked?1:''}</button>${link(`sns/?view=post&id=${p.id}`,icon('chat',18)+` ${replies.length||''}`,'reply-post-link')}${link(`sns/?view=quotes&id=${encodeURIComponent(p.id)}`,'引用','quote-list-link')}<span class="post-link">${detail?'':link(`sns/?view=post&id=${p.id}`,'投稿を読む '+icon('external',14))}</span></div>${detail?replyThread(replies,all):''}</div></article>`;
}
function composer(channel,target=''){return `<form id="social-compose" data-channel="${channel}" data-target="${esc(target)}" class="social-compose"><label class="sr-only" for="post-input">${channel==='dm'?'メッセージ':'投稿内容'}</label><textarea id="post-input" name="text" maxlength="1000" placeholder="${channel==='dm'?'メッセージを送る':channel==='reply'?'返信を書く':'いま、どうしてる？'}" required>${esc(draft)}</textarea><div><button type="submit" class="button">${channel==='post'?'投稿する':'送信'} ${icon('arrow',16)}</button></div></form>`;}
function searchResults(){
 const c=scenario(),w=current(),q=query.trim(),accounts=[...c.accounts,accountData('player')].filter(a=>accountMatches(a,query)),tag=/^[#＃]/.test(q);
 const posts=socialPosts(c,w).filter(p=>searchAllowed(p,query)&&searchAllowed(accountData(p.account),query)&&searchWords(query).every(word=>p.searchKeywords?.some(k=>k.normalize('NFKC').toLowerCase()===word)||(word.startsWith('#')?hashtags(socialText(p,w)).includes(word.slice(1)):matchesSearch(socialText(p,w),word))));
 return q?`${tag?'':`<h2 class="section-label">アカウント</h2>${accounts.map(a=>profileLink(a,`${avatar(a)}<div><strong>${esc(a.name)}</strong><small>@${esc(a.handle)}</small></div>${icon('arrow',17)}`,'account-row')).join('')||'<p class="empty-text">該当するアカウントはありません。</p>'}`}<h2 class="section-label">投稿</h2>${posts.map(p=>postCard(p)).join('')||empty('見つかりませんでした')}`:recentSearches();
}
function rememberSearch(){
 const term=query.trim();
 if(term)action(()=>transact(w=>{
   w.searchHistory=[term.slice(0,200),...(w.searchHistory||[]).filter(v=>v!==term)].slice(0,20);
   return w;
 }));
}
function recentSearches(){
 const terms=current().searchHistory||[];
 if(!terms.length)return '';
 return '<h2 class="section-label">検索履歴</h2>'+terms.map(term=>link('sns/?view=search&q='+encodeURIComponent(term),icon('search',17)+esc(term),'account-row recent-query')).join('');
}
function updateSearch(){document.querySelector('#search-results').innerHTML=searchResults();bindLikes();}
function bindLikes(){bindAudioPlayers(app);app.querySelectorAll('.social-profile > .avatar img').forEach(img=>{img.tabIndex=0;img.setAttribute('role','button');img.setAttribute('aria-label',(img.alt||'アイコン')+'を拡大');img.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();img.click();}};});app.querySelectorAll('[data-like]').forEach(b=>b.onclick=()=>action(()=>transact(w=>{w.likes.includes(b.dataset.like)?w.likes=w.likes.filter(id=>id!==b.dataset.like):w.likes.push(b.dataset.like);return w;})));}
function render(){
 if(current().snsFirstOpenedAt===undefined){if(!markingVisit){markingVisit=true;transact(w=>markSnsOpened(w,Date.now())).finally(()=>{markingVisit=false;});}return;}
 const c=scenario(),w=current(),all=socialPosts(c,w);let content='',title='ホーム';
 if(view==='home')content=composer('post')+homeTimeline(all,c,w,timelineRank).map(p=>postCard(p)).join('');
 if(view==='profile'){const a=accountData(account||'player');title=a.name;content=`${a.header?photo(a.header,'プロフィールのヘッダー','social-header',false):''}<div class="social-profile">${avatar(a,'large')}<h1>${esc(a.name)} ${a.official&&a.id!=='mio'&&a.name!=='サイペンギン'?'<span class="verified">✓</span>':''}</h1><p class="quiet">@${esc(a.handle)}</p><p>${postText(a.bio)}</p>${a.id!=='player'?link(`sns/?view=dm&account=${a.id}`,icon('mail',17)+' メッセージ','button secondary')+'<button type="button" id="share-account" class="button secondary">TALKで共有</button>':''}</div><h2 class="section-label">投稿</h2>${all.filter(p=>p.account===a.id).map(p=>postCard(p)).join('')||empty('まだ投稿がありません')}`;}
 if(view==='search'){title='検索';content=`<form class="search-form" id="search-form">${icon('search')}<input name="q" aria-label="アカウント・投稿を検索" placeholder="アカウント・投稿を検索" value="${esc(query)}"><button class="button small" type="submit">検索</button></form><div id="search-results">${searchResults()}</div>`;}
 if(view==='post'){title='投稿';const p=all.find(p=>p.id===postId);content=p?postCard(p,true)+composer('reply',p.id):empty('この投稿はまだ見られません');}
 if(view==='quotes'){title='引用ポスト';content=all.filter(p=>p.quotePost===postId&&!accountData(p.account).searchOnly&&!p.searchKeywords?.length&&!accountData(p.account).searchKeywords?.length).map(p=>postCard(p)).join('')||empty('引用ポストはありません');}
 if(view==='dm'){
  title='メッセージ';if(!c.accounts.some(a=>a.id===account))account='';
  const conversations=c.accounts.filter(a=>a.id===account||w.dms.some(m=>m.target===a.id));
  content=conversations.length?`<nav class="dm-accounts">${conversations.map(a=>link(`sns/?view=dm&account=${a.id}`,avatar(a,'small')+esc(a.name),a.id===account?'active':'')).join('')}</nav>`:'';
  if(account){const a=accountData(account);content+=`<div class="dm-heading">${avatar(a)}${profileLink(a,`<div><strong>${esc(a.name)}</strong><small>@${esc(a.handle)}</small></div>`)}</div><div class="dm-history" role="log" aria-label="DM履歴">${w.dms.filter(m=>m.target===account).map(m=>`<div class="dm-message ${m.account==='player'?'own':''}"><p>${postText(m.text)}</p>${m.invite?link(`?add=${encodeURIComponent(m.invite)}`,esc(c.contacts.find(a=>a.id===m.invite)?.name||'連絡先')+'をTALKに追加','dm-invite',true):''}</div>`).join('')||empty('メッセージはまだありません')}</div>${w.pendingDms?.some(m=>m.target===account)?`<div class="dm-typing" role="status">${esc(a.name)}が入力中<span aria-hidden="true">···</span></div>`:''}${composer('dm',account)}`;}else content+=empty(conversations.length?'会話を選択してください':'メッセージはまだありません');
 }
 const restoreMedia=keepAudioPlayers(app),restoreVideo=keepVideos(app);
 app.innerHTML=`<div class="social-layout"><aside class="social-nav"><a class="murmur-logo" href="${url('sns/')}">murmur<span></span></a><nav>${[['home','home','ホーム'],['search','search','検索'],['dm','mail','メッセージ']].map(([v,i,t])=>link(`sns/?view=${v}`,icon(i)+`<span>${t}</span>`,view===v?'active':'')).join('')}</nav><button type="button" class="social-self" id="edit-player-name" aria-label="表示名を変更">${avatar(accountData('player'))}<div><strong>${esc(accountData('player').name)}</strong><small>@${esc(accountData('player').handle)}</small></div></button></aside><main class="social-main"><header class="social-title"><h1>${esc(title)}</h1><button type="button" class="mobile-player-name text-button" aria-label="表示名を変更">${esc(accountData('player').name)}</button></header>${content}</main></div>`;
 restoreMedia();restoreVideo();
 document.querySelector('#share-account')?.addEventListener('click',()=>{const dlg=modal('TALKで共有',`<p>共有内容は参加者IDとともに主催者が30日間確認できます。</p><div class="share-contacts">${c.contacts.filter(a=>w.contacts.includes(a.id)).map(a=>`<button class="account-row" data-share-contact="${esc(a.id)}">${avatar(a)}${esc(a.name)}</button>`).join('')}</div>`);dlg.querySelectorAll('[data-share-contact]').forEach(b=>b.onclick=()=>action(async()=>{if(chatBusy(current(),clock())){toast('返信が終わってから共有してください。');return;}const tab=window.open('about:blank','_blank');if(tab)tab.opener=null;try{await transact((w,c,n)=>shareAccount(w,c,b.dataset.shareContact,account,n),{logSend:true});const destination=url(`?contact=${encodeURIComponent(b.dataset.shareContact)}`);if(tab)tab.location.href=destination;else toast('新しいタブを開くことを許可してください。');dlg.close();}catch(e){tab?.close();throw e;}}));});

 const compose=document.querySelector('#social-compose');if(compose){const input=compose.querySelector('textarea');input.oninput=()=>draft=input.value;onForm('social-compose',async d=>{if(!d.text.trim())return;draft='';try{await transact((w,c,n)=>socialSend(w,c,compose.dataset.channel,d.text,compose.dataset.target,n));}catch(error){draft=d.text;const input=document.querySelector('#post-input');if(input)input.value=draft;throw error;}toast('送信しました。');});}
 const search=document.querySelector('#search-form input');if(search){if(query)rememberSearch();document.querySelector('#search-results').onclick=e=>{if(e.target.closest('a'))rememberSearch();};search.addEventListener('compositionstart',()=>{searchComposing=true;});search.addEventListener('compositionend',()=>{searchComposing=false;query=search.value;updateSearch();});search.addEventListener('input',e=>{query=search.value;if(!searchComposing&&!e.isComposing)updateSearch();});search.addEventListener('keydown',e=>{if(e.key==='Enter'&&(searchComposing||e.isComposing||e.keyCode===229))e.preventDefault();});document.querySelector('#search-form').addEventListener('submit',e=>{e.preventDefault();if(!searchComposing){query=search.value;rememberSearch();updateSearch();}});}
 bindLikes();
 document.querySelectorAll('#edit-player-name,.mobile-player-name').forEach(button=>button.onclick=()=>{const dlg=modal('表示名を変更',`<form id="player-name-form" class="editor-form"><label class="field full"><span>表示名</span><input name="name" maxlength="40" required value="${esc(current().playerName||'')}" autocomplete="nickname"></label><button type="submit" class="button">保存</button></form>`);onForm('player-name-form',async d=>{const name=d.name.trim();if(!name){toast('表示名を入力してください。');return;}await transact(w=>{w.playerName=name;return w;});dlg.close();render();});});
}
app.addEventListener('click',e=>{const img=e.target.closest('.social-profile > .avatar img');if(!img)return;e.preventDefault();e.stopPropagation();modal(img.alt||'アイコン',`<img class="modal-photo avatar-expanded" src="${esc(img.src)}" alt="${esc(img.alt)}">`);},true);
subscribe(()=>{if(current().snsFirstOpenedAt===undefined){render();return;}if(view==='search'&&document.querySelector('#search-form')){if(!searchComposing)updateSearch();}else render();});render();
