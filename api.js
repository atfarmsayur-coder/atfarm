(() => {
  const API_URL = window.AT_FARM_API_URL || '';
  const DB_NAME = 'atfarm-offline-v66';
  const DB_VERSION = 1;
  const QUEUEABLE = new Set([
    'uiSaveProduct','uiImportProducts','uiSetPrice','uiAdminSetProductAvailability',
    'uiAdminSetStock','uiAdminUpdateBranchInventory','uiAdminCancelSale','uiAdminAddExpense',
    'uiAdminSaveSupplier','uiAdminCreatePurchase','uiAdminPaySupplier','uiSaveMember',
    'uiV18SaveBranch','uiV18SaveUser','uiBranchSaveProduct','uiBranchUpdatePriceCost',
    'uiBranchSetPrice','uiBranchSaveStaff','uiAddPayment','uiCashierUpdateProfile'
  ]);
  const READS = new Set([
    'uiAdminMe','uiListProducts','uiAdminListStock','uiAdminListTransactions','uiAdminReport',
    'uiAdminListExpenses','uiAdminListSuppliers','uiAdminListPurchases','uiAdminListStockMovements',
    'uiAdminListSupplierPayments','uiListMembers','uiCashierCatalog','uiCashierBranches',
    'uiListReceivables','uiCashierPurchaseHistory','uiV18ListBranches','uiV18ListUsers',
    'uiBranchCatalog','uiBranchListStaff','uiAdminGetBranchAppSettings','uiCashierGetBranchAppSettings'
  ]);
  let dbPromise;
  function db(){
    if(dbPromise)return dbPromise;
    dbPromise=new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB_NAME,DB_VERSION);
      req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains('queue'))d.createObjectStore('queue',{keyPath:'id'});if(!d.objectStoreNames.contains('cache'))d.createObjectStore('cache',{keyPath:'key'});};
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error||new Error('PENYIMPANAN_LOKAL_GAGAL'));
    });return dbPromise;
  }
  async function store(name,mode,fn){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction(name,mode),s=tx.objectStore(name);let out;try{out=fn(s,resolve,reject)}catch(e){reject(e);return;}tx.onerror=()=>reject(tx.error);if(out&&out.onsuccess!==undefined){out.onsuccess=()=>resolve(out.result);out.onerror=()=>reject(out.error);}})}
  const get=(name,key)=>store(name,'readonly',s=>s.get(key));
  const put=(name,value)=>store(name,'readwrite',s=>s.put(value));
  const del=(name,key)=>store(name,'readwrite',s=>s.delete(key));
  const all=name=>store(name,'readonly',s=>s.getAll());
  function hash(v){let s=JSON.stringify(v),h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(16);}
  function cacheKey(method,args){return method+':'+hash(args);}
  async function cached(method,args){try{const x=await get('cache',cacheKey(method,args));return x?{found:true,value:x.value}:{found:false};}catch(e){return {found:false};}}
  async function request(method,args,requestId){
    if(!API_URL||API_URL.includes('GANTI-DENGAN'))throw new Error('API belum dikonfigurasi.');
    const callArgs=args.slice();if(requestId)callArgs.push({__atfarmOfflineRequestId:requestId});
    const response=await fetch(API_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'uiCall',method,args:callArgs})});
    let payload;try{payload=await response.json()}catch(e){throw new Error('RESPONS_SERVER_TIDAK_VALID');}
    if(!response.ok||!payload||payload.ok!==true)throw new Error((payload&&payload.error)||'Permintaan ke server gagal.');
    if(READS.has(method)){try{await put('cache',{key:cacheKey(method,args),value:payload.data,savedAt:Date.now()})}catch(e){}}
    return payload.data;
  }
  async function queue(method,args){
    const item={id:(crypto.randomUUID?crypto.randomUUID():'af-'+Date.now()+'-'+Math.random().toString(16).slice(2)),method,args,createdAt:Date.now(),status:'MENUNGGU'};
    await put('queue',item);updateBadge();
    return {__offlineQueued:true,queueId:item.id,message:'Tersimpan di perangkat. Menunggu jaringan untuk dikirim ke server.'};
  }
  let flushing=false;
  async function flush(){
    if(flushing||!navigator.onLine)return {sent:0};flushing=true;let sent=0;
    try{
      const items=(await all('queue')).sort((a,b)=>a.createdAt-b.createdAt);
      for(const item of items){
        try{await request(item.method,item.args,item.id);await del('queue',item.id);sent++;}
        catch(e){item.status='GAGAL';item.lastError=String(e.message||e);item.lastAttempt=Date.now();await put('queue',item);break;}
      }
    }catch(e){console.warn('AT FARM offline sync:',e)}
    finally{flushing=false;updateBadge();}
    if(sent)window.dispatchEvent(new CustomEvent('atfarm-sync-complete',{detail:{sent}}));
    return {sent};
  }
  let badge;
  async function updateBadge(){
    try{const items=await all('queue'),n=items.length;if(!badge&&document.body){badge=document.createElement('div');badge.id='atfarmOfflineStatus';badge.style.cssText='position:fixed;z-index:99999;left:10px;right:10px;bottom:calc(82px + env(safe-area-inset-bottom));padding:9px 12px;border-radius:12px;background:#e8f3ec;color:#174b34;border:1px solid #cfe3d6;box-shadow:0 3px 14px #173b2b20;font:600 12px system-ui;display:flex;align-items:center;justify-content:space-between;gap:8px';document.body.appendChild(badge)}if(!badge)return;badge.innerHTML='';const label=document.createElement('span');label.textContent=!navigator.onLine?'OFFLINE · Data baru disimpan di perangkat':n?('ONLINE · '+n+' data menunggu sinkronisasi'):'ONLINE · Sinkronisasi aktif';const btn=document.createElement('button');btn.type='button';btn.textContent='KIRIM';btn.style.cssText='border:0;border-radius:8px;padding:7px 10px;background:#176b49;color:white;font-weight:800';btn.disabled=!navigator.onLine||!n;btn.onclick=()=>flush();badge.append(label,btn);badge.style.background=!navigator.onLine?'#fff3dc':n?'#fff3dc':'#e8f3ec';badge.style.color=!navigator.onLine||n?'#765014':'#174b34';badge.style.display=(!navigator.onLine||n)?'flex':'none';
    }catch(e){}
  }
  window.atFarmCall=async function(method,...args){
    if(!navigator.onLine){
      if(QUEUEABLE.has(method))return queue(method,args);
      if(READS.has(method)){const c=await cached(method,args);if(c.found)return c.value;throw new Error('OFFLINE_DATA_BELUM_PERNAH_DIMUAT');}
      throw new Error('PERANGKAT_OFFLINE. Tindakan ini memerlukan koneksi internet.');
    }
    try{return await request(method,args,null)}
    catch(e){
      // Only network failures are queued. Business/permission errors are shown, not hidden.
      if(QUEUEABLE.has(method)&&(e instanceof TypeError||/Failed to fetch|NetworkError|Load failed/i.test(String(e.message))))return queue(method,args);
      if(READS.has(method)){const c=await cached(method,args);if(c.found)return c.value;}
      throw e;
    }
  };
  window.atFarmFlushOfflineQueue=flush;
  window.atFarmOfflineQueueCount=async()=> (await all('queue')).length;
  window.addEventListener('online',()=>{updateBadge();flush()});
  window.addEventListener('offline',updateBadge);
  window.addEventListener('visibilitychange',()=>{if(!document.hidden&&navigator.onLine)flush()});
  document.addEventListener('DOMContentLoaded',()=>{updateBadge();if(navigator.onLine)flush()});
})();
