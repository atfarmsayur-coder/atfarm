/**
 * KASIR AT FARM SAYUR — Backend v1 foundation
 * Multi-branch, role-based access, price policy, cashier-safe catalog.
 * This foundation intentionally does not expose purchase cost/profit to cashier.
 */

const APP = {
  VERSION: 'V97-UNIFIED-ADMIN-KASIR-DISCOUNT-READY-ONLINE',
  DB_PROP: 'DB_SPREADSHEET_ID',
  SESSION_HOURS: 12,
  SHEETS: {
    CABANG: ['branchId','branchCode','branchName','address','isActive','createdAt'],
    USERS: ['userId','username','displayName','passwordSalt','passwordHash','role','branchIds','isActive','createdAt'],
    PRODUK: ['productId','sku','productName','category','baseUnit','priceUnit','isActive','createdAt'],
    HARGA_PUSAT: ['priceId','productId','purchasePrice','sellingPrice','effectiveFrom','isActive','updatedAt','updatedBy'],
    HARGA_CABANG: ['branchPriceId','branchId','productId','purchasePrice','sellingPrice','effectiveFrom','isActive','updatedAt','updatedBy'],
    TRANSAKSI: ['transactionId','branchId','receiptNumber','customerLabel','status','paymentStatus','salesTotal','paidTotal','costSnapshotTotal','grossProfitSnapshot','receiptRequested','createdBy','createdAt','updatedAt','cancelReason','syncId'],
    DETAIL_TRANSAKSI: ['detailId','transactionId','productId','productNameSnapshot','quantity','unit','quantityBase','sellingPriceSnapshot','purchasePriceSnapshot','lineSalesTotal','lineCostTotal','lineGrossProfit'],
    PEMBAYARAN: ['paymentId','transactionId','branchId','amount','method','paymentType','createdBy','createdAt','note'],
    PENGELUARAN: ['expenseId','branchId','expenseDate','category','description','amount','createdBy','createdAt'],
    RIWAYAT_HARGA: ['historyId','branchId','productId','priceType','oldValue','newValue','effectiveFrom','changedBy','changedAt'],
    SESSIONS: ['sessionHash','userId','expiresAt','createdAt','isRevoked'],
    PENGATURAN: ['settingKey','settingValue','updatedAt']
  }
};

function doGet(e) {
  const app = e && e.parameter ? String(e.parameter.app || '') : '';
  if (app === 'admin') return HtmlService.createHtmlOutputFromFile('Admin').setTitle('Admin Kasir AT FARM SAYUR').addMetaTag('viewport','width=device-width, initial-scale=1');
  if (app === 'cashier') return HtmlService.createHtmlOutputFromFile('Cashier').setTitle('Kasir AT FARM SAYUR').addMetaTag('viewport','width=device-width, initial-scale=1');
  if (app === 'operational' || app === '') return HtmlService.createHtmlOutputFromFile('Operational').setTitle('Panel Operasional AT FARM SAYUR').addMetaTag('viewport','width=device-width, initial-scale=1');
  return json_({ ok: true, app: 'KASIR AT FARM SAYUR', version: APP.VERSION, message: 'Backend aktif.' });
}

function doPost(e) {
  try {
    const body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const action = String(body.action || '');
    let result;
    if (action === 'uiCall') {
      const method = String(body.method || '');
      const args = Array.isArray(body.args) ? body.args.slice() : [];
      const fn = UI_API_METHODS_[method];
      if (!fn) throw new Error('API_METHOD_NOT_ALLOWED');
      // ID permintaan dari antrean offline mencegah pemrosesan ulang saat retry.
      const tail = args.length ? args[args.length - 1] : null;
      const requestId = tail && tail.__atfarmOfflineRequestId ? String(tail.__atfarmOfflineRequestId) : '';
      if (requestId) args.pop();
      if (requestId) {
        const cache = CacheService.getScriptCache();
        const cacheKey = 'ATFARM_OFFLINE_' + requestId.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 80);
        const prior = cache.get(cacheKey);
        if (prior) result = JSON.parse(prior);
        else {
          const lock = LockService.getScriptLock(); lock.waitLock(20000);
          try {
            const again = cache.get(cacheKey);
            if (again) result = JSON.parse(again);
            else { result = fn.apply(null, args); cache.put(cacheKey, JSON.stringify(result), 21600); }
          } finally { lock.releaseLock(); }
        }
      } else result = fn.apply(null, args);
    } else if (action === 'login') {
      result = login_(body.username, body.password);
    } else {
      const user = requireSession_(body.token);
      switch (action) {
        case 'me': result = publicUser_(user); break;
        case 'cashierCatalog': result = cashierCatalog_(user, body.branchId); break;
        case 'managerDashboard': result = managerDashboard_(user, body.branchId || ''); break;
        case 'listBranches': result = { branches: listBranches_(user) }; break;
        case 'adminOverview': result = adminOverview_(user); break;
        case 'adminListProducts': result = adminListProducts_(user); break;
        case 'adminSaveProduct': result = adminSaveProduct_(user, body.product, body.price); break;
        case 'adminImportProducts': result = adminImportProducts_(user, body.rows || []); break;
        case 'adminSetPrice': result = adminSetPrice_(user, body.productId, body.sellingPrice, body.effectiveFrom); break;
        case 'createSale': result = createSale_(user, body); break;
        case 'addPayment': result = addPayment_(user, body); break;
        case 'listReceivables': result = listReceivables_(user, body.branchId); break;
        case 'adminListTransactions': result = adminListTransactions_(user, body); break;
        case 'adminListStock': result = adminListStock_(user, body.branchId); break;
        case 'adminSetStock': result = adminSetStock_(user, body); break;
        case 'adminReport': result = adminReport_(user, body); break;
        case 'adminCancelSale': result = adminCancelSale_(user, body); break;
        case 'adminAddExpense': result = adminAddExpense_(user, body); break;
        case 'adminListExpenses': result = adminListExpenses_(user, body); break;
        case 'adminListSuppliers': result = adminListSuppliers_(user); break;
        case 'adminSaveSupplier': result = adminSaveSupplier_(user, body); break;
        case 'adminCreatePurchase': result = adminCreatePurchase_(user, body); break;
        case 'adminListPurchases': result = adminListPurchases_(user, body); break;
        case 'adminListStockMovements': result = adminListStockMovements_(user, body); break;
        case 'adminPaySupplier': result = adminPaySupplier_(user, body); break;
        case 'adminListSupplierPayments': result = adminListSupplierPayments_(user, body); break;
        default: throw new Error('ACTION_NOT_SUPPORTED');
      }
    }
    return json_({ ok: true, data: result });
  } catch (err) {
    return json_({ ok: false, error: safeError_(err) });
  }
}

function setupDatabase() {
  const props = PropertiesService.getScriptProperties();
  let id = props.getProperty(APP.DB_PROP);
  let ss;
  if (id) {
    ss = SpreadsheetApp.openById(id);
  } else {
    ss = SpreadsheetApp.create('KASIR AT FARM SAYUR — DATABASE');
    props.setProperty(APP.DB_PROP, ss.getId());
  }
  Object.keys(APP.SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, APP.SHEETS[name].length).setValues([APP.SHEETS[name]]);
      sh.setFrozenRows(1);
    }
  });
  const defaultBranch = getSheet_('CABANG');
  if (defaultBranch.getLastRow() < 2) {
    defaultBranch.appendRow(['BR-001','PUSAT','Toko Pusat','',true,now_()]);
  }
  return { spreadsheetId: ss.getId(), spreadsheetUrl: ss.getUrl(), sheets: Object.keys(APP.SHEETS) };
}


/**
 * V62: Ikat proyek Apps Script ini ke spreadsheet MASTER TOKO PUSAT yang sudah ada.
 * Jalankan satu kali dari editor Apps Script. Tidak menghapus/memindahkan data.
 */
function v62InitializeExistingMaster() {
  const masterId = '18GJ1PK7ta5EElbkL_qfpK1CwYeGQrBKsFyFCK6or57c';
  const ss = SpreadsheetApp.openById(masterId); // Validasi akses sebelum menyimpan konfigurasi.
  const props = PropertiesService.getScriptProperties();
  const current = props.getProperty(APP.DB_PROP);
  if (current && current !== masterId) {
    throw new Error('DB_SPREADSHEET_ID_SUDAH_MENGARAH_KE_DATABASE_LAIN: ' + current +
      '. Cadangkan dan pastikan dahulu sebelum mengganti MASTER.');
  }
  props.setProperty(APP.DB_PROP, masterId);
  Object.keys(APP.SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, APP.SHEETS[name].length).setValues([APP.SHEETS[name]]);
      sh.setFrozenRows(1);
    }
  });
  const branchSheet = ss.getSheetByName('CABANG');
  const branchRows = rowsAsObjectsFromSheet_(branchSheet);
  if (!branchRows.length) branchSheet.appendRow(['BR-001','PUSAT','Toko Pusat','',true,now_()]);
  v62EnsureRegistry_();
  return {ok:true, masterSpreadsheetId:ss.getId(), masterSpreadsheetUrl:ss.getUrl(),
    message:'MASTER TOKO PUSAT berhasil ditautkan. Data yang sudah ada tidak dihapus.'};
}

/**
 * Run manually once from Apps Script editor with a strong password:
 * createInitialAdmin('admin@atfarm.local', 'Replace-With-Strong-Password!')
 */
function createInitialAdmin(username, password) {
  if (!username || !password || String(password).length < 12) {
    throw new Error('USERNAME_REQUIRED_AND_PASSWORD_MIN_12_CHARS');
  }
  const sh = getSheet_('USERS');
  if (sh.getLastRow() > 1) throw new Error('USER_ALREADY_EXISTS');
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const hash = hashPassword_(String(password), salt);
  const userId = 'USR-' + Utilities.getUuid();
  sh.appendRow([userId,String(username).toLowerCase(), 'Admin Pusat',salt,hash,'ADMIN_PUSAT','*',true,now_()]);
  return { userId: userId, username: String(username).toLowerCase(), role: 'ADMIN_PUSAT' };
}

/** Admin-only helper to add a branch from Apps Script editor. */
function adminCreateBranch(branchCode, branchName, address) {
  const sh = getSheet_('CABANG');
  const id = 'BR-' + Utilities.getUuid().slice(0,8).toUpperCase();
  sh.appendRow([id,String(branchCode),String(branchName),String(address || ''),true,now_()]);
  const created = rowsAsObjects_('CABANG').find(b=>String(b.branchId)===id);
  const database = v62CreateOperationalDatabase_(created);
  return { branchId: id, branchName: branchName, database: database };
}

/** Admin-only helper to add a user from Apps Script editor. branchIds is comma-separated. */
function adminCreateUser(username, displayName, password, role, branchIds) {
  const allowed = ['KETUA','MANAGER','ADMIN_CABANG','KASIR'];
  if (allowed.indexOf(role) < 0) throw new Error('INVALID_ROLE');
  if (!password || String(password).length < 12) throw new Error('PASSWORD_MIN_12_CHARS');
  const salt = Utilities.getUuid() + Utilities.getUuid();
  const id = 'USR-' + Utilities.getUuid();
  getSheet_('USERS').appendRow([
    id,String(username).toLowerCase(),String(displayName),salt,hashPassword_(String(password),salt),
    role,String(branchIds || ''),true,now_()
  ]);
  return { userId: id, username: username, role: role };
}

function login_(username, password, allowedRoles) {
  if (!username || !password) throw new Error('USERNAME_PASSWORD_REQUIRED');
  const rows = rowsAsObjects_('USERS');
  const key = String(username).trim().toLowerCase();
  const u = rows.find(r => String(r.username).trim().toLowerCase() === key && truthy_(r.isActive));
  if (!u || hashPassword_(String(password), String(u.passwordSalt)) !== String(u.passwordHash)) {
    throw new Error('LOGIN_INVALID');
  }
  // Role is checked BEFORE a session token is issued.
  if (Array.isArray(allowedRoles) && allowedRoles.indexOf(String(u.role).toUpperCase()) < 0) {
    throw new Error('ROLE_NOT_ALLOWED_FOR_ADMIN_PANEL');
  }
  const token = Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid();
  const tokenHash = sha256_(token);
  const expiry = new Date(Date.now() + APP.SESSION_HOURS * 60 * 60 * 1000);
  getSheet_('SESSIONS').appendRow([tokenHash,u.userId,expiry,now_(),false]);
  return { token: token, expiresAt: expiry.toISOString(), user: publicUser_(u) };
}

function requireSession_(token) {
  if (!token) throw new Error('AUTH_REQUIRED');
  const h = sha256_(String(token));
  const rows = rowsAsObjects_('SESSIONS');
  const s = rows.find(r => String(r.sessionHash) === h && !truthy_(r.isRevoked));
  if (!s || new Date(s.expiresAt).getTime() < Date.now()) throw new Error('SESSION_INVALID_OR_EXPIRED');
  const user = rowsAsObjects_('USERS').find(r => String(r.userId) === String(s.userId) && truthy_(r.isActive));
  if (!user) throw new Error('USER_INACTIVE');
  return user;
}

function publicUser_(u) {
  return {
    userId: String(u.userId),
    username: String(u.username),
    displayName: String(u.displayName),
    role: String(u.role),
    branchIds: String(u.branchIds || '')
  };
}

function listBranches_(user) {
  const branches = rowsAsObjects_('CABANG').filter(b => truthy_(b.isActive));
  if (user.role === 'ADMIN_PUSAT' || user.role === 'KETUA') return branches.map(branchPublic_);
  const allowed = assignedBranchIds_(user);
  return branches.filter(b => allowed.indexOf(String(b.branchId)) >= 0).map(branchPublic_);
}

function branchPublic_(b) {
  return { branchId:String(b.branchId), branchCode:String(b.branchCode), branchName:String(b.branchName) };
}


// ===== V42: KATALOG PRODUK MANDIRI PER CABANG =====
const V42_BRANCH_PRODUCT_HEADERS_ = ['branchProductId','branchId','sku','productName','category','baseUnit','priceUnit','isActive','createdAt','createdBy'];
function ensureBranchProductSheet_(){
  const id=PropertiesService.getScriptProperties().getProperty(APP.DB_PROP); if(!id) throw new Error('DATABASE_NOT_INITIALIZED');
  const targetId=V62_CONTEXT_BRANCH_ID_ ? v62OperationalSpreadsheetId_(V62_CONTEXT_BRANCH_ID_) : id;
  const ss=SpreadsheetApp.openById(targetId); let sh=ss.getSheetByName('PRODUK_CABANG');
  if(!sh){ sh=ss.insertSheet('PRODUK_CABANG'); sh.getRange(1,1,1,V42_BRANCH_PRODUCT_HEADERS_.length).setValues([V42_BRANCH_PRODUCT_HEADERS_]); sh.setFrozenRows(1); }
  else if(sh.getLastRow()===0){sh.getRange(1,1,1,V42_BRANCH_PRODUCT_HEADERS_.length).setValues([V42_BRANCH_PRODUCT_HEADERS_]);sh.setFrozenRows(1);}
  return sh;
}
function v42IsCentralBranch_(branchId){ const b=rowsAsObjects_('CABANG').find(x=>String(x.branchId)===String(branchId)); return !!b && (String(b.branchCode||'').toUpperCase()==='PUSAT' || String(b.branchId)==='BR-001'); }
function v42ProductsForBranch_(branchId){
  if(v42IsCentralBranch_(branchId)) return rowsAsObjects_('PRODUK').filter(p=>truthy_(p.isActive)).map(p=>Object.assign({},p,{_catalogOwner:'PUSAT'}));
  ensureBranchProductSheet_();
  return rowsAsObjects_('PRODUK_CABANG').filter(p=>String(p.branchId)===String(branchId)&&truthy_(p.isActive)).map(p=>({productId:String(p.branchProductId),sku:p.sku,productName:p.productName,category:p.category,baseUnit:p.baseUnit,priceUnit:p.priceUnit,isActive:p.isActive,createdAt:p.createdAt,_catalogOwner:'CABANG'}));
}
function v42FindBranchProduct_(branchId, productId){
  if(v42IsCentralBranch_(branchId)) return rowsAsObjects_('PRODUK').find(p=>String(p.productId)===String(productId)&&truthy_(p.isActive))||null;
  ensureBranchProductSheet_(); const p=rowsAsObjects_('PRODUK_CABANG').find(x=>String(x.branchProductId)===String(productId)&&String(x.branchId)===String(branchId)&&truthy_(x.isActive));
  return p?{productId:String(p.branchProductId),sku:p.sku,productName:p.productName,category:p.category,baseUnit:p.baseUnit,priceUnit:p.priceUnit,isActive:p.isActive,_catalogOwner:'CABANG'}:null;
}
function v42SaveBranchProduct_(user, product, price){
  if(String(user.role).toUpperCase()!=='ADMIN_CABANG') throw new Error('ROLE_FORBIDDEN');
  const branchId=resolveUserBranch_(user,''); if(v42IsCentralBranch_(branchId)) throw new Error('CABANG_CATALOG_NOT_ALLOWED_FOR_CENTRAL');
  product=product||{}; const name=String(product.productName||'').trim(); if(!name) throw new Error('NAMA_PRODUK_WAJIB');
  const unit=String(product.baseUnit||'kg').toLowerCase(), pu=String(product.priceUnit||unit).toLowerCase();
  if(!['kg','gram','pcs','ikat','bungkus'].includes(unit)||!['kg','gram','pcs','ikat','bungkus'].includes(pu)) throw new Error('SATUAN_TIDAK_VALID');
  const sh=ensureBranchProductSheet_(), all=rowsAsObjects_('PRODUK_CABANG'); let id=String(product.productId||'');
  if(id){ const ix=all.findIndex(x=>String(x.branchProductId)===id&&String(x.branchId)===branchId); if(ix<0) throw new Error('PRODUK_CABANG_TIDAK_DITEMUKAN'); const row=ix+2; sh.getRange(row,3,1,6).setValues([[String(product.sku||''),name,String(product.category||'Lainnya'),unit,pu,product.isActive===false?false:true]]); }
  else { id='BPR-'+Utilities.getUuid().slice(0,12).toUpperCase(); sh.appendRow([id,branchId,String(product.sku||''),name,String(product.category||'Lainnya'),unit,pu,true,now_(),String(user.userId)]); }
  if(price!==undefined&&price!==null&&price!==''){ const amount=Number(price); if(!Number.isFinite(amount)||amount<0) throw new Error('HARGA_TIDAK_VALID'); v42SetBranchPrice_(user,branchId,id,0,amount); }
  return {productId:id,branchId,productName:name};
}
function v42SetBranchPrice_(user, branchId, productId, purchasePrice, sellingPrice){
  if(String(user.role).toUpperCase()==='ADMIN_CABANG' && resolveUserBranch_(user,'')!==String(branchId)) throw new Error('BRANCH_ACCESS_DENIED');
  if(!v42FindBranchProduct_(branchId,productId)) throw new Error('PRODUK_TIDAK_DITEMUKAN');
  const buy=Number(purchasePrice||0), sell=Number(sellingPrice); if(!Number.isFinite(buy)||buy<0||!Number.isFinite(sell)||sell<0) throw new Error('HARGA_TIDAK_VALID');
  const sh=getSheet_('HARGA_CABANG'), data=sh.getDataRange().getValues(), h=data[0].map(String), bi=h.indexOf('branchId'),pi=h.indexOf('productId'),ai=h.indexOf('isActive');
  for(let i=1;i<data.length;i++) if(String(data[i][bi])===String(branchId)&&String(data[i][pi])===String(productId)&&truthy_(data[i][ai])) sh.getRange(i+1,ai+1).setValue(false);
  const stamp=now_(); sh.appendRow(['BPH-'+Utilities.getUuid().slice(0,12).toUpperCase(),branchId,productId,buy,sell,stamp,true,stamp,String(user.userId)]);
  getSheet_('RIWAYAT_HARGA').appendRow(['HST-'+Utilities.getUuid().slice(0,12).toUpperCase(),branchId,productId,'BELI/JUAL',0,buy+' / '+sell,stamp,String(user.userId),stamp]);
  return {branchId,productId,purchasePrice:buy,sellingPrice:sell};
}
function v42BranchCatalog_(user, requestedBranchId){
  const branchId=resolveUserBranch_(user,requestedBranchId||'');
  if(String(user.role).toUpperCase()==='ADMIN_CABANG' && resolveUserBranch_(user,'')!==branchId) throw new Error('BRANCH_ACCESS_DENIED');
  const products=v42ProductsForBranch_(branchId), prices=rowsAsObjects_('HARGA_CABANG').filter(x=>String(x.branchId)===branchId&&truthy_(x.isActive));
  return products.map(p=>{const pr=latestPrice_(prices.filter(x=>String(x.productId)===String(p.productId)))||{};return {productId:String(p.productId),sku:String(p.sku||''),productName:String(p.productName||''),category:String(p.category||''),baseUnit:String(p.baseUnit||''),priceUnit:String(p.priceUnit||''),isActive:true,purchasePrice:Number(pr.purchasePrice||0),sellingPrice:Number(pr.sellingPrice||0),priceSource:'CABANG'};});
}
function v42AdminListStock_(user, requestedBranchId){
  const branches=authorizedBranches_(user,requestedBranchId||'');
  const prices=rowsAsObjects_('HARGA_CABANG').filter(x=>truthy_(x.isActive)), out=[];
  branches.forEach(b=>{
    const bid=String(b.branchId),availability=availabilityMap_(bid);
    v42ProductsForBranch_(bid).forEach(p=>{
      const centralPrices=v42IsCentralBranch_(bid)?rowsAsObjects_('HARGA_PUSAT').filter(x=>String(x.productId)===String(p.productId)&&truthy_(x.isActive)):[];
      const pr=latestPrice_(prices.filter(x=>String(x.branchId)===bid&&String(x.productId)===String(p.productId)))||latestPrice_(centralPrices)||{};
      out.push({
        branchId:bid,branchName:String(b.branchName||''),branchCode:String(b.branchCode||''),
        productId:String(p.productId),productName:String(p.productName||''),
        baseUnit:String(p.baseUnit||''),priceUnit:String(p.priceUnit||p.baseUnit||''),
        purchasePrice:Number(pr.purchasePrice||0),sellingPrice:Number(pr.sellingPrice||0),
        priceSource:'CABANG',isReady:availability[String(p.productId)]!==false,
        priceUpdatedAt:pr.updatedAt?String(pr.updatedAt):''
      });
    });
  });
  return out;
}

// ===== V56: STATUS KETERSEDIAAN READY / KOSONG PER CABANG =====
const V56_AVAILABILITY_HEADERS_ = ['branchId','productId','isReady','updatedAt','updatedBy'];
function ensureAvailabilitySheet_(){
  const masterId=PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  if(!masterId) throw new Error('DATABASE_NOT_INITIALIZED');
  const targetId=V62_CONTEXT_BRANCH_ID_ ? v62OperationalSpreadsheetId_(V62_CONTEXT_BRANCH_ID_) : masterId;
  const ss=SpreadsheetApp.openById(targetId);let sh=ss.getSheetByName('KETERSEDIAAN_PRODUK');
  if(!sh){sh=ss.insertSheet('KETERSEDIAAN_PRODUK');sh.getRange(1,1,1,V56_AVAILABILITY_HEADERS_.length).setValues([V56_AVAILABILITY_HEADERS_]);sh.setFrozenRows(1);}
  else if(sh.getLastRow()===0){sh.getRange(1,1,1,V56_AVAILABILITY_HEADERS_.length).setValues([V56_AVAILABILITY_HEADERS_]);sh.setFrozenRows(1);}
  return sh;
}
function availabilityMap_(branchId){
  ensureAvailabilitySheet_();
  const map={};
  rowsAsObjects_('KETERSEDIAAN_PRODUK').filter(x=>String(x.branchId)===String(branchId)).forEach(x=>{map[String(x.productId)] = truthy_(x.isReady);});
  return map;
}
function adminSetProductAvailability_(user, body){
  assertCatalogAdmin_(user); body=body||{};
  const branchId=String(body.branchId||'').trim(), productId=String(body.productId||'').trim();
  if(!branchId||!productId) throw new Error('CABANG_DAN_PRODUK_WAJIB');
  authorizedBranches_(user,branchId);
  if(!v42FindBranchProduct_(branchId,productId)) throw new Error('PRODUK_TIDAK_DITEMUKAN');
  const ready=body.isReady===true || String(body.isReady).toLowerCase()==='true';
  const lock=LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh=ensureAvailabilitySheet_();
    const last=sh.getLastRow(), lastCol=sh.getLastColumn();
    if(lastCol<5) throw new Error('KOLOM_KETERSEDIAAN_PRODUK_TIDAK_LENGKAP');
    const h=sh.getRange(1,1,1,lastCol).getValues()[0].map(v=>String(v).trim());
    const bi=h.indexOf('branchId'),pi=h.indexOf('productId'),ri=h.indexOf('isReady'),ui=h.indexOf('updatedAt'),by=h.indexOf('updatedBy');
    if([bi,pi,ri,ui,by].some(i=>i<0)) throw new Error('HEADER_KETERSEDIAAN_PRODUK_TIDAK_SESUAI');
    let row=0;
    if(last>1){
      const rows=sh.getRange(2,1,last-1,lastCol).getValues();
      for(let i=0;i<rows.length;i++) if(String(rows[i][bi]).trim()===branchId&&String(rows[i][pi]).trim()===productId){row=i+2;break;}
    }
    const stamp=now_();
    if(row){sh.getRange(row,ri+1).setValue(ready);sh.getRange(row,ui+1).setValue(stamp);sh.getRange(row,by+1).setValue(String(user.userId));}
    else {
      const newRow=Array(lastCol).fill('');
      newRow[bi]=branchId;newRow[pi]=productId;newRow[ri]=ready;newRow[ui]=stamp;newRow[by]=String(user.userId);
      sh.appendRow(newRow);
    }
    SpreadsheetApp.flush();
    return {branchId,productId,isReady:ready,updatedAt:stamp};
  } finally { lock.releaseLock(); }
}

function v98CatalogKey_(p){
  // Identitas tampilan yang stabil: ID + SKU + nama + satuan. ID saja tidak cukup
  // untuk membedakan dua baris katalog jika pernah terjadi ID ganda.
  return [p.productId,p.sku,p.productName,p.priceUnit].map(v=>String(v==null?'':v).trim()).join('\u001f');
}

function cashierCatalog_(user, requestedBranchId) {
  if (!['KASIR','ADMIN_CABANG','ADMIN_PUSAT','KETUA','MANAGER'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
  const branchId=resolveUserBranch_(user,requestedBranchId);
  const products=v42ProductsForBranch_(branchId), availability=availabilityMap_(branchId);
  const prices=rowsAsObjects_('HARGA_CABANG').filter(x=>String(x.branchId)===branchId&&truthy_(x.isActive));
  const centralPrices=v42IsCentralBranch_(branchId)?rowsAsObjects_('HARGA_PUSAT').filter(x=>truthy_(x.isActive)):[];
  return products.map(p=>{
    const price=latestPrice_(prices.filter(x=>String(x.productId)===String(p.productId)))||latestPrice_(centralPrices.filter(x=>String(x.productId)===String(p.productId)));
    if(!price) return null;
    const ready=availability[String(p.productId)]!==false;
    return {
      productId:String(p.productId),sku:String(p.sku||''),productName:String(p.productName||''),
      catalogKey:v98CatalogKey_(p),
      category:String(p.category||''),baseUnit:String(p.baseUnit||''),priceUnit:String(p.priceUnit||''),
      sellingPrice:Number(price.sellingPrice||0),priceSource:'CABANG',
      effectiveFrom:String(price.effectiveFrom||''),isReady:ready,canAddToCart:ready
    };
  }).filter(Boolean);
}

function managerDashboard_(user, requestedBranchId) {
  if (!['ADMIN_PUSAT','KETUA','MANAGER'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
  const branches = authorizedBranches_(user, requestedBranchId);
  return {
    generatedAt: now_(),
    scope: user.role === 'MANAGER' ? 'ASSIGNED_BRANCHES' : 'ALL_BRANCHES',
    branches: branches.map(b => v62WithBranch_(String(b.branchId), () => branchSummary_(String(b.branchId))))
  };
}

function branchSummary_(branchId) {
  const tx = rowsAsObjects_('TRANSAKSI').filter(t => String(t.branchId) === branchId && String(t.status) !== 'DIBATALKAN');
  const today = new Date(); today.setHours(0,0,0,0);
  const todayTx = tx.filter(t => new Date(t.createdAt).getTime() >= today.getTime());
  const sum = (arr, key) => arr.reduce((a,r) => a + Number(r[key] || 0), 0);
  const payments = rowsAsObjects_('PEMBAYARAN').filter(p => String(p.branchId) === branchId && new Date(p.createdAt).getTime() >= today.getTime());
  const expenses = rowsAsObjects_('PENGELUARAN').filter(x => String(x.branchId) === branchId && new Date(x.expenseDate).getTime() >= today.getTime());
  const branch = rowsAsObjects_('CABANG').find(b => String(b.branchId) === branchId);
  const sales = sum(todayTx,'salesTotal');
  const cost = sum(todayTx,'costSnapshotTotal');
  const paid = sum(payments,'amount');
  const receivable = todayTx.reduce((a,r) => a + Math.max(0, Number(r.salesTotal||0)-Number(r.paidTotal||0)),0);
  const gross = sales - cost;
  const expense = sum(expenses,'amount');
  return {
    branchId: branchId,
    branchName: branch ? String(branch.branchName) : branchId,
    salesToday: sales,
    cashReceivedToday: paid,
    receivableToday: receivable,
    grossProfitToday: gross,
    operatingExpenseToday: expense,
    estimatedOperatingProfitToday: gross - expense,
    transactionCountToday: todayTx.length
  };
}

function adminOverview_(user) {
  if (String(user.role) !== 'ADMIN_PUSAT') throw new Error('ROLE_FORBIDDEN');
  return managerDashboard_(user, '');
}

function authorizedBranches_(user, requestedBranchId) {
  const all = rowsAsObjects_('CABANG').filter(b => truthy_(b.isActive));
  let allowed = all;
  if (['MANAGER','ADMIN_CABANG','KASIR'].includes(String(user.role||'').toUpperCase())) {
    const ids = assignedBranchIds_(user);
    if (!ids.length || ids.includes('*')) throw new Error('BRANCH_NOT_ASSIGNED');
    allowed = all.filter(b => ids.indexOf(String(b.branchId)) >= 0);
  }
  if (requestedBranchId) {
    allowed = allowed.filter(b => String(b.branchId) === String(requestedBranchId));
    if (!allowed.length) throw new Error('BRANCH_ACCESS_DENIED');
  }
  return allowed;
}

function resolveUserBranch_(user, requestedBranchId) {
  const ids = user.role === 'ADMIN_PUSAT' ? rowsAsObjects_('CABANG').map(b => String(b.branchId)) : assignedBranchIds_(user);
  if (requestedBranchId) {
    if (ids.indexOf(String(requestedBranchId)) < 0) throw new Error('BRANCH_ACCESS_DENIED');
    return String(requestedBranchId);
  }
  if (ids.length !== 1) throw new Error('BRANCH_SELECTION_REQUIRED');
  return ids[0];
}

function assignedBranchIds_(user) {
  const raw = String(user.branchIds || '');
  if (raw === '*') return rowsAsObjects_('CABANG').map(b => String(b.branchId));
  return raw.split(',').map(x => x.trim()).filter(Boolean);
}

function latestPrice_(arr) {
  if (!arr.length) return null;
  arr.sort((a,b) => new Date(b.effectiveFrom).getTime() - new Date(a.effectiveFrom).getTime());
  return arr[0];
}

function rowsAsObjects_(sheetName) {
  const sh = getSheet_(sheetName);
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];
  const headers = values[0].map(String);
  return values.slice(1).filter(row => row.some(v => v !== '')).map(row => {
    const o = {};
    headers.forEach((h,i) => o[h] = row[i]);
    return o;
  });
}

// V62 request-scoped branch database routing. Never route identity/control tables
// (USERS, SESSIONS, CABANG, DATABASE_CABANG) away from the master spreadsheet.
var V62_CONTEXT_BRANCH_ID_ = '';
const V62_OPERATIONAL_SHEETS_ = ['PRODUK','PRODUK_CABANG','HARGA_PUSAT','HARGA_CABANG','TRANSAKSI','DETAIL_TRANSAKSI','PEMBAYARAN','PENGELUARAN','RIWAYAT_HARGA','PENGATURAN','KETERSEDIAAN_PRODUK','PEMBELIAN','DETAIL_PEMBELIAN','PEMBAYARAN_PEMASOK','STOK_MUTASI','PEMASOK'];
function v62WithBranch_(branchId, callback) {
  const bid = String(branchId || '').trim();
  if (!bid) throw new Error('CABANG_AKTIF_WAJIB_DIPILIH');
  const previous = V62_CONTEXT_BRANCH_ID_;
  V62_CONTEXT_BRANCH_ID_ = bid;
  try { return callback(); } finally { V62_CONTEXT_BRANCH_ID_ = previous; }
}
function v62OperationalSpreadsheetId_(branchId) {
  const masterId = PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  if (!masterId) throw new Error('DATABASE_NOT_INITIALIZED_RUN_setupDatabase');
  const master = SpreadsheetApp.openById(masterId);
  const branchRows = master.getSheetByName('CABANG');
  if (branchRows && branchRows.getLastRow() > 1) {
    const bvals=branchRows.getDataRange().getValues(), bh=bvals[0].map(String);
    const bi=bh.indexOf('branchId'), bc=bh.indexOf('branchCode'), bn=bh.indexOf('branchName');
    const central=bvals.slice(1).find(r=>String(r[bi])===String(branchId) &&
      (String(r[bc]).toUpperCase()==='PUSAT'||String(r[bi])==='BR-001'||String(r[bn]).trim().toUpperCase()==='TOKO PUSAT'));
    if(central) return masterId;
  }
  const registry = master.getSheetByName(V62_REGISTRY_SHEET_);
  if (!registry || registry.getLastRow() < 2) throw new Error('DATABASE_CABANG_BELUM_DIPROVISIONING');
  const values = registry.getDataRange().getValues(), headers = values[0].map(String);
  const bi = headers.indexOf('branchId'), si = headers.indexOf('spreadsheetId'), st = headers.indexOf('status');
  const row = values.slice(1).find(r => String(r[bi]) === String(branchId) && String(r[st]) === 'READY');
  if (!row || !row[si]) throw new Error('DATABASE_CABANG_BELUM_SIAP_' + branchId);
  return String(row[si]);
}
function getSheet_(name) {
  const id = PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  if (!id) throw new Error('DATABASE_NOT_INITIALIZED_RUN_setupDatabase');
  let targetId = id;
  if (V62_CONTEXT_BRANCH_ID_ && V62_OPERATIONAL_SHEETS_.indexOf(String(name)) >= 0) {
    targetId = v62OperationalSpreadsheetId_(V62_CONTEXT_BRANCH_ID_);
  }
  const sh = SpreadsheetApp.openById(targetId).getSheetByName(name);
  if (!sh) throw new Error('SHEET_NOT_FOUND_' + name);
  return sh;
}



// ==================== V62 MULTI-DATABASE PROVISIONING ====================
// Master spreadsheet remains the identity/control database. This layer creates
// one operational spreadsheet per branch and records its mapping centrally.
// IMPORTANT: provisioning is deliberately non-destructive; it does NOT move
// legacy transactions automatically. See PETUNJUK_V62 before production cutover.
const V62_REGISTRY_SHEET_ = 'DATABASE_CABANG';
const V62_REGISTRY_HEADERS_ = ['branchId','branchCode','branchName','spreadsheetId','spreadsheetUrl','status','createdAt','updatedAt'];

function v62EnsureRegistry_() {
  const masterId = PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  if (!masterId) throw new Error('DATABASE_MASTER_BELUM_DIBUAT_JALANKAN_setupDatabase');
  const master = SpreadsheetApp.openById(masterId);
  let sh = master.getSheetByName(V62_REGISTRY_SHEET_);
  if (!sh) sh = master.insertSheet(V62_REGISTRY_SHEET_);
  if (sh.getLastRow() === 0) {
    sh.getRange(1,1,1,V62_REGISTRY_HEADERS_.length).setValues([V62_REGISTRY_HEADERS_]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function v62CreateOperationalDatabase_(branch) {
  const registry = v62EnsureRegistry_();
  const masterId = PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  const isCentral = String(branch.branchCode||'').toUpperCase()==='PUSAT' ||
    String(branch.branchId)==='BR-001' || String(branch.branchName||'').trim().toUpperCase()==='TOKO PUSAT';
  if (isCentral) {
    const master = SpreadsheetApp.openById(masterId);
    Object.keys(APP.SHEETS).forEach(name=>{let sh=master.getSheetByName(name);if(!sh)sh=master.insertSheet(name);if(sh.getLastRow()===0){sh.getRange(1,1,1,APP.SHEETS[name].length).setValues([APP.SHEETS[name]]);sh.setFrozenRows(1);}});
    const row=[String(branch.branchId),String(branch.branchCode),String(branch.branchName),masterId,master.getUrl(),'READY',now_(),now_()];
    const all=registry.getDataRange().getValues(), ix=all.findIndex((r,i)=>i>0&&String(r[0])===String(branch.branchId));
    if(ix>0)registry.getRange(ix+1,1,1,row.length).setValues([row]);else registry.appendRow(row);
    return {branchId:String(branch.branchId),spreadsheetId:masterId,spreadsheetUrl:master.getUrl(),created:false,isMaster:true};
  }
  const existing = rowsAsObjectsFromSheet_(registry).find(r => String(r.branchId) === String(branch.branchId));
  if (existing && existing.spreadsheetId) {
    try {
      const old = SpreadsheetApp.openById(String(existing.spreadsheetId));
      return {branchId:String(branch.branchId),spreadsheetId:old.getId(),spreadsheetUrl:old.getUrl(),created:false};
    } catch (e) {
      // Stale/deleted spreadsheet: create a replacement and update the registry.
    }
  }
  const ss = SpreadsheetApp.create('AT FARM SAYUR — OPERASIONAL — ' + String(branch.branchCode || branch.branchId) + ' — ' + String(branch.branchName));
  Object.keys(APP.SHEETS).forEach(name => {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    if (sh.getLastRow() === 0) {
      sh.getRange(1,1,1,APP.SHEETS[name].length).setValues([APP.SHEETS[name]]);
      sh.setFrozenRows(1);
    }
  });
  const extraDefs = {
    KETERSEDIAAN_PRODUK: (typeof V56_AVAILABILITY_HEADERS_ !== 'undefined' ? V56_AVAILABILITY_HEADERS_ : ['branchId','productId','isReady','updatedAt','updatedBy']),
    PEMASOK: ['supplierId','supplierName','phone','address','notes','isActive','createdAt'],
    PEMBAYARAN_PEMASOK: ['paymentId','purchaseId','supplierId','branchId','amount','paymentDate','method','reference','note','createdBy','createdAt'],
    PEMBELIAN: ['purchaseId','branchId','supplierId','invoiceNumber','purchaseDate','totalAmount','paidAmount','paymentStatus','note','createdBy','createdAt'],
    STOK_MUTASI: ['movementId','branchId','productId','movementType','referenceId','quantityIn','quantityOut','balanceAfter','unitCost','movementDate','createdBy','note'],
    MEMBER_PELANGGAN: ['memberId','memberName','phone','address','notes','isActive','createdAt','createdBy'],
    PRODUK_CABANG: (typeof V42_BRANCH_PRODUCT_HEADERS_ !== 'undefined' ? V42_BRANCH_PRODUCT_HEADERS_ : ['branchProductId','branchId','sku','productName','category','baseUnit','priceUnit','isActive','createdAt'])
  };
  Object.keys(extraDefs).forEach(name=>{let sh=ss.getSheetByName(name);if(!sh)sh=ss.insertSheet(name);if(sh.getLastRow()===0){sh.getRange(1,1,1,extraDefs[name].length).setValues([extraDefs[name]]);sh.setFrozenRows(1);}});
  // Seed the new branch database from the corresponding master rows. This is a
  // one-time copy for a newly created DB; it never deletes or moves master data.
  const seedNames=['PRODUK','HARGA_PUSAT','HARGA_CABANG','PRODUK_CABANG','KETERSEDIAAN_PRODUK','MEMBER_PELANGGAN'];
  seedNames.forEach(name=>{
    const src=SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty(APP.DB_PROP)).getSheetByName(name);
    const dst=ss.getSheetByName(name);
    if(!src||!dst||src.getLastRow()<2||dst.getLastRow()>1)return;
    const data=src.getDataRange().getValues(), headers=data[0].map(String);
    const branchCol=headers.indexOf('branchId');
    const rows=data.slice(1).filter(r=>branchCol<0||String(r[branchCol])===String(branch.branchId));
    if(rows.length)dst.getRange(2,1,rows.length,rows[0].length).setValues(rows);
  });
  // Each operational database knows only its own branch.
  const branchSheet = ss.getSheetByName('CABANG');
  branchSheet.appendRow([String(branch.branchId),String(branch.branchCode),String(branch.branchName),String(branch.address || ''),true,now_()]);
  const row = [String(branch.branchId),String(branch.branchCode),String(branch.branchName),ss.getId(),ss.getUrl(),'READY',now_(),now_()];
  if (existing) {
    const all = registry.getDataRange().getValues();
    const ix = all.findIndex((r,i)=>i>0&&String(r[0])===String(branch.branchId));
    if (ix > 0) registry.getRange(ix+1,1,1,row.length).setValues([row]); else registry.appendRow(row);
  } else registry.appendRow(row);
  return {branchId:String(branch.branchId),spreadsheetId:ss.getId(),spreadsheetUrl:ss.getUrl(),created:true};
}

function rowsAsObjectsFromSheet_(sh) {
  const v = sh.getDataRange().getValues();
  if (v.length < 2) return [];
  const h = v[0].map(String);
  return v.slice(1).filter(r=>r.some(x=>x!=='' )).map(r=>{const o={};h.forEach((k,i)=>o[k]=r[i]);return o;});
}

/** Run once after setupDatabase(). Creates a separate operational spreadsheet for every active branch. */
function v62ProvisionBranchDatabases() {
  const masterId = PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  if (!masterId) throw new Error('JALANKAN_setupDatabase_TERLEBIH_DAHULU');
  v62EnsureRegistry_();
  const branches = rowsAsObjects_('CABANG').filter(b=>truthy_(b.isActive));
  const results = branches.map(b=>v62CreateOperationalDatabase_(b));
  const ids = results.map(x=>String(x.spreadsheetId));
  if (new Set(ids).size !== ids.length) throw new Error('DATABASE_CABANG_TIDAK_UNIK');
  return {version:APP.VERSION,masterSpreadsheetId:masterId,provisioned:results.length,uniqueDatabases:true,branches:results,
    note:'Database operasional per cabang telah disiapkan. Data historis tidak dipindahkan otomatis.'};
}

/** Admin helper: provision a newly added branch immediately after adminCreateBranch(). */
function v62ProvisionOneBranch(branchId) {
  const b = rowsAsObjects_('CABANG').find(x=>String(x.branchId)===String(branchId));
  if (!b) throw new Error('BRANCH_NOT_FOUND');
  return v62CreateOperationalDatabase_(b);
}

/** Read-only inventory of master and branch database locations. */
function v62DatabaseStatus() {
  const masterId = PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  const registry = v62EnsureRegistry_();
  return {version:APP.VERSION,masterSpreadsheetId:masterId,masterSpreadsheetUrl:SpreadsheetApp.openById(masterId).getUrl(),
    branches:rowsAsObjectsFromSheet_(registry).map(r=>({branchId:r.branchId,branchCode:r.branchCode,branchName:r.branchName,spreadsheetId:r.spreadsheetId,spreadsheetUrl:r.spreadsheetUrl,status:r.status}))};
}

function hashPassword_(password, salt) { return sha256_(salt + '|' + password); }
function sha256_(s) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8);
  return bytes.map(b => ('0' + ((b + 256) % 256).toString(16)).slice(-2)).join('');
}
function truthy_(v) { return v === true || String(v).toLowerCase() === 'true' || String(v) === '1'; }
function now_() { return new Date().toISOString(); }
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
function safeError_(err) {
  const s = String(err && err.message ? err.message : err);
  return s.replace(/^Error:\s*/, '').slice(0,180);
}


function resetAdminPassword(username, newPassword) {
  if (!newPassword || String(newPassword).length < 12) {
    throw new Error('Password minimal 12 karakter.');
  }

  const sh = getSheet_('USERS');
  const data = sh.getDataRange().getValues();
  const headers = data[0];

  const usernameCol = headers.indexOf('username');
  const saltCol = headers.indexOf('passwordSalt');
  const hashCol = headers.indexOf('passwordHash');
  const roleCol = headers.indexOf('role');

  if ([usernameCol, saltCol, hashCol, roleCol].includes(-1)) {
    throw new Error('Kolom USERS tidak lengkap.');
  }

  for (let i = 1; i < data.length; i++) {
    if (
      String(data[i][usernameCol]).trim().toLowerCase() ===
      String(username).trim().toLowerCase() &&
      String(data[i][roleCol]) === 'ADMIN_PUSAT'
    ) {
      const salt = Utilities.getUuid() + Utilities.getUuid();

      sh.getRange(i + 1, saltCol + 1).setValue(salt);
      sh.getRange(i + 1, hashCol + 1)
        .setValue(hashPassword_(String(newPassword), salt));

      return 'PASSWORD_ADMIN_BERHASIL_DIRESET';
    }
  }

  throw new Error('Akun Admin Pusat tidak ditemukan.');
}

function RUN_RESET_ADMIN() {
  return resetAdminPassword(
    'admin@atfarm.lokal',
    'ATFarmKasir#2026!'
  );
}

function CEK_DATABASE_ADMIN() {
  const id = PropertiesService
    .getScriptProperties()
    .getProperty('DB_SPREADSHEET_ID');

  if (!id) {
    throw new Error('DB_SPREADSHEET_ID BELUM DIATUR');
  }

  const ss = SpreadsheetApp.openById(id);
  const sh = ss.getSheetByName('USERS');

  if (!sh) {
    throw new Error('SHEET USERS TIDAK DITEMUKAN');
  }

  const data = sh.getDataRange().getValues();
  const headers = data[0].map(String);

  const usernameCol = headers.indexOf('username');
  const roleCol = headers.indexOf('role');
  const activeCol = headers.indexOf('isActive');

  const found = data.slice(1).filter(r =>
    String(r[usernameCol]).trim().toLowerCase() ===
    'admin@atfarm.lokal'
  );

  Logger.log('DATABASE ID: ' + id);
  Logger.log('NAMA DATABASE: ' + ss.getName());
  Logger.log('JUMLAH AKUN: ' + (data.length - 1));
  Logger.log('ADMIN DITEMUKAN: ' + found.length);

  if (found.length) {
    Logger.log('ROLE: ' + found[0][roleCol]);
    Logger.log('STATUS AKTIF: ' + found[0][activeCol]);
  }
}

/**
 * PERBAIKAN LOGIN ADMIN KASIR AT FARM SAYUR
 * Jalankan fungsi: FIX_ADMIN_LOGIN_AT_FARM
 */

function FIX_ADMIN_LOGIN_AT_FARM() {
  const USERNAME = 'admin@atfarm.local';
  const PASSWORD_BARU = 'ATFarmKasir#2026!';

  const sh = getSheet_('USERS');
  const data = sh.getDataRange().getValues();

  if (data.length < 2) {
    throw new Error('Belum ada akun dalam sheet USERS.');
  }

  const headers = data[0].map(h =>
    String(h).trim()
  );

  const usernameCol = headers.indexOf('username');
  const saltCol = headers.indexOf('passwordSalt');
  const hashCol = headers.indexOf('passwordHash');
  const roleCol = headers.indexOf('role');
  const activeCol = headers.indexOf('isActive');

  if (
    [usernameCol, saltCol, hashCol, roleCol, activeCol]
      .includes(-1)
  ) {
    throw new Error('Struktur kolom USERS tidak lengkap.');
  }

  let ditemukan = false;

  for (let i = 1; i < data.length; i++) {
    const username = String(data[i][usernameCol])
      .trim()
      .toLowerCase();

    const role = String(data[i][roleCol])
      .trim()
      .toUpperCase();

    if (
      username === USERNAME.toLowerCase() &&
      role === 'ADMIN_PUSAT'
    ) {
      const salt =
        Utilities.getUuid() + Utilities.getUuid();

      const passwordHash =
        hashPassword_(PASSWORD_BARU, salt);

      sh.getRange(i + 1, saltCol + 1).setValue(salt);
      sh.getRange(i + 1, hashCol + 1).setValue(passwordHash);

      if (activeCol >= 0) {
        sh.getRange(i + 1, activeCol + 1).setValue(true);
      }

      ditemukan = true;

      Logger.log('RESET PASSWORD BERHASIL');
      Logger.log('USERNAME: ' + USERNAME);
      Logger.log('ROLE: ' + role);
      Logger.log('STATUS: AKTIF');

      break;
    }
  }

  if (!ditemukan) {
    throw new Error(
      'Akun admin@atfarm.local dengan role ADMIN_PUSAT tidak ditemukan.'
    );
  }

  return 'BERHASIL: PASSWORD ADMIN SUDAH DIATUR ULANG';
}


// ===== ADMIN KATALOG & HARGA =====
function adminListProducts_(user) {
  assertCatalogAdmin_(user);
  if(String(user.role).toUpperCase()==='ADMIN_CABANG'){const b=resolveUserBranch_(user,'');return v42BranchCatalog_(user,b);}
  const products=rowsAsObjects_('PRODUK').filter(p=>truthy_(p.isActive)), prices=rowsAsObjects_('HARGA_PUSAT').filter(x=>truthy_(x.isActive));
  return products.map(p=>{const pr=latestPrice_(prices.filter(x=>String(x.productId)===String(p.productId)))||{};return {productId:String(p.productId),sku:String(p.sku||''),productName:String(p.productName||''),category:String(p.category||''),baseUnit:String(p.baseUnit||''),priceUnit:String(p.priceUnit||''),isActive:true,sellingPrice:Number(pr.sellingPrice||0),purchasePrice:Number(pr.purchasePrice||0),effectiveFrom:String(pr.effectiveFrom||'')};});
}
function assertCatalogAdmin_(user) {
  if (!['ADMIN_PUSAT','KETUA','MANAGER','ADMIN_CABANG'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
}
// Central catalog mutations are restricted to ADMIN_PUSAT. KETUA can monitor all branches,
// but cannot change the master catalog or central price policy.
function assertCentralCatalogAdmin_(user) {
  if (String((user || {}).role || '').toUpperCase() !== 'ADMIN_PUSAT') throw new Error('CENTRAL_CATALOG_ADMIN_ONLY');
}
function adminSaveProduct_(user, product, price) {
  assertCentralCatalogAdmin_(user);
  if (!product || !String(product.productName||'').trim()) throw new Error('NAMA_PRODUK_WAJIB');
  const name=String(product.productName).trim();
  const unit=String(product.baseUnit||'').trim().toLowerCase();
  const priceUnit=String(product.priceUnit||unit).trim().toLowerCase();
  if (!['kg','gram','pcs','ikat','bungkus'].includes(unit) || !['kg','gram','pcs','ikat','bungkus'].includes(priceUnit)) throw new Error('SATUAN_TIDAK_VALID');
  const sh=getSheet_('PRODUK');
  const all=rowsAsObjects_('PRODUK');
  let id=String(product.productId||'');
  if (id) {
    const idx=all.findIndex(x=>String(x.productId)===id);
    if(idx<0) throw new Error('PRODUK_TIDAK_DITEMUKAN');
    const row=idx+2;
    sh.getRange(row,2,1,6).setValues([[String(product.sku||''),name,String(product.category||'Lainnya'),unit,priceUnit,product.isActive===false?false:true]]);
  } else {
    id='PRD-'+Utilities.getUuid().slice(0,12).toUpperCase();
    sh.appendRow([id,String(product.sku||''),name,String(product.category||'Lainnya'),unit,priceUnit,true,now_()]);
  }
  if (price !== undefined && price !== null && price !== '') adminSetPrice_(user,id,Number(price),now_());
  return {productId:id,productName:name};
}
function adminSetPrice_(user, productId, sellingPrice, effectiveFrom) {
  assertCentralCatalogAdmin_(user);
  const id=String(productId||''); const amount=Number(sellingPrice);
  if(!id || !rowsAsObjects_('PRODUK').some(p=>String(p.productId)===id)) throw new Error('PRODUK_TIDAK_DITEMUKAN');
  if(!Number.isFinite(amount)||amount<0) throw new Error('HARGA_TIDAK_VALID');
  const sh=getSheet_('HARGA_PUSAT');
  // Deactivate prior central prices so only the latest active central price is used.
  const values=sh.getDataRange().getValues();
  const headers=values[0].map(String); const pid=headers.indexOf('productId'); const active=headers.indexOf('isActive');
  for(let i=1;i<values.length;i++) if(String(values[i][pid])===id && truthy_(values[i][active])) sh.getRange(i+1,active+1).setValue(false);
  const priceId='HPR-'+Utilities.getUuid().slice(0,12).toUpperCase();
  const date=effectiveFrom?new Date(effectiveFrom):new Date();
  sh.appendRow([priceId,id,0,amount,date,true,now_(),String(user.userId)]);
  getSheet_('RIWAYAT_HARGA').appendRow(['HST-'+Utilities.getUuid().slice(0,12).toUpperCase(),'',id,'JUAL',0,amount,date,String(user.userId),now_()]);
  return {productId:id,sellingPrice:amount,effectiveFrom:date.toISOString()};
}
function adminImportProducts_(user, rows) {
  assertCentralCatalogAdmin_(user);
  if(!Array.isArray(rows)||!rows.length) throw new Error('DATA_IMPOR_KOSONG');
  if(rows.length>500) throw new Error('MAKSIMAL_500_PRODUK_PER_IMPOR');
  const results=[]; let created=0,updated=0;
  rows.forEach(r=>{
    const name=String(r.productName||r.name||'').trim(); if(!name) return;
    const existing=rowsAsObjects_('PRODUK').find(p=>String(p.productName).trim().toLowerCase()===name.toLowerCase());
    const product={productId:existing?String(existing.productId):'',sku:r.sku||'',productName:name,category:r.category||'Lainnya',baseUnit:r.baseUnit||r.unit||'kg',priceUnit:r.priceUnit||r.baseUnit||r.unit||'kg',isActive:true};
    const saved=adminSaveProduct_(user,product,null);
    if(existing) updated++; else created++;
    if(r.sellingPrice!==undefined && r.sellingPrice!=='' && Number(r.sellingPrice)>=0) adminSetPrice_(user,saved.productId,Number(r.sellingPrice),r.effectiveFrom||now_());
    results.push(saved);
  });
  return {created,updated,skipped:rows.length-results.length,items:results};
}

// Admin-panel authentication: only management roles may enter this application.
const ADMIN_PANEL_ROLES_ = ['ADMIN_PUSAT','KETUA','MANAGER','ADMIN_CABANG'];
function requireAdminPanelSession_(token) {
  const user = requireSession_(token);
  if (ADMIN_PANEL_ROLES_.indexOf(String(user.role).toUpperCase()) < 0) {
    throw new Error('ROLE_NOT_ALLOWED_FOR_ADMIN_PANEL');
  }
  return user;
}
function uiLogout(token){
  if (!token) return {ok:true};
  const hash = sha256_(String(token));
  const sh = getSheet_('SESSIONS');
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return {ok:true};
  const headers = values[0].map(String);
  const hashCol = headers.indexOf('sessionHash');
  const revokedCol = headers.indexOf('isRevoked');
  if (hashCol < 0 || revokedCol < 0) throw new Error('SESSION_SCHEMA_INVALID');
  for (let i=1;i<values.length;i++){ if(String(values[i][hashCol])===hash){ sh.getRange(i+1,revokedCol+1).setValue(true); break; } }
  return {ok:true};
}
// Return the canonical deployed Web App URL for reliable mobile navigation.
function uiGetWebAppUrl(){
  const url = ScriptApp.getService().getUrl();
  if (!url) throw new Error('WEB_APP_URL_NOT_AVAILABLE');
  return url;
}
function uiLogin(username,password){ return login_(username,password,ADMIN_PANEL_ROLES_); }
function uiAdminMe(token){ return publicUser_(requireAdminPanelSession_(token)); }
function uiAdminUpdateProfile(token,payload){
  const user=requireAdminPanelSession_(token);
  const name=String((payload||{}).displayName||'').trim();
  if(!name||name.length>80)throw new Error('NAMA_TAMPILAN_TIDAK_VALID');
  const sh=getSheet_('USERS'),data=sh.getDataRange().getValues();
  if(!data.length)throw new Error('USERS_SHEET_EMPTY');
  const h=data[0].map(String),ui=h.indexOf('userId'),di=h.indexOf('displayName');
  if(ui<0||di<0)throw new Error('KOLOM_USERS_TIDAK_LENGKAP');
  const idx=data.findIndex((r,i)=>i>0&&String(r[ui])===String(user.userId));
  if(idx<1)throw new Error('USER_NOT_FOUND');
  sh.getRange(idx+1,di+1).setValue(name);
  return {displayName:name};
}
function uiListProducts(token){ return adminListProducts_(requireAdminPanelSession_(token)); }
function uiSaveProduct(token,product,price){ return adminSaveProduct_(requireAdminPanelSession_(token),product,price); }
function uiImportProducts(token,rows){ return adminImportProducts_(requireAdminPanelSession_(token),rows); }
function uiSetPrice(token,productId,price){ return adminSetPrice_(requireAdminPanelSession_(token),productId,price,now_()); }


/**
 * Public API bridge for the GitHub Pages frontend.
 * Every method is explicitly whitelisted; each existing ui* method retains
 * its own session and role checks. Database schema and business logic unchanged.
 */

// V90: pengaturan aplikasi dan identitas/logo nota disimpan ONLINE per database cabang.
function v90DefaultAppSettings_(){return {paperWidth:'58',printCopies:1,autoPrint:false,showLogo:true,storeName:'AT FARM SAYUR',storeAddress:'',storePhone:'',storeMap:'',receiptTitle:'NOTA PENJUALAN',receiptFooter:'Terima kasih telah berbelanja',showCustomer:true,defaultPayment:'TUNAI',confirmClearCart:true,logoDataUrl:''};}
function v90GetBranchAppSettings_(user, branchId){
  const bid=resolveUserBranch_(user,branchId);
  return v62WithBranch_(bid,function(){
    const rows=rowsAsObjects_('PENGATURAN');
    const row=rows.find(x=>String(x.settingKey)==='APP_SETTINGS_V90');
    let saved={}; try{saved=row?JSON.parse(String(row.settingValue||'{}')):{}}catch(e){}
    return Object.assign(v90DefaultAppSettings_(),saved,{branchId:bid});
  });
}
function v90SaveBranchAppSettings_(user, branchId, settings){
  const role=String(user.role||'').toUpperCase();
  if(!['ADMIN_PUSAT','ADMIN_CABANG','KETUA'].includes(role)) throw new Error('ROLE_FORBIDDEN');
  const bid=resolveUserBranch_(user,branchId);
  const incoming=settings||{};
  return v62WithBranch_(bid,function(){
    const sh=getSheet_('PENGATURAN');
    const values=sh.getDataRange().getValues();
    const headers=(values[0]||[]).map(String);
    const ki=headers.indexOf('settingKey'),vi=headers.indexOf('settingValue'),ui=headers.indexOf('updatedAt');
    if(ki<0||vi<0) throw new Error('KOLOM_PENGATURAN_TIDAK_VALID');
    let row=-1,saved={};
    for(let i=1;i<values.length;i++){
      if(String(values[i][ki])==='APP_SETTINGS_V90'){
        row=i+1;
        try{saved=JSON.parse(String(values[i][vi]||'{}'))||{};}catch(e){saved={};}
        break;
      }
    }
    // Preserve the previously uploaded logo unless the caller explicitly replaces or removes it.
    const x=Object.assign(v90DefaultAppSettings_(),saved,incoming);
    if(!Object.prototype.hasOwnProperty.call(incoming,'logoDataUrl')) x.logoDataUrl=String(saved.logoDataUrl||'');
    x.paperWidth=['58','80','custom'].includes(String(x.paperWidth))?String(x.paperWidth):'58';
    x.printCopies=Math.max(1,Math.min(3,Number(x.printCopies)||1));
    ['autoPrint','showLogo','showCustomer','confirmClearCart'].forEach(k=>x[k]=!!x[k]);
    ['storeName','storeAddress','storePhone','storeMap','receiptTitle','receiptFooter'].forEach(k=>x[k]=String(x[k]||'').slice(0,k==='storeAddress'?300:k==='storeMap'?500:250));
    x.defaultPayment=['TUNAI','TRANSFER','QRIS'].includes(String(x.defaultPayment))?String(x.defaultPayment):'TUNAI';
    x.logoDataUrl=String(x.logoDataUrl||'');
    if(x.logoDataUrl && (!/^data:image\/(png|jpeg|webp);base64,/i.test(x.logoDataUrl)||x.logoDataUrl.length>48000)) throw new Error('LOGO_INVALID_OR_TOO_LARGE_MAX_35KB');
    const json=JSON.stringify(x); if(json.length>49000) throw new Error('PENGATURAN_TERLALU_BESAR');
    const now=now_();
    if(row<0){const newRow=Array(headers.length).fill('');newRow[ki]='APP_SETTINGS_V90';newRow[vi]=json;if(ui>=0)newRow[ui]=now;sh.appendRow(newRow);}
    else{sh.getRange(row,vi+1).setValue(json);if(ui>=0)sh.getRange(row,ui+1).setValue(now);}
    SpreadsheetApp.flush();
    return {ok:true,branchId:bid,settings:Object.assign({},x,{branchId:bid}),updatedAt:now};
  });
}
function uiAdminGetBranchAppSettings(token,branchId){return v90GetBranchAppSettings_(requireAdminPanelSession_(token),branchId);}
function uiAdminSaveBranchAppSettings(token,branchId,settings){return v90SaveBranchAppSettings_(requireAdminPanelSession_(token),branchId,settings);}
function uiCashierGetBranchAppSettings(token,branchId){return v90GetBranchAppSettings_(requireSession_(token),branchId);}

const UI_API_METHODS_ = {
  uiLogin: uiLogin,
  uiAdminMe: uiAdminMe,
  uiAdminUpdateProfile: uiAdminUpdateProfile,
  uiAdminGetBranchAppSettings: uiAdminGetBranchAppSettings,
  uiAdminSaveBranchAppSettings: uiAdminSaveBranchAppSettings,
  uiCashierGetBranchAppSettings: uiCashierGetBranchAppSettings,
  uiListProducts: uiListProducts,
  uiSaveProduct: uiSaveProduct,
  uiImportProducts: uiImportProducts,
  uiSetPrice: uiSetPrice,
  uiLogout: uiLogout,
  uiAdminListStock: uiAdminListStock,
  uiAdminSetProductAvailability: uiAdminSetProductAvailability,
  uiAdminUpdateBranchInventory: uiAdminUpdateBranchInventory,
  uiAdminListTransactions: uiAdminListTransactions,
  uiAdminListSoldItems: uiAdminListSoldItems,
  uiAdminReport: uiAdminReport,
  uiAdminCancelSale: uiAdminCancelSale,
  uiAdminAddExpense: uiAdminAddExpense,
  uiAdminListExpenses: uiAdminListExpenses,
  uiAdminListPurchases: uiAdminListPurchases,
  uiAdminListSupplierPayments: uiAdminListSupplierPayments,
  uiListMembers: uiListMembers,
  uiSaveMember: uiSaveMember,
  uiGetDiscountConfig: uiGetDiscountConfig,
  uiSaveDiscountConfig: uiSaveDiscountConfig,
  uiCashierDiscountQuote: uiCashierDiscountQuote,
  uiCashierLogin: uiCashierLogin,
  uiCashierCatalog: uiCashierCatalog,
  uiCashierBranches: uiCashierBranches,
  uiCreateSale: uiCreateSale,
  uiAddPayment: uiAddPayment,
  uiListReceivables: uiListReceivables,
  uiCashierPurchaseHistory: uiCashierPurchaseHistory,
  uiCashierUpdateProfile: uiCashierUpdateProfile,
  uiV18ListBranches: uiV18ListBranches,
  uiV18SaveBranch: uiV18SaveBranch,
  uiV18ListUsers: uiV18ListUsers,
  uiV18SaveUser: uiV18SaveUser,
  uiBranchCatalog: uiBranchCatalog,
  uiBranchSaveProduct: uiBranchSaveProduct,
  uiBranchUpdatePriceCost: uiBranchUpdatePriceCost,
  uiBranchSetPrice: uiBranchSetPrice,
  uiBranchListStaff: uiBranchListStaff,
  uiBranchSaveStaff: uiBranchSaveStaff
};

function discountDefaults_(){return {memberEnabled:false,memberThreshold:50,memberType:'PERCENT',memberValue:0,bulkEnabled:false,bulkMinSubtotal:0,bulkType:'PERCENT',bulkValue:0};}

function discountSettingKey_(){return 'DISCOUNT_POLICY_V1';}

function discountSettingsSheet_(){let sh=null;try{sh=getSheet_('PENGATURAN')}catch(e){const id=PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);let target=id;if(V62_CONTEXT_BRANCH_ID_&&V62_OPERATIONAL_SHEETS_.indexOf('PENGATURAN')>=0)target=v62OperationalSpreadsheetId_(V62_CONTEXT_BRANCH_ID_);const ss=SpreadsheetApp.openById(target);sh=ss.insertSheet('PENGATURAN');sh.getRange(1,1,1,3).setValues([['settingKey','settingValue','updatedAt']]);sh.setFrozenRows(1);}return sh;}

function ensureTxDiscountColumns_(){
 const sh=getSheet_('TRANSAKSI');let h=sh.getRange(1,1,1,Math.max(1,sh.getLastColumn())).getValues()[0].map(String);
 ['customerId','grossSalesTotal','discountAmount','discountType','discountValue','memberTransactionCountAtSale'].forEach(k=>{if(h.indexOf(k)<0){sh.getRange(1,sh.getLastColumn()+1).setValue(k);h.push(k);}});
 return h;
}

function readDiscountPolicy_(){
  const defaults=discountDefaults_();
  try{discountSettingsSheet_();const rows=rowsAsObjects_('PENGATURAN');const row=rows.find(x=>String(x.settingKey)===discountSettingKey_());if(!row||!row.settingValue)return defaults;return Object.assign(defaults,JSON.parse(String(row.settingValue)));}catch(e){return defaults;}
}

function memberCompletedCount_(memberId){
 if(!memberId)return 0;ensureTxDiscountColumns_();
 return rowsAsObjects_('TRANSAKSI').filter(t=>String(t.customerId||'')===String(memberId)&&String(t.receiptNumber||'')&& !/BATAL|CANCEL/i.test(String(t.status||''))).length;
}

function calculateDiscount_(policy,subtotal,memberId){
 const p=Object.assign(discountDefaults_(),policy||{});const count=memberId?memberCompletedCount_(memberId):0;
 let candidates=[];
 if(p.memberEnabled&&memberId&&count>=Math.max(1,Number(p.memberThreshold)||50))candidates.push({kind:'MEMBER',type:p.memberType,value:Number(p.memberValue)||0});
 if(p.bulkEnabled&&subtotal>=Math.max(0,Number(p.bulkMinSubtotal)||0))candidates.push({kind:'PEMBELIAN_BANYAK',type:p.bulkType,value:Number(p.bulkValue)||0});
 const valid=candidates.map(c=>{let amount=c.type==='AMOUNT'?Math.round(c.value):Math.round(subtotal*c.value/100);return Object.assign(c,{amount:Math.max(0,Math.min(subtotal,amount))});}).sort((a,b)=>b.amount-a.amount);
 const chosen=valid[0]||{kind:'NONE',type:'AMOUNT',value:0,amount:0};
 return {subtotal,discountAmount:chosen.amount,discountKind:chosen.kind,discountType:chosen.type,discountValue:chosen.value,memberTransactionCount:count,memberEligible:!!(p.memberEnabled&&memberId&&count>=Math.max(1,Number(p.memberThreshold)||50)),bulkEligible:!!(p.bulkEnabled&&subtotal>=Math.max(0,Number(p.bulkMinSubtotal)||0)),policy:p};
}

function uiGetDiscountConfig(token,branchId){
 const u=requireSession_(token);if(!['ADMIN_PUSAT','ADMIN_CABANG','KETUA','MANAGER','KASIR'].includes(String(u.role)))throw new Error('ROLE_FORBIDDEN');
 const bid=resolveUserBranch_(u,branchId||'');return v62WithBranch_(bid,()=>({branchId:bid,policy:readDiscountPolicy_()}));
}

function uiSaveDiscountConfig(token,payload){
 const u=requireAdminPanelSession_(token);const p=payload||{};const bid=resolveUserBranch_(u,p.branchId||'');
 if(!['ADMIN_PUSAT','ADMIN_CABANG','KETUA','MANAGER'].includes(String(u.role)))throw new Error('ROLE_FORBIDDEN');
 const policy=Object.assign(discountDefaults_(),p.policy||{});
 ['memberValue','bulkValue','bulkMinSubtotal','memberThreshold'].forEach(k=>{policy[k]=Number(policy[k]);if(!isFinite(policy[k])||policy[k]<0)throw new Error('NILAI_DISKON_TIDAK_VALID');});
 if(!Number.isInteger(policy.memberThreshold)||policy.memberThreshold<1)throw new Error('SYARAT_TRANSAKSI_MEMBER_MINIMAL_1');
 ['memberType','bulkType'].forEach(k=>{policy[k]=String(policy[k]).toUpperCase();if(!['PERCENT','AMOUNT'].includes(policy[k]))throw new Error('JENIS_DISKON_TIDAK_VALID');});
 if(policy.memberType==='PERCENT'&&policy.memberValue>100||policy.bulkType==='PERCENT'&&policy.bulkValue>100)throw new Error('PERSENTASE_MAKSIMAL_100');
 return v62WithBranch_(bid,()=>{const sh=discountSettingsSheet_();const rows=rowsAsObjects_('PENGATURAN');const ix=rows.findIndex(x=>String(x.settingKey)===discountSettingKey_());const values=[discountSettingKey_(),JSON.stringify(policy),now_()];if(ix>=0)sh.getRange(ix+2,1,1,3).setValues([values]);else sh.appendRow(values);return {ok:true,branchId:bid,policy};});
}

function uiCashierDiscountQuote(token,payload){
 const u=requireSession_(token),p=payload||{},bid=resolveUserBranch_(u,p.branchId||'');
 return v62WithBranch_(bid,()=>calculateDiscount_(readDiscountPolicy_(),Math.max(0,Number(p.subtotal)||0),String(p.customerId||'')));
}

/** CASHIER API — multi-cart drafts stay on each device; official sales are stored here. */

/** CASHIER API — multi-cart drafts stay on each device; official sales are stored here. */
function createSale_(user, body) {
  if (!['KASIR','ADMIN_CABANG','ADMIN_PUSAT'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
  const branchId = resolveUserBranch_(user, body.branchId);
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw new Error('CART_EMPTY');
  const syncId = String(body.syncId || Utilities.getUuid());
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const txSheet = getSheet_('TRANSAKSI');
    const existing = rowsAsObjects_('TRANSAKSI').find(x => String(x.syncId) === syncId);
    if (existing) return { transactionId:String(existing.transactionId), receiptNumber:String(existing.receiptNumber), duplicate:true };
    const catalog = cashierCatalog_(user, branchId);
    let total = 0;
    const details = [];
    items.forEach(it => {
      let matches = [];
      // Utamakan catalogKey, tetapi jangan langsung gagal jika format key dari
      // cache/perangkat lama berbeda. Lakukan pencocokan identitas lengkap.
      if (it.catalogKey) matches = catalog.filter(x => v98CatalogKey_(x) === String(it.catalogKey));
      if (matches.length !== 1 && (it.productName || it.sku)) {
        const norm = v => String(v == null ? '' : v).trim().toLocaleLowerCase('id-ID').replace(/\s+/g,' ');
        const byIdentity = catalog.filter(x =>
          norm(x.productName) === norm(it.productName) &&
          norm(x.sku) === norm(it.sku) &&
          (!it.unit || norm(x.priceUnit) === norm(it.unit)) &&
          (!it.productId || String(x.productId) === String(it.productId))
        );
        if (byIdentity.length) matches = byIdentity;
      }
      if (matches.length !== 1 && it.productId) {
        const byId = catalog.filter(x => String(x.productId) === String(it.productId));
        if (byId.length === 1) matches = byId;
      }
      if (matches.length !== 1) {
        const label = String(it.productName || it.sku || it.productId || 'produk tidak dikenal');
        throw new Error(matches.length ? 'PRODUCT_ID_AMBIGUOUS_' + label : 'PRODUCT_NOT_AVAILABLE_' + label + ' — tekan UPDATE DATA lalu pilih ulang produk');
      }
      const p = matches[0];
      if (p.isReady === false) throw new Error('PRODUK_KOSONG_' + p.productName);
      const qty = Number(it.quantity);
      if (!(qty > 0) || !isFinite(qty)) throw new Error('INVALID_QUANTITY');
      const line = Math.round(qty * Number(p.sellingPrice));
      const branchPrices=rowsAsObjects_('HARGA_CABANG').filter(x=>String(x.branchId)===branchId&&String(x.productId)===String(p.productId)&&truthy_(x.isActive));
      const centralPrices=v42IsCentralBranch_(branchId)?rowsAsObjects_('HARGA_PUSAT').filter(x=>String(x.productId)===String(p.productId)&&truthy_(x.isActive)):[];
      const effectiveCost=latestPrice_(branchPrices)||latestPrice_(centralPrices);
      const purchasePrice=Number(effectiveCost && effectiveCost.purchasePrice || 0);
      const lineCost=Math.round(qty*purchasePrice);
      total += line;
      details.push({p:p, qty:qty, line:line, purchasePrice:purchasePrice, lineCost:lineCost});
    });
    ensureTxDiscountColumns_();
    const customerId=String(body.customerId||'');
    const discountQuote=calculateDiscount_(readDiscountPolicy_(),total,customerId);
    const grossSubtotal=total;
    const discountAmount=discountQuote.discountAmount;
    total=Math.max(0,grossSubtotal-discountAmount);
    // Alokasikan diskon secara proporsional ke rincian barang agar laba tetap konsisten.
    if(discountAmount>0&&grossSubtotal>0){
      let allocated=0;
      details.forEach((d,i)=>{
        const share=i===details.length-1?discountAmount-allocated:Math.round(discountAmount*d.line/grossSubtotal);
        allocated+=share;d.line=Math.max(0,d.line-share);
      });
    }
    const tendered = Math.max(0, Number(body.cashReceived !== undefined ? body.cashReceived : body.paidAmount || 0));
    const method = String(body.paymentMethod || 'TUNAI').toUpperCase();
    const paid = Math.min(total, tendered);
    const change = method === 'TUNAI' ? Math.max(0, tendered - total) : 0;
    if(method !== 'TUNAI' && tendered > total) throw new Error('PEMBAYARAN_NON_TUNAI_TIDAK_BOLEH_MELEBIHI_TOTAL');
    const transactionId = 'TX-' + Utilities.getUuid();
    const receipt = 'AT-' + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyyMMdd-HHmmss') + '-' + Math.floor(Math.random()*900+100);
    const stamp = now_();
    const status = paid >= total ? 'SELESAI' : (paid > 0 ? 'BELUM LUNAS' : 'BELUM LUNAS');
    const totalCost=details.reduce((s,d)=>s+d.lineCost,0);
    txSheet.appendRow([transactionId,branchId,receipt,String(body.customerLabel || 'Pelanggan'),status,paid>=total?'LUNAS':'BELUM LUNAS',total,paid,totalCost,total-totalCost,true,user.userId,stamp,stamp,'',syncId]);
    ensureCashChangeColumns_();
    const txCols=ensureTxDiscountColumns_();
    const txRow=txSheet.getLastRow();
    const setTx=(key,value)=>{const ci=txCols.indexOf(key);if(ci>=0)txSheet.getRange(txRow,ci+1).setValue(value);};
    setTx('customerId',customerId);
    setTx('grossSalesTotal',grossSubtotal);
    setTx('discountAmount',discountAmount);
    setTx('discountType',discountQuote.discountKind);
    setTx('discountValue',discountQuote.discountValue);
    setTx('memberTransactionCountAtSale',discountQuote.memberTransactionCount);
    const txHead=txSheet.getRange(1,1,1,txSheet.getLastColumn()).getValues()[0].map(String);
    txSheet.getRange(txSheet.getLastRow(),txHead.indexOf('cashReceived')+1).setValue(tendered);
    txSheet.getRange(txSheet.getLastRow(),txHead.indexOf('changeGiven')+1).setValue(change);
    ensureMemberSheets_();
    const txHeaders=txSheet.getRange(1,1,1,txSheet.getLastColumn()).getValues()[0].map(String);
    const customerIdCol=txHeaders.indexOf('customerId');
    if(customerIdCol>=0 && body.customerId) txSheet.getRange(txSheet.getLastRow(),customerIdCol+1).setValue(String(body.customerId));
    const detailSheet = getSheet_('DETAIL_TRANSAKSI');
    details.forEach(d => detailSheet.appendRow([
      'DT-' + Utilities.getUuid(), transactionId, d.p.productId, d.p.productName,
      d.qty, d.p.priceUnit, quantityToBase_(d.qty,d.p.priceUnit,d.p.baseUnit),
      d.p.sellingPrice, d.purchasePrice, d.line, d.lineCost, d.line-d.lineCost
    ]));
    if (paid > 0) getSheet_('PEMBAYARAN').appendRow([
      'PAY-' + Utilities.getUuid(),transactionId,branchId,paid,String(body.paymentMethod || 'TUNAI'),
      paid>=total?'PELUNASAN':'DP',user.userId,stamp,String(body.paymentNote || '')
    ]);
    return {transactionId:transactionId,receiptNumber:receipt,grossSalesTotal:grossSubtotal,discountAmount:discountAmount,discountKind:discountQuote.discountKind,salesTotal:total,paidTotal:paid,remaining:total-paid,cashReceived:tendered,changeGiven:change,paymentStatus:paid>=total?'LUNAS':'BELUM LUNAS'};
  } finally { lock.releaseLock(); }
}
function addPayment_(user, body) {
  if (!['KASIR','ADMIN_CABANG','ADMIN_PUSAT','MANAGER','KETUA'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
  const txId = String(body.transactionId || '');
  const amount = Number(body.amount || 0);
  if (!txId || !(amount > 0)) throw new Error('INVALID_PAYMENT');
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const sh = getSheet_('TRANSAKSI'), values = sh.getDataRange().getValues(), h = values[0].map(String);
    const ix = k => h.indexOf(k);
    const row = values.findIndex((r,i)=>i>0 && String(r[ix('transactionId')])===txId);
    if (row < 1) throw new Error('TRANSACTION_NOT_FOUND');
    const r = values[row], branchId = String(r[ix('branchId')]);
    if (resolveUserBranch_(user, branchId) !== branchId) throw new Error('BRANCH_ACCESS_DENIED');
    const total = Number(r[ix('salesTotal')]||0), paid = Number(r[ix('paidTotal')]||0);
    if (amount > total-paid) throw new Error('PAYMENT_EXCEEDS_REMAINING');
    const next = paid + amount, stamp = now_();
    getSheet_('PEMBAYARAN').appendRow(['PAY-'+Utilities.getUuid(),txId,branchId,amount,String(body.paymentMethod||'TUNAI'),next>=total?'PELUNASAN':'DP',user.userId,stamp,String(body.note||'')]);
    sh.getRange(row+1,ix('paidTotal')+1).setValue(next);
    sh.getRange(row+1,ix('paymentStatus')+1).setValue(next>=total?'LUNAS':'BELUM LUNAS');
    sh.getRange(row+1,ix('status')+1).setValue(next>=total?'SELESAI':'BELUM LUNAS');
    sh.getRange(row+1,ix('updatedAt')+1).setValue(stamp);
    return {transactionId:txId,paidTotal:next,remaining:total-next,paymentStatus:next>=total?'LUNAS':'BELUM LUNAS'};
  } finally { lock.releaseLock(); }
}
function listReceivables_(user, requestedBranchId) {
  if (!['KASIR','ADMIN_CABANG','ADMIN_PUSAT','MANAGER','KETUA'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
  const branches = authorizedBranches_(user, requestedBranchId || '');
  const ids = branches.map(b=>String(b.branchId));
  return rowsAsObjects_('TRANSAKSI').filter(t=>ids.includes(String(t.branchId)) && Number(t.salesTotal||0)>Number(t.paidTotal||0) && String(t.status)!=='DIBATALKAN')
    .map(t=>({transactionId:String(t.transactionId),receiptNumber:String(t.receiptNumber),customerLabel:String(t.customerLabel),salesTotal:Number(t.salesTotal),paidTotal:Number(t.paidTotal),remaining:Number(t.salesTotal)-Number(t.paidTotal),createdAt:String(t.createdAt)}));
}
function quantityToBase_(qty, fromUnit, baseUnit) {
  const f=String(fromUnit).toLowerCase(), b=String(baseUnit).toLowerCase();
  if (f===b) return qty;
  if (f==='gram' && b==='kg') return qty/1000;
  if (f==='kg' && b==='gram') return qty*1000;
  return qty;
}

/** HtmlService bridge methods for the cashier page. */
function uiCashierLogin(username,password){ return login_(username,password); }
function uiCashierCatalog(token,branchId){ const u=requireSession_(token); return v62WithBranch_(branchId,()=>cashierCatalog_(u,branchId)); }
function uiCashierBranches(token){ return {branches:listBranches_(requireSession_(token))}; }
function uiCreateSale(token,payload){ const u=requireSession_(token), p=payload||{}; return v62WithBranch_(p.branchId,()=>createSale_(u,p)); }
function uiAddPayment(token,payload){ const u=requireSession_(token), p=payload||{}; return v62WithBranch_(p.branchId,()=>addPayment_(u,p)); }
function uiListReceivables(token,branchId){ const u=requireSession_(token); return v62WithBranch_(branchId,()=>listReceivables_(u,branchId)); }
function uiCashierPurchaseHistory(token,branchId){
  const user=requireSession_(token), role=String(user.role||'').toUpperCase();
  if(role!=='KASIR') throw new Error('ROLE_FORBIDDEN');
  const allowed=String(user.branchIds||'').split(',').map(x=>x.trim()).filter(Boolean);
  const bid=String(branchId||'');
  if(!bid || !allowed.includes(bid)) throw new Error('BRANCH_ACCESS_DENIED');
  return v62WithBranch_(bid,()=>rowsAsObjects_('TRANSAKSI').filter(t=>String(t.branchId)===bid && String(t.createdBy)===String(user.userId) && String(t.status)!=='DIBATALKAN')
    .sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,300).map(t=>({transactionId:String(t.transactionId),receiptNumber:String(t.receiptNumber),customerLabel:String(t.customerLabel||'Pelanggan umum'),createdAt:String(t.createdAt),salesTotal:Number(t.salesTotal||0),paidTotal:Number(t.paidTotal||0),remaining:Math.max(0,Number(t.salesTotal||0)-Number(t.paidTotal||0)),paymentStatus:String(t.paymentStatus||'')})));
}
function uiCashierUpdateProfile(token,payload){
  const user=requireSession_(token); if(String(user.role||'').toUpperCase()!=='KASIR') throw new Error('ROLE_FORBIDDEN');
  const name=String((payload||{}).displayName||'').trim(); if(!name||name.length>80) throw new Error('NAMA_TAMPILAN_TIDAK_VALID');
  const sh=getSheet_('USERS'), data=sh.getDataRange().getValues(); if(!data.length) throw new Error('USERS_SHEET_EMPTY');
  const h=data[0].map(String), ui=h.indexOf('userId'), di=h.indexOf('displayName'); if(ui<0||di<0) throw new Error('KOLOM_USERS_TIDAK_LENGKAP');
  const idx=data.findIndex((r,i)=>i>0&&String(r[ui])===String(user.userId)); if(idx<1) throw new Error('USER_NOT_FOUND');
  sh.getRange(idx+1,di+1).setValue(name); return {displayName:name};
}




// ===== AKSES ADMIN CABANG: katalog, harga cabang, dan karyawan bawahan =====
function branchAdminCatalog_(user, requestedBranchId) {
  if(String(user.role).toUpperCase()!=='ADMIN_CABANG') throw new Error('ROLE_FORBIDDEN');
  return v42BranchCatalog_(user,requestedBranchId);
}
function branchAdminSetPrice_(user, productId, sellingPrice) {
  if(String(user.role).toUpperCase()!=='ADMIN_CABANG') throw new Error('ROLE_FORBIDDEN');
  const branchId=resolveUserBranch_(user,''); const current=v42BranchCatalog_(user,branchId).find(p=>String(p.productId)===String(productId));
  if(!current) throw new Error('PRODUK_TIDAK_DITEMUKAN');
  return v42SetBranchPrice_(user,branchId,productId,current.purchasePrice,Number(sellingPrice));
}
function uiBranchSaveProduct(token,product,price){const u=requireAdminPanelSession_(token),bid=resolveUserBranch_(u,'');return v62WithBranch_(bid,()=>v42SaveBranchProduct_(u,product,price));}
function uiBranchUpdatePriceCost(token,productId,purchasePrice,sellingPrice){const user=requireAdminPanelSession_(token),branchId=resolveUserBranch_(user,'');return v62WithBranch_(branchId,()=>v42SetBranchPrice_(user,branchId,productId,purchasePrice,sellingPrice));}

function branchAdminListStaff_(user) {
  if(String(user.role).toUpperCase()!=='ADMIN_CABANG') throw new Error('ROLE_FORBIDDEN');
  const branchId=resolveUserBranch_(user,'');
  return rowsAsObjects_('USERS').filter(u=>String(u.role).toUpperCase()==='KASIR'&&assignedBranchIds_(u).length===1&&assignedBranchIds_(u)[0]===branchId)
    .map(u=>({userId:String(u.userId),username:String(u.username),displayName:String(u.displayName),role:String(u.role),branchIds:String(u.branchIds||''),isActive:truthy_(u.isActive)}));
}
function branchAdminSaveStaff_(user,p) {
  if(String(user.role).toUpperCase()!=='ADMIN_CABANG') throw new Error('ROLE_FORBIDDEN');
  const branchId=resolveUserBranch_(user,''); p=p||{};
  const username=String(p.username||'').trim().toLowerCase(), display=String(p.displayName||'').trim(), password=String(p.password||'');
  if(!/^[a-z0-9._-]{3,50}$/.test(username)) throw new Error('USERNAME_MINIMAL_3_HURUF_TANPA_SPASI');
  if(!display) throw new Error('NAMA_KARYAWAN_WAJIB');
  if(String(p.role||'KASIR').toUpperCase()!=='KASIR') throw new Error('ADMIN_CABANG_HANYA_DAPAT_MEMBUAT_KASIR');
  const all=rowsAsObjects_('USERS');
  if(all.some(x=>String(x.username).toLowerCase()===username&&String(x.userId)!==String(p.userId||''))) throw new Error('USERNAME_SUDAH_DIGUNAKAN');
  const sh=getSheet_('USERS'), values=sh.getDataRange().getValues(), h=values[0].map(String);
  if(p.userId){
    const row=values.findIndex((r,i)=>i>0&&String(r[h.indexOf('userId')])===String(p.userId));
    if(row<1) throw new Error('KARYAWAN_TIDAK_DITEMUKAN');
    const current=all.find(x=>String(x.userId)===String(p.userId));
    const ids=assignedBranchIds_(current||{});
    if(String((current||{}).role).toUpperCase()!=='KASIR'||ids.length!==1||ids[0]!==branchId) throw new Error('HANYA_KASIR_CABANG_SENDIRI_YANG_DAPAT_DIKELOLA');
    const set=(key,val)=>sh.getRange(row+1,h.indexOf(key)+1).setValue(val);
    set('username',username); set('displayName',display); set('branchIds',branchId); set('isActive',p.isActive!==false);
    if(password){if(password.length<10)throw new Error('PASSWORD_MINIMAL_10_KARAKTER');const salt=Utilities.getUuid()+Utilities.getUuid();set('passwordSalt',salt);set('passwordHash',hashPassword_(password,salt));}
    return {userId:p.userId,updated:true};
  }
  if(password.length<10) throw new Error('PASSWORD_MINIMAL_10_KARAKTER');
  const salt=Utilities.getUuid()+Utilities.getUuid(), id='USR-'+Utilities.getUuid();
  sh.appendRow([id,username,display,salt,hashPassword_(password,salt),'KASIR',branchId,true,now_()]);
  return {userId:id,created:true};
}

// ===== STOK, MONITORING TRANSAKSI & LAPORAN ADMIN =====
function adminListStock_(user, requestedBranchId) { assertCatalogAdmin_(user); return v42AdminListStock_(user,requestedBranchId); }

function adminUpdateBranchInventory_(user, body) {
  assertCatalogAdmin_(user);
  body=body||{};
  const branchId=resolveUserBranch_(user,body.branchId);
  const productId=String(body.productId||'');
  const product=v42FindBranchProduct_(branchId,productId);
  if(!product) throw new Error('PRODUK_TIDAK_DITEMUKAN');
  const purchase=Number(body.purchasePrice),selling=Number(body.sellingPrice);
  if(!Number.isFinite(purchase)||purchase<0) throw new Error('HARGA_BELI_TIDAK_VALID');
  if(!Number.isFinite(selling)||selling<0) throw new Error('HARGA_JUAL_TIDAK_VALID');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try {
    ensureV6Sheets_();
    const priceSh=getSheet_('HARGA_CABANG'),priceData=priceSh.getDataRange().getValues(),ph=priceData[0].map(String);
    const pbi=ph.indexOf('branchId'),ppi=ph.indexOf('productId'),pai=ph.indexOf('isActive');
    const central=latestPrice_(rowsAsObjects_('HARGA_PUSAT').filter(x=>String(x.productId)===productId&&truthy_(x.isActive)));
    const currentRows=rowsAsObjects_('HARGA_CABANG').filter(x=>String(x.branchId)===branchId&&String(x.productId)===productId&&truthy_(x.isActive));
    const current=latestPrice_(currentRows)||central||{};
    const oldPurchase=Number(current.purchasePrice||0),oldSelling=Number(current.sellingPrice||0),stamp=now_();
    for(let i=1;i<priceData.length;i++) if(String(priceData[i][pbi])===branchId&&String(priceData[i][ppi])===productId&&truthy_(priceData[i][pai])) priceSh.getRange(i+1,pai+1).setValue(false);
    priceSh.appendRow(['BPH-'+Utilities.getUuid().slice(0,12).toUpperCase(),branchId,productId,purchase,selling,stamp,true,stamp,String(user.userId)]);
    const hist=getSheet_('RIWAYAT_HARGA');
    if(oldPurchase!==purchase) hist.appendRow(['HST-'+Utilities.getUuid().slice(0,12).toUpperCase(),branchId,productId,'BELI',oldPurchase,purchase,stamp,String(user.userId),stamp]);
    if(oldSelling!==selling) hist.appendRow(['HST-'+Utilities.getUuid().slice(0,12).toUpperCase(),branchId,productId,'JUAL',oldSelling,selling,stamp,String(user.userId),stamp]);
    return {branchId,productId,purchasePrice:purchase,sellingPrice:selling,grossMarginPerUnit:selling-purchase,updatedAt:stamp};
  } finally {lock.releaseLock();}
}

function adminListTransactions_(user, body) {
  const role=String(user.role||'').toUpperCase();
  if (!['ADMIN_PUSAT','KETUA','MANAGER','ADMIN_CABANG'].includes(role)) throw new Error('ROLE_FORBIDDEN');
  let ids=[];
  if (role==='ADMIN_CABANG') {
    // SECURITY: branch admins can only see transactions from branches assigned to their own account.
    // Ignore a client request for another branch; if supplied, it must be in the assigned list.
    const rawAssigned=String(user.branchIds||'').trim();
    if (!rawAssigned || rawAssigned==='*') throw new Error('BRANCH_NOT_ASSIGNED');
    const assigned=rawAssigned.split(',').map(x=>x.trim()).filter(Boolean);
    if (!assigned.length) throw new Error('BRANCH_NOT_ASSIGNED');
    if (body.branchId && !assigned.includes(String(body.branchId))) throw new Error('BRANCH_ACCESS_DENIED');
    ids=assigned;
  } else {
    const branches=authorizedBranches_(user,body.branchId||'');
    ids=branches.map(b=>String(b.branchId));
  }
  const from=body.from?new Date(body.from+'T00:00:00').getTime():0;
  const to=body.to?new Date(body.to+'T23:59:59').getTime():Date.now()+86400000;
  const users=rowsAsObjects_('USERS');
  return rowsAsObjects_('TRANSAKSI').filter(t=>ids.includes(String(t.branchId)) && new Date(t.createdAt).getTime()>=from && new Date(t.createdAt).getTime()<=to)
    .sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,500).map(t=>{
      const u=users.find(x=>String(x.userId)===String(t.createdBy));
      return {transactionId:String(t.transactionId),receiptNumber:String(t.receiptNumber),customerLabel:String(t.customerLabel),status:String(t.status),paymentStatus:String(t.paymentStatus),salesTotal:Number(t.salesTotal||0),paidTotal:Number(t.paidTotal||0),remaining:Number(t.salesTotal||0)-Number(t.paidTotal||0),cashier:u?String(u.displayName):String(t.createdBy),createdAt:String(t.createdAt)};
    });
}
function adminReport_(user, body) {
  assertCatalogAdmin_(user);
  body=body||{};
  // All requested branch filters are intersected with the authenticated user's allowed branches.
  const branches=authorizedBranches_(user,body.branchId||'');
  const ids=branches.map(b=>String(b.branchId));
  const fromDate=body.from?new Date(body.from+'T00:00:00'):new Date(0);
  const toDate=body.to?new Date(body.to+'T23:59:59.999'):new Date(Date.now()+86400000);
  const from=fromDate.getTime(), to=toDate.getTime();
  const allUsers=rowsAsObjects_('USERS');
  const allTx=rowsAsObjects_('TRANSAKSI').filter(t=>ids.includes(String(t.branchId))&&String(t.status)!=='DIBATALKAN'&&new Date(t.createdAt).getTime()>=from&&new Date(t.createdAt).getTime()<=to);
  const employeeOptionsMap={};
  allTx.forEach(t=>{const uid=String(t.createdBy||'');const u=allUsers.find(x=>String(x.userId)===uid);if(uid)employeeOptionsMap[uid]={userId:uid,displayName:String(u?u.displayName:uid),username:String(u?u.username:'')};});
  const cashierId=String(body.cashierId||'');
  const tx=cashierId?allTx.filter(t=>String(t.createdBy)===cashierId):allTx;
  const txIds=tx.map(t=>String(t.transactionId));
  const detailRows=rowsAsObjects_('DETAIL_TRANSAKSI').filter(d=>txIds.includes(String(d.transactionId)));
  const byProduct={};
  detailRows.forEach(d=>{
    const key=String(d.productId||'')+'|'+String(d.productNameSnapshot||'')+'|'+String(d.unit||'');
    if(!byProduct[key])byProduct[key]={productId:String(d.productId||''),productName:String(d.productNameSnapshot||'Produk tidak bernama'),unit:String(d.unit||''),quantitySold:0,salesTotal:0,costTotal:0,grossProfit:0,costAvailable:true};
    const x=byProduct[key];x.quantitySold+=Number(d.quantity||0);x.salesTotal+=Number(d.lineSalesTotal||0);
    if(d.lineCostTotal===''||d.lineCostTotal===null||d.lineCostTotal===undefined){x.costAvailable=false;}else{x.costTotal+=Number(d.lineCostTotal||0);}
    if(d.lineGrossProfit!==''&&d.lineGrossProfit!==null&&d.lineGrossProfit!==undefined)x.grossProfit+=Number(d.lineGrossProfit||0);
  });
  const productSummary=Object.keys(byProduct).map(k=>{const x=byProduct[k];return {productId:x.productId,productName:x.productName,unit:x.unit,quantitySold:x.quantitySold,salesTotal:x.salesTotal,grossProfit:x.costAvailable?x.salesTotal-x.costTotal:null,grossProfitAvailable:x.costAvailable};}).sort((a,b)=>b.salesTotal-a.salesTotal);
  const payments=rowsAsObjects_('PEMBAYARAN').filter(p=>ids.includes(String(p.branchId))&&txIds.includes(String(p.transactionId))&&new Date(p.createdAt).getTime()>=from&&new Date(p.createdAt).getTime()<=to);
  const sum=(a,k)=>a.reduce((v,x)=>v+Number(x[k]||0),0);
  const sales=sum(tx,'salesTotal'), paid=sum(payments,'amount');
  const receivable=tx.reduce((v,t)=>v+Math.max(0,Number(t.salesTotal||0)-Number(t.paidTotal||0)),0);
  const expenses=rowsAsObjects_('PENGELUARAN').filter(x=>ids.includes(String(x.branchId))&&new Date(String(x.expenseDate).slice(0,10)+'T00:00:00').getTime()>=from&&new Date(String(x.expenseDate).slice(0,10)+'T00:00:00').getTime()<=to);
  const expenseTotal=sum(expenses,'amount');
  // Pembayaran pembelian/pemasok adalah arus kas keluar untuk persediaan, bukan biaya operasional tambahan.
  const supplierPayments=rowsAsObjects_('PEMBAYARAN_PEMASOK').filter(x=>ids.includes(String(x.branchId))&&new Date(String(x.paymentDate).slice(0,10)+'T00:00:00').getTime()>=from&&new Date(String(x.paymentDate).slice(0,10)+'T23:59:59').getTime()<=to);
  const purchasePaymentTotal=sum(supplierPayments,'amount');
  const costTotal=sum(tx,'costSnapshotTotal');
  const costDataComplete=tx.length>0&&tx.every(t=>t.costSnapshotTotal!==''&&t.costSnapshotTotal!==null&&t.costSnapshotTotal!==undefined);
  const grossProfit=sales-costTotal;
  const byCashier={};
  tx.forEach(t=>{const key=String(t.createdBy||'TIDAK_DIKETAHUI');const u=allUsers.find(x=>String(x.userId)===key);if(!byCashier[key])byCashier[key]={userId:key,cashier:u?String(u.displayName):key,username:u?String(u.username):'',transactionCount:0,salesTotal:0,paidTotal:0,receivable:0};byCashier[key].transactionCount++;byCashier[key].salesTotal+=Number(t.salesTotal||0);byCashier[key].paidTotal+=Number(t.paidTotal||0);byCashier[key].receivable+=Math.max(0,Number(t.salesTotal||0)-Number(t.paidTotal||0));});
  const daily={};
  tx.forEach(t=>{const d=Utilities.formatDate(new Date(t.createdAt),Session.getScriptTimeZone(),'yyyy-MM-dd');if(!daily[d])daily[d]={date:d,sales:0,cost:0,transactions:0};daily[d].sales+=Number(t.salesTotal||0);daily[d].cost+=Number(t.costSnapshotTotal||0);daily[d].transactions++;});
  payments.forEach(p=>{const d=Utilities.formatDate(new Date(p.createdAt),Session.getScriptTimeZone(),'yyyy-MM-dd');if(!daily[d])daily[d]={date:d,sales:0,cost:0,transactions:0};daily[d].paid=(daily[d].paid||0)+Number(p.amount||0);});
  expenses.forEach(x=>{const d=String(x.expenseDate).slice(0,10);if(!daily[d])daily[d]={date:d,sales:0,cost:0,transactions:0};daily[d].expense=(daily[d].expense||0)+Number(x.amount||0);});
  supplierPayments.forEach(x=>{const d=String(x.paymentDate).slice(0,10);if(!daily[d])daily[d]={date:d,sales:0,cost:0,transactions:0};daily[d].supplierPayment=(daily[d].supplierPayment||0)+Number(x.amount||0);});
  const dailyTrend=Object.keys(daily).sort().map(k=>{const x=daily[k];return {date:x.date,sales:x.sales,paid:x.paid||0,cost:x.cost,grossProfit:costDataComplete?(x.sales-x.cost):null,expense:x.expense||0,supplierPayment:x.supplierPayment||0,netAfterExpense:costDataComplete?(x.sales-x.cost-(x.expense||0)-(x.supplierPayment||0)):null,transactions:x.transactions};});
  const branchSummary=branches.map(b=>{
    const btx=allTx.filter(t=>String(t.branchId)===String(b.branchId));
    const bPayments=rowsAsObjects_('PEMBAYARAN').filter(p=>String(p.branchId)===String(b.branchId)&&new Date(p.createdAt).getTime()>=from&&new Date(p.createdAt).getTime()<=to);
    const bexp=expenses.filter(x=>String(x.branchId)===String(b.branchId));
    const bpurchase=supplierPayments.filter(x=>String(x.branchId)===String(b.branchId));
    const bs=sum(btx,'salesTotal'),bc=sum(btx,'costSnapshotTotal'),be=sum(bexp,'amount');
    return {branchId:String(b.branchId),branchCode:String(b.branchCode||''),branchName:String(b.branchName||b.branchId),transactionCount:btx.length,salesTotal:bs,cashReceived:sum(bPayments,'amount'),expenseTotal:be,purchasePaymentTotal:sum(bpurchase,'amount'),grossProfit:bs-bc,grossProfitAvailable:btx.length>0&&btx.every(t=>t.costSnapshotTotal!==''&&t.costSnapshotTotal!==null&&t.costSnapshotTotal!==undefined)};
  });
  // Prior-period comparison uses an equal-length window; it is not mixed into current-period totals.
  const span=Math.max(86400000,toDate.getTime()-fromDate.getTime()+1);
  const prevFrom=new Date(fromDate.getTime()-span),prevTo=new Date(fromDate.getTime()-1);
  const prevTx=rowsAsObjects_('TRANSAKSI').filter(t=>ids.includes(String(t.branchId))&&String(t.status)!=='DIBATALKAN'&&new Date(t.createdAt).getTime()>=prevFrom.getTime()&&new Date(t.createdAt).getTime()<=prevTo.getTime()&&(!cashierId||String(t.createdBy)===cashierId));
  const previousSales=sum(prevTx,'salesTotal');
  const changePct=previousSales>0?((sales-previousSales)/previousSales)*100:null;
  return {
    from:body.from||'',to:body.to||'',transactionCount:tx.length,salesTotal:sales,cashReceived:paid,receivable:receivable,
    expenseTotal:expenseTotal,purchasePaymentTotal:purchasePaymentTotal,totalCashOutflow:expenseTotal+purchasePaymentTotal,netCashAfterExpenses:paid-expenseTotal-purchasePaymentTotal,costTotal:costTotal,grossProfit:grossProfit,
    grossProfitAvailable:costDataComplete,paidTransactions:tx.filter(t=>String(t.paymentStatus)==='LUNAS').length,
    unpaidTransactions:tx.filter(t=>String(t.paymentStatus)!=='LUNAS').length,
    branches:branches.map(b=>String(b.branchName)),branchOptions:branches.map(b=>({branchId:String(b.branchId),branchCode:String(b.branchCode||''),branchName:String(b.branchName||b.branchId)})),
    cashierOptions:Object.keys(employeeOptionsMap).map(k=>employeeOptionsMap[k]).sort((a,b)=>a.displayName.localeCompare(b.displayName)),
    cashierSummary:Object.keys(byCashier).map(k=>byCashier[k]).sort((a,b)=>b.salesTotal-a.salesTotal),
    productSummary:productSummary,
    dailyTrend:dailyTrend,branchSummary:branchSummary,previousSales:previousSales,salesChangePct:changePct,
    cashierFilterApplied:!!cashierId,expenseAllocationNote:cashierId?'Pengeluaran ditampilkan pada tingkat cabang/periode dan tidak dialokasikan per kasir.':''
  };
}

function uiBranchCatalog(token,branchId){const u=requireAdminPanelSession_(token), bid=branchId||resolveUserBranch_(u,'');return v62WithBranch_(bid,()=>branchAdminCatalog_(u,bid));}
function uiBranchSetPrice(token,productId,price){const u=requireAdminPanelSession_(token),bid=resolveUserBranch_(u,'');return v62WithBranch_(bid,()=>branchAdminSetPrice_(u,productId,price));}
function uiBranchListStaff(token){return branchAdminListStaff_(requireAdminPanelSession_(token));}
function uiBranchSaveStaff(token,payload){return branchAdminSaveStaff_(requireAdminPanelSession_(token),payload);}

function uiAdminListStock(token,branchId){
  const u=requireAdminPanelSession_(token), requested=String(branchId||'').trim();
  if(requested) return v62WithBranch_(requested,()=>adminListStock_(u,requested));
  const branches=authorizedBranches_(u,''); let out=[];
  branches.forEach(b=>{const bid=String(b.branchId);const rows=v62WithBranch_(bid,()=>adminListStock_(u,bid));out=out.concat(rows||[]);});
  return out;
}
function uiAdminSetProductAvailability(token,payload){const u=requireAdminPanelSession_(token),p=payload||{};return v62WithBranch_(p.branchId||resolveUserBranch_(u,''),()=>adminSetProductAvailability_(u,p));}
function uiAdminUpdateBranchInventory(token,payload){const u=requireAdminPanelSession_(token),p=payload||{};return v62WithBranch_(p.branchId||resolveUserBranch_(u,''),()=>adminUpdateBranchInventory_(u,p));}
function uiAdminListTransactions(token,payload){
  const u=requireAdminPanelSession_(token),p=Object.assign({},payload||{}), requested=String(p.branchId||'').trim();
  if(requested) return v62WithBranch_(requested,()=>adminListTransactions_(u,p));
  const branches=authorizedBranches_(u,''); let out=[];
  branches.forEach(b=>{const bid=String(b.branchId);const rows=v62WithBranch_(bid,()=>adminListTransactions_(u,Object.assign({},p,{branchId:bid})));out=out.concat(rows||[]);});
  return out.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,500);
}
function uiAdminListSoldItems(token,payload){
  const u=requireAdminPanelSession_(token),p=Object.assign({},payload||{}),requested=String(p.branchId||'').trim();
  const readBranch=(bid)=>v62WithBranch_(bid,()=>adminListSoldItems_(u,Object.assign({},p,{branchId:bid})));
  if(requested)return readBranch(requested);
  const branches=authorizedBranches_(u,'');let out=[];
  branches.forEach(b=>{out=out.concat(readBranch(String(b.branchId))||[]);});
  return out.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,5000);
}
function adminListSoldItems_(user,body){
  assertCatalogAdmin_(user);body=body||{};
  const branches=authorizedBranches_(user,body.branchId||'');
  const ids=branches.map(b=>String(b.branchId));
  const from=body.from?new Date(String(body.from)+'T00:00:00').getTime():0;
  const to=body.to?new Date(String(body.to)+'T23:59:59.999').getTime():Date.now()+86400000;
  const users=rowsAsObjects_('USERS');
  const tx=rowsAsObjects_('TRANSAKSI').filter(t=>ids.includes(String(t.branchId))&&String(t.status)!=='DIBATALKAN'&&new Date(t.createdAt).getTime()>=from&&new Date(t.createdAt).getTime()<=to);
  const txMap={};tx.forEach(t=>txMap[String(t.transactionId)]=t);
  const details=rowsAsObjects_('DETAIL_TRANSAKSI').filter(d=>!!txMap[String(d.transactionId)]).map(d=>{
    const t=txMap[String(d.transactionId)],u=users.find(x=>String(x.userId)===String(t.createdBy));
    return {detailId:String(d.detailId||''),transactionId:String(t.transactionId),branchId:String(t.branchId),createdAt:String(t.createdAt),receiptNumber:String(t.receiptNumber||''),customerLabel:String(t.customerLabel||'Pelanggan umum'),cashier:u?String(u.displayName):String(t.createdBy||'-'),productId:String(d.productId||''),productName:String(d.productNameSnapshot||'Produk tidak bernama'),quantity:Number(d.quantity||0),unit:String(d.unit||''),sellingPrice:Number(d.sellingPriceSnapshot||0),lineSalesTotal:Number(d.lineSalesTotal||0),purchasePrice:Number(d.purchasePriceSnapshot||0),lineCostTotal:d.lineCostTotal===''||d.lineCostTotal===null||d.lineCostTotal===undefined?null:Number(d.lineCostTotal),lineGrossProfit:d.lineGrossProfit===''||d.lineGrossProfit===null||d.lineGrossProfit===undefined?null:Number(d.lineGrossProfit)};
  });
  return details.sort((a,b)=>new Date(b.createdAt)-new Date(a.createdAt)).slice(0,5000);
}

function uiAdminReport(token,payload){
  const u=requireAdminPanelSession_(token),p=Object.assign({},payload||{}), requested=String(p.branchId||'').trim();
  if(requested) return v62WithBranch_(requested,()=>adminReport_(u,Object.assign({},p,{branchId:requested})));
  // Pilihan kosong berarti SEMUA cabang yang memang diizinkan untuk akun ini.
  // Setiap cabang dibaca dari spreadsheet operasionalnya sendiri, bukan dari master saja.
  const branches=authorizedBranches_(u,'');
  const reports=branches.map(b=>v62WithBranch_(String(b.branchId),()=>adminReport_(u,Object.assign({},p,{branchId:String(b.branchId)}))));
  return v62MergeAdminReports_(reports,branches,p);
}
function v62MergeAdminReports_(reports,branches,filters){
  const sum=(key)=>reports.reduce((n,r)=>n+Number(r[key]||0),0);
  const mergeRows=(key,groupKey,fields)=>{
    const map={};
    reports.forEach(r=>(r[key]||[]).forEach(x=>{
      const k=String(x[groupKey]||''); if(!map[k]){map[k]=Object.assign({},x);fields.forEach(f=>{if(typeof x[f]==='number')map[k][f]=0;});}
      fields.forEach(f=>{if(typeof x[f]==='number')map[k][f]+=Number(x[f]||0);});
    }));
    return Object.keys(map).map(k=>map[k]);
  };
  const dailyMap={};
  reports.forEach(r=>(r.dailyTrend||[]).forEach(x=>{const k=String(x.date);if(!dailyMap[k])dailyMap[k]={date:k,sales:0,paid:0,cost:0,expense:0,supplierPayment:0,transactions:0,grossProfitAvailable:true};const d=dailyMap[k];['sales','paid','cost','expense','supplierPayment','transactions'].forEach(f=>d[f]+=Number(x[f]||0));if(x.grossProfit===null||x.grossProfit===undefined)d.grossProfitAvailable=false;}));
  const dailyTrend=Object.keys(dailyMap).sort().map(k=>{const d=dailyMap[k];return {date:d.date,sales:d.sales,paid:d.paid,cost:d.cost,grossProfit:d.grossProfitAvailable?d.sales-d.cost:null,expense:d.expense,supplierPayment:d.supplierPayment,netAfterExpense:d.grossProfitAvailable?d.sales-d.cost-d.expense:null,transactions:d.transactions};});
  const txCount=sum('transactionCount'), sales=sum('salesTotal'), previous=sum('previousSales');
  const branchSummary=reports.reduce((a,r)=>a.concat(r.branchSummary||[]),[]);
  const productSummary=mergeRows('productSummary','productId',['quantitySold','salesTotal','grossProfit']);
  productSummary.forEach(x=>{const matches=reports.flatMap(r=>r.productSummary||[]).filter(y=>String(y.productId)===String(x.productId));x.grossProfitAvailable=matches.length>0&&matches.every(y=>y.grossProfitAvailable!==false);if(!x.grossProfitAvailable)x.grossProfit=null;});
  const cashierSummary=mergeRows('cashierSummary','userId',['transactionCount','salesTotal','paidTotal','receivable']);
  cashierSummary.sort((a,b)=>Number(b.salesTotal||0)-Number(a.salesTotal||0));
  const cashierMap={};reports.forEach(r=>(r.cashierOptions||[]).forEach(x=>cashierMap[String(x.userId)] = x));
  const complete=reports.every(r=>r.grossProfitAvailable!==false);
  return {from:filters.from||'',to:filters.to||'',transactionCount:txCount,salesTotal:sales,cashReceived:sum('cashReceived'),receivable:sum('receivable'),expenseTotal:sum('expenseTotal'),purchasePaymentTotal:sum('purchasePaymentTotal'),totalCashOutflow:sum('totalCashOutflow'),netCashAfterExpenses:sum('netCashAfterExpenses'),costTotal:sum('costTotal'),grossProfit:complete?sales-sum('costTotal'):null,grossProfitAvailable:complete,paidTransactions:sum('paidTransactions'),unpaidTransactions:sum('unpaidTransactions'),branches:branches.map(b=>String(b.branchName||b.branchId)),branchOptions:branches.map(b=>({branchId:String(b.branchId),branchCode:String(b.branchCode||''),branchName:String(b.branchName||b.branchId)})),cashierOptions:Object.keys(cashierMap).map(k=>cashierMap[k]).sort((a,b)=>String(a.displayName).localeCompare(String(b.displayName))),cashierSummary:cashierSummary,productSummary:productSummary,dailyTrend:dailyTrend,branchSummary:branchSummary,previousSales:previous,salesChangePct:previous>0?((sales-previous)/previous)*100:null,cashierFilterApplied:!!filters.cashierId,expenseAllocationNote:filters.cashierId?'Pengeluaran ditampilkan pada tingkat cabang/periode dan tidak dialokasikan per kasir.':''};
}


// ===== PEMBATALAN TERKENDALI & PENGELUARAN =====
function adminCancelSale_(user, body) {
  if (!['ADMIN_PUSAT','KETUA','MANAGER'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
  const txId=String(body.transactionId||''), reason=String(body.reason||'').trim();
  if(!txId || reason.length<5) throw new Error('ALASAN_PEMBATALAN_WAJIB');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try {
    const tx=getSheet_('TRANSAKSI'), vals=tx.getDataRange().getValues(), h=vals[0].map(String);
    const ix=k=>h.indexOf(k), row=vals.findIndex((r,i)=>i>0&&String(r[ix('transactionId')])===txId);
    if(row<1)throw new Error('TRANSACTION_NOT_FOUND');
    const r=vals[row], branchId=String(r[ix('branchId')]);
    resolveUserBranch_(user,branchId);
    if(String(r[ix('status')])==='DIBATALKAN')throw new Error('TRANSACTION_ALREADY_CANCELLED');
    if(Number(r[ix('paidTotal')]||0)>0)throw new Error('REFUND_REQUIRED_BEFORE_CANCEL');
    // READY/KOSONG tidak memakai saldo jumlah stok; pembatalan transaksi tidak mengubah status barang.
    tx.getRange(row+1,ix('status')+1).setValue('DIBATALKAN');
    tx.getRange(row+1,ix('cancelReason')+1).setValue(reason);
    tx.getRange(row+1,ix('updatedAt')+1).setValue(now_());
    return {transactionId:txId,status:'DIBATALKAN',stockRestored:false};
  } finally {lock.releaseLock();}
}
function adminAddExpense_(user, body) {
  if(!['ADMIN_PUSAT','KETUA','MANAGER','ADMIN_CABANG'].includes(String(user.role)))throw new Error('ROLE_FORBIDDEN');
  const branchId=resolveUserBranch_(user,body.branchId);
  const amount=Number(body.amount||0), category=String(body.category||'').trim(), desc=String(body.description||'').trim();
  if(!(amount>0)||!category||!desc)throw new Error('DATA_PENGELUARAN_TIDAK_VALID');
  const id='EXP-'+Utilities.getUuid(), date=String(body.expenseDate||Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyy-MM-dd'));
  getSheet_('PENGELUARAN').appendRow([id,branchId,date,category,desc,amount,user.userId,now_()]);
  return {expenseId:id,branchId,amount};
}
function adminListExpenses_(user, body) {
  if(!['ADMIN_PUSAT','KETUA','MANAGER','ADMIN_CABANG'].includes(String(user.role)))throw new Error('ROLE_FORBIDDEN');
  const branches=authorizedBranches_(user,body.branchId||''), ids=branches.map(b=>String(b.branchId));
  const from=body.from?new Date(body.from+'T00:00:00').getTime():0,to=body.to?new Date(body.to+'T23:59:59').getTime():Date.now()+86400000;
  return rowsAsObjects_('PENGELUARAN').filter(x=>ids.includes(String(x.branchId))&&new Date(x.expenseDate).getTime()>=from&&new Date(x.expenseDate).getTime()<=to)
    .sort((a,b)=>new Date(b.expenseDate)-new Date(a.expenseDate)).map(x=>({expenseId:String(x.expenseId),branchId:String(x.branchId),expenseDate:String(x.expenseDate),category:String(x.category),description:String(x.description),amount:Number(x.amount||0)}));
}
function uiAdminCancelSale(token,payload){const u=requireAdminPanelSession_(token),p=payload||{};return v62WithBranch_(p.branchId||resolveUserBranch_(u,''),()=>adminCancelSale_(u,p));}
function uiAdminAddExpense(token,payload){const u=requireAdminPanelSession_(token),p=payload||{};return v62WithBranch_(p.branchId||resolveUserBranch_(u,''),()=>adminAddExpense_(u,p));}
function uiAdminListExpenses(token,payload){const u=requireAdminPanelSession_(token),p=payload||{};return v62WithBranch_(p.branchId||resolveUserBranch_(u,''),()=>adminListExpenses_(u,p));}


// ===== V6: PEMASOK, PEMBELIAN, STOK MASUK & KARTU MUTASI =====
function ensureV6Sheets_() {
  const defs = {
    PEMASOK: ['supplierId','supplierName','phone','address','notes','isActive','createdAt'],
    PEMBAYARAN_PEMASOK: ['paymentId','purchaseId','supplierId','branchId','amount','paymentDate','method','reference','note','createdBy','createdAt'],
    PEMBELIAN: ['purchaseId','branchId','supplierId','invoiceNumber','purchaseDate','totalAmount','paidAmount','paymentStatus','note','createdBy','createdAt'],
  };
  const masterId=PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  if(!masterId) throw new Error('DATABASE_NOT_INITIALIZED');
  const targetId=V62_CONTEXT_BRANCH_ID_ ? v62OperationalSpreadsheetId_(V62_CONTEXT_BRANCH_ID_) : masterId;
  const ss=SpreadsheetApp.openById(targetId);
  Object.keys(defs).forEach(n=>{let sh=ss.getSheetByName(n);if(!sh){sh=ss.insertSheet(n);sh.getRange(1,1,1,defs[n].length).setValues([defs[n]]);sh.setFrozenRows(1);}else if(sh.getLastRow()===0){sh.getRange(1,1,1,defs[n].length).setValues([defs[n]]);sh.setFrozenRows(1);}});
}
function assertPurchaseAdmin_(user) {
  if(!['ADMIN_PUSAT','KETUA','MANAGER','ADMIN_CABANG'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
  ensureV6Sheets_();
}
function adminListSuppliers_(user) {
  assertPurchaseAdmin_(user);
  return rowsAsObjects_('PEMASOK').filter(x=>truthy_(x.isActive)).map(x=>({
    supplierId:String(x.supplierId),supplierName:String(x.supplierName),phone:String(x.phone||''),address:String(x.address||''),notes:String(x.notes||'')
  }));
}
function adminSaveSupplier_(user, body) {
  if(!['ADMIN_PUSAT','KETUA','MANAGER','ADMIN_CABANG'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
  const name=String(body.supplierName||'').trim();
  if(!name) throw new Error('NAMA_PEMASOK_WAJIB');
  const sh=getSheet_('PEMASOK'), all=rowsAsObjects_('PEMASOK');
  const id=String(body.supplierId||'')||'SUP-'+Utilities.getUuid().slice(0,12).toUpperCase();
  const found=all.findIndex(x=>String(x.supplierId)===id);
  const row=[id,name,String(body.phone||''),String(body.address||''),String(body.notes||''),true,now_()];
  if(found>=0) sh.getRange(found+2,1,1,row.length).setValues([row]); else sh.appendRow(row);
  return {supplierId:id,supplierName:name};
}
// Input pembelian yang menambah saldo STOK_CABANG telah dihapus.
// Belanja/kulakan dicatat melalui modul Pengeluaran dan harga modal per cabang.
function adminListPurchases_(user, body) {
  assertPurchaseAdmin_(user);
  const branches=authorizedBranches_(user,body.branchId||''), ids=branches.map(b=>String(b.branchId));
  const from=body.from?new Date(body.from+'T00:00:00').getTime():0;
  const to=body.to?new Date(body.to+'T23:59:59').getTime():Date.now()+86400000;
  const suppliers=rowsAsObjects_('PEMASOK');
  return rowsAsObjects_('PEMBELIAN').filter(p=>ids.includes(String(p.branchId))&&new Date(p.purchaseDate).getTime()>=from&&new Date(p.purchaseDate).getTime()<=to)
    .sort((a,b)=>new Date(b.purchaseDate)-new Date(a.purchaseDate)).slice(0,500).map(p=>({
      purchaseId:String(p.purchaseId),branchId:String(p.branchId),supplier:(suppliers.find(s=>String(s.supplierId)===String(p.supplierId))||{}).supplierName||'',
      invoiceNumber:String(p.invoiceNumber||''),purchaseDate:String(p.purchaseDate),totalAmount:Number(p.totalAmount||0),paidAmount:Number(p.paidAmount||0),
      remaining:Number(p.totalAmount||0)-Number(p.paidAmount||0),paymentStatus:String(p.paymentStatus),note:String(p.note||'')
    }));
}
function adminListStockMovements_(user, body) {
  assertPurchaseAdmin_(user);
  const branches=authorizedBranches_(user,body.branchId||''), ids=branches.map(b=>String(b.branchId));
  const rows=rowsAsObjects_('STOK_MUTASI').filter(m=>ids.includes(String(m.branchId)))
    .sort((a,b)=>new Date(b.movementDate)-new Date(a.movementDate)).slice(0,500);
  const productMap={};
  branches.forEach(b=>v42ProductsForBranch_(String(b.branchId)).forEach(p=>{productMap[String(p.productId)]=String(p.productName||'');}));
  return rows.map(m=>({movementId:String(m.movementId),movementType:String(m.movementType),productName:productMap[String(m.productId)]||'',quantityIn:Number(m.quantityIn||0),quantityOut:Number(m.quantityOut||0),balanceAfter:Number(m.balanceAfter||0),unitCost:Number(m.unitCost||0),movementDate:String(m.movementDate),note:String(m.note||'')}));
}
function uiAdminListSuppliers(token,branchId){const u=requireAdminPanelSession_(token),bid=branchId||resolveUserBranch_(u,'');return v62WithBranch_(bid,()=>adminListSuppliers_(u));}
function uiAdminSaveSupplier(token,payload){const u=requireAdminPanelSession_(token),p=payload||{},bid=p.branchId||resolveUserBranch_(u,'');return v62WithBranch_(bid,()=>adminSaveSupplier_(u,p));}
function uiAdminCreatePurchase(token,payload){const u=requireAdminPanelSession_(token),p=payload||{};return v62WithBranch_(p.branchId||resolveUserBranch_(u,''),()=>adminCreatePurchase_(u,p));}
function uiAdminListPurchases(token,payload){const u=requireAdminPanelSession_(token),p=payload||{};return v62WithBranch_(p.branchId||resolveUserBranch_(u,''),()=>adminListPurchases_(u,p));}
function uiAdminListStockMovements(token,payload){const u=requireAdminPanelSession_(token),p=payload||{};return v62WithBranch_(p.branchId||resolveUserBranch_(u,''),()=>adminListStockMovements_(u,p));}

function adminPaySupplier_(user, body) {
  assertPurchaseAdmin_(user);
  const purchaseId=String(body.purchaseId||'');
  const amount=Number(body.amount||0);
  if(!(amount>0)) throw new Error('NOMINAL_PEMBAYARAN_HARUS_POSITIF');
  const sh=getSheet_('PEMBELIAN'), purchases=rowsAsObjects_('PEMBELIAN');
  const idx=purchases.findIndex(p=>String(p.purchaseId)===purchaseId);
  if(idx<0) throw new Error('PEMBELIAN_TIDAK_DITEMUKAN');
  const p=purchases[idx];
  resolveUserBranch_(user,String(p.branchId));
  const due=Number(p.totalAmount||0)-Number(p.paidAmount||0);
  if(amount>due) throw new Error('PEMBAYARAN_MELEBIHI_SISA_UTANG');
  const lock=LockService.getScriptLock();lock.waitLock(20000);
  try {
    getSheet_('PEMBAYARAN_PEMASOK').appendRow(['SPAY-'+Utilities.getUuid(),purchaseId,String(p.supplierId),String(p.branchId),amount,String(body.paymentDate||Utilities.formatDate(new Date(),Session.getScriptTimeZone(),'yyyy-MM-dd')),String(body.method||'TUNAI'),String(body.reference||''),String(body.note||''),user.userId,now_()]);
    const newPaid=Number(p.paidAmount||0)+amount, total=Number(p.totalAmount||0);
    const values=sh.getDataRange().getValues(), headers=values[0].map(String);
    const row=values.findIndex((r,n)=>n>0&&String(r[headers.indexOf('purchaseId')])===purchaseId);
    if(row<1) throw new Error('PEMBELIAN_TIDAK_DITEMUKAN');
    sh.getRange(row+1,headers.indexOf('paidAmount')+1).setValue(newPaid);
    sh.getRange(row+1,headers.indexOf('paymentStatus')+1).setValue(newPaid>=total?'LUNAS':'DP');
    return {purchaseId,paidAmount:newPaid,remaining:total-newPaid,paymentStatus:newPaid>=total?'LUNAS':'DP'};
  } finally {lock.releaseLock();}
}
function adminListSupplierPayments_(user, body) {
  assertPurchaseAdmin_(user);
  const branches=authorizedBranches_(user,body.branchId||''), ids=branches.map(b=>String(b.branchId));
  const suppliers=rowsAsObjects_('PEMASOK'), purchases=rowsAsObjects_('PEMBELIAN');
  return rowsAsObjects_('PEMBAYARAN_PEMASOK').filter(x=>ids.includes(String(x.branchId)))
    .sort((a,b)=>new Date(b.paymentDate)-new Date(a.paymentDate)).slice(0,500).map(x=>({
      paymentId:String(x.paymentId),purchaseId:String(x.purchaseId),branchId:String(x.branchId),supplier:(suppliers.find(s=>String(s.supplierId)===String(x.supplierId))||{}).supplierName||'',
      amount:Number(x.amount||0),paymentDate:String(x.paymentDate),method:String(x.method||''),reference:String(x.reference||''),note:String(x.note||'')
    }));
}
function uiAdminPaySupplier(token,payload){const u=requireAdminPanelSession_(token),p=payload||{};return v62WithBranch_(p.branchId||resolveUserBranch_(u,''),()=>adminPaySupplier_(u,p));}
function uiAdminListSupplierPayments(token,payload){const u=requireAdminPanelSession_(token),p=payload||{};return v62WithBranch_(p.branchId||resolveUserBranch_(u,''),()=>adminListSupplierPayments_(u,p));}

// ===== V8: MEMBER PELANGGAN OPSIONAL =====
function ensureMemberSheets_(){
  // MEMBER_PELANGGAN adalah master/global identity data: selalu di MASTER.
  const masterId=PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  if(!masterId) throw new Error('DATABASE_NOT_INITIALIZED');
  const ss=SpreadsheetApp.openById(masterId);
  let sh=ss.getSheetByName('MEMBER_PELANGGAN');
  if(!sh){
    sh=ss.insertSheet('MEMBER_PELANGGAN');
    sh.getRange(1,1,1,8).setValues([['memberId','memberName','phone','address','notes','isActive','createdAt','createdBy']]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function uiListMembersCore_(token, query){
  const user=requireSession_(token);
  if(!['KASIR','ADMIN_CABANG','ADMIN_PUSAT','KETUA','MANAGER'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
  ensureMemberSheets_();
  const q=String(query||'').trim().toLowerCase();
  return rowsAsObjects_('MEMBER_PELANGGAN').filter(m=>truthy_(m.isActive)&&(!q||String(m.memberName).toLowerCase().includes(q)||String(m.phone).includes(q)))
   .slice(0,30).map(m=>({memberId:String(m.memberId),memberName:String(m.memberName),phone:String(m.phone||'')}));
}
function uiSaveMemberCore_(token,payload){
  const user=requireSession_(token);
  if(!['KASIR','ADMIN_CABANG','ADMIN_PUSAT','KETUA','MANAGER'].includes(String(user.role))) throw new Error('ROLE_FORBIDDEN');
  ensureMemberSheets_();
  const name=String(payload.memberName||'').trim(), phone=String(payload.phone||'').trim();
  if(!name||!phone) throw new Error('NAMA_DAN_NOMOR_TELEPON_WAJIB');
  const sh=getSheet_('MEMBER_PELANGGAN'), rows=rowsAsObjects_('MEMBER_PELANGGAN');
  const existing=rows.find(m=>String(m.phone).replace(/\D/g,'')===phone.replace(/\D/g,'')&&truthy_(m.isActive));
  if(existing) return {memberId:String(existing.memberId),memberName:String(existing.memberName),phone:String(existing.phone),existing:true};
  const memberId='MBR-'+Utilities.getUuid().slice(0,10).toUpperCase();
  sh.appendRow([memberId,name,phone,String(payload.address||''),String(payload.notes||''),true,now_(),user.userId]);
  return {memberId,memberName:name,phone};
}


function atfNormalizePhone_(value){
  let d=String(value==null?'':value).replace(/\\D/g,'');
  if(d.indexOf('62')===0)d='0'+d.slice(2);
  else if(d.indexOf('8')===0)d='0'+d;
  return d;
}

/**
 * Jalankan manual satu kali setelah deployment untuk menyalin member lama
 * dari database cabang ke MASTER. Tidak menghapus atau mengubah data sumber.
 * Duplikasi dicegah berdasarkan nomor HP yang dinormalisasi.
 */
function v87MigrateBranchMembersToMaster(){
  const masterId=PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  if(!masterId)throw new Error('DATABASE_NOT_INITIALIZED');
  const master=SpreadsheetApp.openById(masterId);
  let target=master.getSheetByName('MEMBER_PELANGGAN');
  if(!target){
    target=master.insertSheet('MEMBER_PELANGGAN');
    target.getRange(1,1,1,8).setValues([['memberId','memberName','phone','address','notes','isActive','createdAt','createdBy']]);
    target.setFrozenRows(1);
  }
  const registry=master.getSheetByName(V62_REGISTRY_SHEET_);
  if(!registry||registry.getLastRow()<2)throw new Error('REGISTRY_DATABASE_CABANG_KOSONG');
  const reg=rowsAsObjectsFromSheet_(registry);
  const known=new Set(rowsAsObjectsFromSheet_(target).filter(x=>truthy_(x.isActive)).map(x=>atfNormalizePhone_(x.phone)).filter(Boolean));
  let scanned=0, imported=0, duplicates=0, skipped=0;
  reg.forEach(b=>{
    if(String(b.status)!=='READY'||!b.spreadsheetId||String(b.spreadsheetId)===masterId)return;
    const branch=SpreadsheetApp.openById(String(b.spreadsheetId));
    const sh=branch.getSheetByName('MEMBER_PELANGGAN');
    if(!sh||sh.getLastRow()<2)return;
    const members=rowsAsObjectsFromSheet_(sh);
    members.forEach(m=>{
      scanned++;
      const phone=String(m.phone==null?'':m.phone).trim();
      const key=atfNormalizePhone_(phone);
      if(!key||!truthy_(m.isActive)){skipped++;return;}
      if(known.has(key)){duplicates++;return;}
      const id=String(m.memberId||('MBR-'+Utilities.getUuid().slice(0,10).toUpperCase()));
      target.appendRow([id,String(m.memberName||''),phone,String(m.address||''),String(m.notes||''),true,m.createdAt||now_(),String(m.createdBy||'MIGRASI_V87')]);
      known.add(key); imported++;
    });
  });
  return {scanned,imported,duplicates,skipped,masterSpreadsheetId:masterId,message:'Migrasi bersifat salin; data cabang tidak dihapus.'};
}

function uiListMembers(token,query,branchId){
  const user=requireSession_(token),bid=resolveUserBranch_(user,branchId||'');
  return v62WithBranch_(bid,()=>uiListMembersCore_(token,query));
}
function uiSaveMember(token,payload){
  const user=requireSession_(token),p=payload||{},bid=resolveUserBranch_(user,p.branchId||'');
  return v62WithBranch_(bid,()=>uiSaveMemberCore_(token,p));
}

function ensureCashChangeColumns_(){
  const sh=getSheet_('TRANSAKSI');
  const headers=sh.getRange(1,1,1,sh.getLastColumn()).getValues()[0].map(String);
  ['cashReceived','changeGiven'].forEach(name=>{
    if(headers.indexOf(name)<0) sh.getRange(1,sh.getLastColumn()+1).setValue(name);
  });
}

// ===== V18: Manajemen Cabang & Karyawan dari Admin =====
function v18RequireCentral_(user){ if(String(user.role)!=='ADMIN_PUSAT') throw new Error('KHUSUS_ADMIN_PUSAT'); }
function v18ListBranches_(user){
  v18RequireCentral_(user);
  return rowsAsObjects_('CABANG').map(b=>({branchId:String(b.branchId),branchCode:String(b.branchCode||''),branchName:String(b.branchName||''),address:String(b.address||''),isActive:truthy_(b.isActive)}));
}
function v18SaveBranch_(user,p){
  v18RequireCentral_(user); p=p||{};
  const name=String(p.branchName||'').trim(), code=String(p.branchCode||'').trim().toUpperCase();
  if(!name||!code) throw new Error('KODE_DAN_NAMA_CABANG_WAJIB');
  const sh=getSheet_('CABANG'), data=sh.getDataRange().getValues(), h=data[0].map(String);
  const ix=k=>h.indexOf(k), id=String(p.branchId||'').trim();
  if(data.slice(1).some(r=>String(r[ix('branchCode')]).toUpperCase()===code&&String(r[ix('branchId')])!==id)) throw new Error('KODE_CABANG_SUDAH_DIGUNAKAN');
  if(id){ const n=data.findIndex((r,i)=>i>0&&String(r[ix('branchId')])===id); if(n<1)throw new Error('CABANG_TIDAK_DITEMUKAN'); sh.getRange(n+1,ix('branchCode')+1).setValue(code);sh.getRange(n+1,ix('branchName')+1).setValue(name);sh.getRange(n+1,ix('address')+1).setValue(String(p.address||''));sh.getRange(n+1,ix('isActive')+1).setValue(p.isActive!==false); return {branchId:id,updated:true}; }
  const newId='BR-'+Utilities.getUuid().slice(0,8).toUpperCase();
  sh.appendRow([newId,code,name,String(p.address||''),true,now_()]);
  const created=rowsAsObjects_('CABANG').find(b=>String(b.branchId)===newId);
  const database=v62CreateOperationalDatabase_(created);
  return {branchId:newId,created:true,database:database};
}
function v18ListUsers_(user){
  v18RequireCentral_(user);
  return rowsAsObjects_('USERS').map(u=>({userId:String(u.userId),username:String(u.username),displayName:String(u.displayName),role:String(u.role),branchIds:String(u.branchIds||''),isActive:truthy_(u.isActive)}));
}
function v18SaveUser_(user,p){
  v18RequireCentral_(user); p=p||{};
  const username=String(p.username||'').trim().toLowerCase(), display=String(p.displayName||'').trim(), role=String(p.role||'').toUpperCase(), branches=Array.isArray(p.branchIds)?p.branchIds.map(String):[];
  if(!/^[a-z0-9._-]{3,50}$/.test(username))throw new Error('USERNAME_MINIMAL_3_HURUF_TANPA_SPASI');
  if(!display)throw new Error('NAMA_KARYAWAN_WAJIB');
  if(!['KETUA','MANAGER','ADMIN_CABANG','KASIR'].includes(role))throw new Error('ROLE_TIDAK_VALID');
  const branchRows=rowsAsObjects_('CABANG').filter(b=>truthy_(b.isActive));
  if(!branches.length||branches.some(id=>!branchRows.some(b=>String(b.branchId)===id)))throw new Error('PILIH_MINIMAL_SATU_CABANG_AKTIF');
  const sh=getSheet_('USERS'), rows=rowsAsObjects_('USERS');
  if(rows.some(r=>String(r.username).toLowerCase()===username&&String(r.userId)!==String(p.userId||'')))throw new Error('USERNAME_SUDAH_DIGUNAKAN');
  if(p.userId){
    const all=sh.getDataRange().getValues(), h=all[0].map(String), i=all.findIndex((r,n)=>n>0&&String(r[h.indexOf('userId')])===String(p.userId)); if(i<1)throw new Error('KARYAWAN_TIDAK_DITEMUKAN');
    const set=(k,v)=>sh.getRange(i+1,h.indexOf(k)+1).setValue(v);
    set('username',username);set('displayName',display);set('role',role);set('branchIds',branches.join(','));set('isActive',p.isActive!==false);
    if(String(p.password||'')){if(String(p.password).length<10)throw new Error('PASSWORD_MINIMAL_10_KARAKTER');const salt=Utilities.getUuid()+Utilities.getUuid();set('passwordSalt',salt);set('passwordHash',hashPassword_(String(p.password),salt));}
    return {userId:p.userId,updated:true};
  }
  const password=String(p.password||'');if(password.length<10)throw new Error('PASSWORD_MINIMAL_10_KARAKTER');
  const salt=Utilities.getUuid()+Utilities.getUuid(),id='USR-'+Utilities.getUuid();
  sh.appendRow([id,username,display,salt,hashPassword_(password,salt),role,branches.join(','),true,now_()]);
  return {userId:id,created:true};
}
function uiV18ListBranches(token){return v18ListBranches_(requireAdminPanelSession_(token));}
function uiV18SaveBranch(token,p){return v18SaveBranch_(requireAdminPanelSession_(token),p);}
function uiV18ListUsers(token){return v18ListUsers_(requireAdminPanelSession_(token));}
function uiV18SaveUser(token,p){return v18SaveUser_(requireAdminPanelSession_(token),p);}


/** Verify all active branches have distinct operational DBs and expected operational tabs. */
function v62VerifyDeployment() {
  const masterId=PropertiesService.getScriptProperties().getProperty(APP.DB_PROP);
  if(!masterId) throw new Error('DATABASE_MASTER_BELUM_DIBUAT');
  const registry=v62EnsureRegistry_();
  const rows=rowsAsObjectsFromSheet_(registry);
  const active=rowsAsObjects_('CABANG').filter(b=>truthy_(b.isActive));
  const checks=active.map(b=>{
    const r=rows.find(x=>String(x.branchId)===String(b.branchId));
    if(!r||!r.spreadsheetId) return {branchId:b.branchId,ok:false,error:'DATABASE_BELUM_DIPROVISIONING'};
    try {
      const ss=SpreadsheetApp.openById(String(r.spreadsheetId));
      const missing=V62_OPERATIONAL_SHEETS_.filter(n=>ss.getSheetByName(n)===null);
      return {branchId:b.branchId,ok:missing.length===0,spreadsheetUrl:ss.getUrl(),missingSheets:missing};
    } catch(e) { return {branchId:b.branchId,ok:false,error:'DATABASE_TIDAK_DAPAT_DIAKSES'}; }
  });
  const ids=checks.filter(x=>x.ok).map(x=>rows.find(r=>String(r.branchId)===String(x.branchId)).spreadsheetId);
  return {version:APP.VERSION,masterSpreadsheetUrl:SpreadsheetApp.openById(masterId).getUrl(),activeBranches:checks.length,ready:checks.filter(x=>x.ok).length,uniqueOperationalDatabases:(new Set(ids)).size===ids.length,checks:checks};
}
