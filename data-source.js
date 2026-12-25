/* Card Ledger PWA — Supabase primary reader with GitHub fallback.
 * Chat remains the writer during the stabilisation period and mirrors every
 * update to both Supabase and the GitHub JSON file.
 */
const LEDGER_DATA_VERSION=4;
const LEDGER_DATA_FILE='./card-ledger-data.json';
const SUPABASE_URL='https://jxujyydhwiydfzqiykci.supabase.co';
const SUPABASE_PUBLISHABLE_KEY='sb_publishable_yJb48MHXPEZhfV1BbC0KRg_cxoEOrxd';
const SUPABASE_TABLE='card_ledger_data';
const SUPABASE_ALLOWED_USER_ID='c67c997a-def0-44dd-bf2a-4b39e036f8cf';
let ledgerSupabase=null;
let ledgerAuthPromise=null;

function getLedgerSupabase(){
  if(ledgerSupabase)return ledgerSupabase;
  if(!window.supabase||typeof window.supabase.createClient!=='function')throw new Error('Supabase client library could not be loaded.');
  ledgerSupabase=window.supabase.createClient(SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY,{
    auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storageKey:'sb-jxujyydhwiydfzqiykci-auth-token'}
  });
  ledgerSupabase.auth.onAuthStateChange((event)=>{
    if(event==='SIGNED_OUT'&&window.__ledgerAuthReady)setTimeout(()=>location.reload(),0);
  });
  return ledgerSupabase;
}
function setLedgerConnectionStatus(){
  const source=document.getElementById('header-data-source');
  const fallback=!!window.__dataUsingFallback;
  if(source){
    source.textContent=fallback?'GITHUB':'SUPABASE';
    source.classList.toggle('github',fallback);
  }
  const top=document.querySelector('.top-right-status');
  if(top&&!document.getElementById('ledgerSignOut')){
    const b=document.createElement('button');
    b.id='ledgerSignOut';b.className='ledger-signout';b.type='button';
    b.title='Sign out';b.setAttribute('aria-label','Sign out');
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></svg>';
    b.addEventListener('click',async()=>{
      try{await getLedgerSupabase().auth.signOut();}catch(e){console.error('Sign out failed',e);}
      window.__ledgerAuthReady=false;location.reload();
    });
    top.appendChild(b);
  }
}
function showLedgerLogin(message){
  if(ledgerAuthPromise)return ledgerAuthPromise;
  ledgerAuthPromise=new Promise((resolve,reject)=>{
    let overlay=document.getElementById('ledger-auth-overlay');
    if(!overlay){
      overlay=document.createElement('div');
      overlay.id='ledger-auth-overlay';
      overlay.style.cssText='position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(3,8,18,.96);backdrop-filter:blur(12px);font-family:Arial,sans-serif;color:#F2F7FF;';
      overlay.innerHTML='<div style="width:min(100%,390px);padding:24px;border:1px solid #263B55;border-radius:18px;background:#101622;box-shadow:0 18px 70px rgba(0,0,0,.55)"><div style="font-size:11px;letter-spacing:2px;color:#00E5FF;font-weight:700">CARD LEDGER · SECURE ACCESS</div><h2 style="margin:10px 0 6px;font-size:25px">Sign in</h2><p style="margin:0 0 18px;color:#A9B8CC;font-size:13px;line-height:1.5">Use the same email and password associated with your existing Supabase account. Registration is not available here.</p><form id="ledger-login-form"><label style="display:block;font-size:12px;margin:0 0 6px">Email</label><input id="ledger-login-email" type="email" autocomplete="username" required style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #354963;border-radius:9px;background:#080F1A;color:#fff;margin-bottom:13px"><label style="display:block;font-size:12px;margin:0 0 6px">Password</label><input id="ledger-login-password" type="password" autocomplete="current-password" required style="width:100%;box-sizing:border-box;padding:12px;border:1px solid #354963;border-radius:9px;background:#080F1A;color:#fff"><button id="ledger-login-submit" type="submit" style="width:100%;margin-top:16px;padding:12px;border:0;border-radius:9px;background:linear-gradient(100deg,#00E5FF,#B8FF00);color:#07111B;font-weight:700">Continue</button></form><div id="ledger-login-status" role="status" style="min-height:20px;margin-top:12px;color:#FFB454;font-size:12px;line-height:1.45"></div></div>';
      document.body.appendChild(overlay);
    }
    const status=overlay.querySelector('#ledger-login-status');
    const form=overlay.querySelector('#ledger-login-form');
    if(status)status.textContent=message||'Please sign in to access your ledger.';
    form.onsubmit=async(event)=>{
      event.preventDefault();
      const email=overlay.querySelector('#ledger-login-email').value.trim();
      const password=overlay.querySelector('#ledger-login-password').value;
      const button=overlay.querySelector('#ledger-login-submit');
      button.disabled=true;button.textContent='Signing in…';status.textContent='';
      try{
        const client=getLedgerSupabase();
        const result=await client.auth.signInWithPassword({email,password});
        if(result.error)throw result.error;
        if(!result.data||!result.data.session)throw new Error('Login did not return an active session.');
        window.__ledgerAuthReady=true;
        overlay.remove();ledgerAuthPromise=null;
        setLedgerConnectionStatus();
        resolve(result.data.session);
      }catch(error){
        status.textContent=error&&error.message?error.message:'Could not sign in. Please try again.';
        button.disabled=false;button.textContent='Continue';
      }
    };
  });
  return ledgerAuthPromise;
}
async function ensureLedgerSession(){
  const client=getLedgerSupabase();
  const result=await client.auth.getSession();
  if(result.error)throw result.error;
  if(result.data&&result.data.session){
    window.__ledgerAuthReady=true;
    setLedgerConnectionStatus();
    return result.data.session;
  }
  return await showLedgerLogin('Please sign in with your existing email and password.');
}
async function readGithubFallback(){
  const res=await fetch(LEDGER_DATA_FILE+'?ts='+Date.now(),{cache:'no-store',headers:{'Accept':'application/json'}});
  if(!res.ok)throw new Error('GitHub fallback could not be loaded ('+res.status+').');
  return await res.json();
}
async function readLedgerData(){
  window.__dataLoadFailed=false;window.__dataLoadError='';window.__dataUsingFallback=false;
  const session=await ensureLedgerSession();
  if(!session||!session.user||session.user.id!==SUPABASE_ALLOWED_USER_ID){
    window.__dataLoadFailed=true;
    window.__dataLoadError='This account is not authorised to access Card Ledger.';
    throw new Error(window.__dataLoadError);
  }
  try{
    const client=getLedgerSupabase();
    const result=await client.from(SUPABASE_TABLE).select('data,revision,updated_at').eq('user_id',session.user.id).single();
    if(result.error)throw result.error;
    if(!result.data||!result.data.data)throw new Error('No Card Ledger data row is available for this account.');
    window.__ledgerSupabaseRevision=Number(result.data.revision)||1;
    window.__ledgerSupabaseUpdatedAt=result.data.updated_at||'';
    window.__dataFeedSource='supabase';
    window.__dataUsingFallback=false;
    setLedgerConnectionStatus();
    return normaliseLedgerData(result.data.data);
  }catch(error){
    try{
      const raw=await readGithubFallback();
      window.__dataUsingFallback=true;window.__dataFeedSource='github-fallback';
      window.__dataLoadError=error&&error.message?error.message:'Supabase is temporarily unavailable.';
      setLedgerConnectionStatus();
      return normaliseLedgerData(raw);
    }catch(fallbackError){
      window.__dataLoadFailed=true;
      window.__dataLoadError='Supabase could not be reached and GitHub fallback failed: '+(fallbackError.message||'unknown error');
      throw new Error(window.__dataLoadError);
    }
  }
}
function cloneData(v,f){try{return JSON.parse(JSON.stringify(v));}catch(e){return f;}}
function flattenDataCardEntries(list){
  const out=[];
  (Array.isArray(list)?list:[]).forEach(c=>(Array.isArray(c&&c.entries)?c.entries:[]).forEach(e=>{
    if(e&&e.id)out.push({...cloneData(e,e),cardId:c.id,card:c.name});
  }));
  return out;
}
function normaliseLedgerData(data){
  const d=data&&typeof data==='object'?data:{};
  const cards=Array.isArray(d.cards)?d.cards:[];
  const entries=Array.isArray(d.entries)?d.entries:[];
  return {
    version:LEDGER_DATA_VERSION,app:'Card Ledger PWA',updatedAt:d.updatedAt||'',
    cards:cloneData(cards,[]),entries:entries.length?cloneData(entries,[]):flattenDataCardEntries(cards),
    cashback:cloneData(Array.isArray(d.cashback)?d.cashback:(Array.isArray(d.cashbackLog)?d.cashbackLog:[]),[]),
    dueBills:cloneData(Array.isArray(d.dueBills)?d.dueBills:[],[]),
    statementSnapshots:cloneData(Array.isArray(d.statementSnapshots)?d.statementSnapshots:[],[]),
    recurringPayments:cloneData(Array.isArray(d.recurringPayments)?d.recurringPayments:[],[]),
    deletedEntryIds:[...new Set((Array.isArray(d.deletedEntryIds)?d.deletedEntryIds:[]).map(String))],
    removedCardNames:[...new Set((Array.isArray(d.removedCardNames)?d.removedCardNames:[]).map(String))]
  };
}
function attachDataEntriesToCards(localCards,flatEntries){
  const result=cloneData(localCards,[]), list=Array.isArray(flatEntries)?flatEntries:[];
  result.forEach(c=>{
    if(!Array.isArray(c.entries))c.entries=[];
    const ids=new Set(c.entries.filter(Boolean).map(e=>String(e.id)));
    list.filter(e=>e&&((e.cardId&&c.id&&String(e.cardId)===String(c.id))||(e.card&&c.name&&String(e.card).trim()===String(c.name).trim()))).forEach(e=>{
      if(e.id&&!ids.has(String(e.id))){c.entries.push(cloneData(e,e));ids.add(String(e.id));}
    });
  });
  return result;
}
async function applyLedgerDataState(data){
  const d=normaliseLedgerData(data);
  if(typeof cards!=='undefined'&&Array.isArray(d.cards)&&d.cards.length){
    cards=attachDataEntriesToCards(d.cards,d.entries);
    d.cards=cloneData(cards,[]);d.entries=flattenDataCardEntries(cards);
  }
  if(typeof dueBills!=='undefined'&&Array.isArray(d.dueBills))dueBills=cloneData(d.dueBills,[]);
  if(typeof statementSnapshots!=='undefined')statementSnapshots=cloneData(d.statementSnapshots,[]);
  if(typeof cashbackLog!=='undefined'&&Array.isArray(d.cashback))cashbackLog=cloneData(d.cashback,[]);
  if(typeof recurringPayments!=='undefined'&&Array.isArray(d.recurringPayments))recurringPayments=cloneData(d.recurringPayments,[]);
  if(typeof deletedEntryIds!=='undefined')deletedEntryIds=new Set(d.deletedEntryIds.map(String));
  if(typeof removedCardNames!=='undefined')removedCardNames=new Set(d.removedCardNames);
  if(typeof chatUpdates!=='undefined')chatUpdates=d;
  window.chatUpdatesForSecurity=d.entries;
  window.__dataFeedSource=window.__dataUsingFallback?'github-fallback':'supabase';
  window.__ledgerDataLoaded=Array.isArray(d.cards)&&d.cards.length>0;
  setLedgerConnectionStatus();
  return d;
}
function getLedgerDataStatus(){
  return {readOnly:true,source:window.__dataUsingFallback?'github-fallback':'supabase',loaded:!!window.__ledgerDataLoaded,entries:(window.chatUpdatesForSecurity||[]).length,revision:window.__ledgerSupabaseRevision||null,updatedAt:window.__ledgerSupabaseUpdatedAt||null};
}
window.__dataLoadFailed=false;window.__dataLoadError='';window.__dataUsingFallback=false;
