import {base} from './runtime.js';
import {esc,toast} from './ui.js';
import {cloudEndpoint} from './cloud/client.js';
import {audioSource,mp3HeaderDuration} from './audio-assets.js';

const endpoint = await cloudEndpoint().catch(() => '');
const playIcon = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M8 4.8a1 1 0 0 1 1.5-.86l11 7.2a1 1 0 0 1 0 1.72l-11 7.2A1 1 0 0 1 8 19.2Z"/></svg>';
const pauseIcon = '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path fill="currentColor" d="M6 4h4v16H6zm8 0h4v16h-4z"/></svg>';
let active;
const bound = new WeakSet();
const durations=new Map();
async function readLength(target,audio){
  if(!target.isConnected||Number.isFinite(audio.duration))return;
  const src=audio.src;
  let seconds=durations.get(src);
  if(!seconds){
    const response=await fetch(src,{headers:{Range:'bytes=0-8191'}});
    if(response.status!==206){
      await response.body?.cancel();
      return;
    }
    const total=Number(response.headers.get('Content-Range')?.split('/')[1]);
    seconds=mp3HeaderDuration(new Uint8Array(await response.arrayBuffer()),total);
    if(seconds>0)durations.set(src,seconds);
  }
  if(seconds>0&&!Number.isFinite(audio.duration))target.querySelector('.audio-length').textContent=durationLabel(seconds);
}
const metadata = typeof IntersectionObserver==='function' ? new IntersectionObserver(entries=>{
  for(const {target,isIntersecting} of entries)if(isIntersecting){
    const audio=target.querySelector('audio');
    if(!target.dataset.started&&audio.readyState===0){
      audio.preload='metadata';
      audio.load();
    }
    setTimeout(()=>readLength(target,audio).catch(()=>{}),1800);
    metadata.unobserve(target);
  }
},{rootMargin:'200px'}) : null;
function durationLabel(seconds){
  const total=Math.round(seconds);
  return Math.floor(total/60)+':'+String(total%60).padStart(2,'0');
}

export function audioPlayer(ref,key) {
  const src = audioSource(ref,base,endpoint);
  if (!src) return '';
  return `<span class="audio-message" data-audio-key="${esc(key)}"><button type="button" class="audio-play" aria-label="音声を再生" aria-pressed="false">${playIcon}</button><span class="audio-length" aria-label="音声の長さ">–:––</span><input type="range" min="0" max="1000" value="0" disabled aria-label="再生位置"><select aria-label="再生速度"><option value="1">1倍</option><option value="1.25">1.25倍</option><option value="1.5">1.5倍</option><option value="2">2倍</option></select><audio hidden preload="none" src="${esc(src)}"></audio></span>`;
}

// Reuse media elements across chat updates instead of restarting their downloads/playback.
export function keepAudioPlayers(root) {
  const old = new Map([...root.querySelectorAll('[data-audio-key]')].map(el => [el.dataset.audioKey,el]));
  return () => {
    root.querySelectorAll('[data-audio-key]').forEach(el => {
      const previous = old.get(el.dataset.audioKey);
      if (previous && previous.querySelector('audio').src === el.querySelector('audio').src) {
        el.replaceWith(previous); old.delete(el.dataset.audioKey);
      }
    });
    old.forEach(el => {metadata?.unobserve(el);el.querySelector('audio').pause();});
    bindAudioPlayers(root);
  };
}

export function bindAudioPlayers(root) {
  root.querySelectorAll('[data-audio-key]').forEach(el => {
    if (bound.has(el)) return;
    bound.add(el);
    const audio = el.querySelector('audio'),button = el.querySelector('button');
    const seek=el.querySelector('input'),speed=el.querySelector('select');
    const length=el.querySelector('.audio-length');
    const progress=()=>{
      seek.disabled=!(Number.isFinite(audio.duration)&&audio.duration>0);
      if(!seek.disabled){
        const label=durationLabel(audio.duration);
        if(length.textContent!==label)length.textContent=label;
        seek.value=Math.round(1000*audio.currentTime/audio.duration);
        seek.setAttribute('aria-valuetext',Math.floor(audio.currentTime)+'秒 / '+Math.ceil(audio.duration)+'秒');
      }
    };
    seek.oninput=()=>{if(!seek.disabled)audio.currentTime=audio.duration*seek.value/1000;};
    speed.onchange=()=>{audio.defaultPlaybackRate=audio.playbackRate=Number(speed.value);};
    for(const event of ['timeupdate','durationchange','loadedmetadata'])audio.addEventListener(event,progress);
    progress();
    if(metadata)metadata.observe(el);else audio.preload='metadata';
    let errorShown=false;
    const update = () => {
      const playing = !audio.paused && !audio.ended && !audio.error;
      if (!playing && active === audio) active=null;
      button.innerHTML = playing ? pauseIcon : playIcon;
      button.setAttribute('aria-label',playing ? '音声を一時停止' : '音声を再生');
      button.setAttribute('aria-pressed',String(playing));
    };
    const reportError = () => {
      update();
      if (el.dataset.started && !errorShown) {errorShown=true;toast('音声を再生できません。接続を確認してもう一度お試しください。');}
    };
    for (const event of ['play','pause','ended','emptied']) audio.addEventListener(event,update);
    audio.addEventListener('error',reportError);
    button.addEventListener('click',() => {
      if (!audio.paused) {audio.pause();return;}
      if (active && active !== audio) active.pause();
      el.dataset.started='1';errorShown=false;
      if (audio.error) audio.load();
      active = audio;
      if (audio.ended) audio.currentTime = 0;
      audio.play().catch(error => {
        if (error.name !== 'AbortError') reportError();
        else update();
      });
    });
  });
}

export function stopAudioPlayers(root) {
  root.querySelectorAll('[data-audio-key]').forEach(el=>{metadata?.unobserve(el);el.querySelector('audio').pause();});
}
