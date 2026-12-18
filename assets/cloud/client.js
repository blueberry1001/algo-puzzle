function timeoutSignal(ms){
 if(typeof AbortSignal.timeout==='function')return AbortSignal.timeout(ms);
 const controller=new AbortController();
 setTimeout(()=>controller.abort(),ms);
 return controller.signal;
}
let endpoint;
export async function cloudEndpoint(){if(endpoint!==undefined)return endpoint;const response=await fetch(new URL('../../content/cloud.json',import.meta.url),{cache:'no-store',signal:timeoutSignal(8000)});if(!response.ok)throw Error('共有設定を読み込めません。');const settings=await response.json();endpoint=(settings.endpoint||'').replace(/\/$/,'');if(endpoint&&!/^https:\/\//.test(endpoint)&&!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(endpoint))throw Error('共有先のURLが不正です。');return endpoint;}
export async function publicContent(fallback){const endpoint=await cloudEndpoint();if(!endpoint)return fallback;const key='algo:cloud-public:'+endpoint;try{const r=await fetch(endpoint+'/public',{cache:'no-store',signal:timeoutSignal(8000)});if(r.status===404)return fallback;if(!r.ok)throw Error();const {config}=await r.json();const {validateConfig}=await import('../world.js');if(validateConfig(config).length)throw Error();try{localStorage.setItem(key,JSON.stringify(config));}catch{}return config;}catch{const cached=localStorage.getItem(key);if(cached)return JSON.parse(cached);throw Error('公開内容を取得できません。時間をおいて再読み込みしてください。');}}
export function editorKey(value){if(value!==undefined){if(value)sessionStorage.setItem('algo:editor-key',value);else sessionStorage.removeItem('algo:editor-key');}return sessionStorage.getItem('algo:editor-key')||'';}
export async function cloudRequest(path,method='GET',data){const endpoint=await cloudEndpoint();if(!endpoint)throw Error('共通保存先は未接続です。初回設定後に利用できます。');const r=await fetch(endpoint+path,{method,headers:{...(editorKey()?{Authorization:'Bearer '+editorKey()}:{}),...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined,signal:timeoutSignal(15000)});const result=await r.json();if(!r.ok)throw Error(result.error||'保存できませんでした。');return result;}
