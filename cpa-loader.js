(function(root,factory){'use strict';const node=typeof module==='object'&&module.exports;const api=factory(node?require('./cpa-core.js'):root.CPACore,node?require('./cpa-r2-adapter.js'):root.CPAR2);if(node)module.exports=api;else root.CPALoader=api;})(typeof globalThis!=='undefined'?globalThis:this,function(C,A){
  'use strict';
  const SCHEMA='cpa-bank-manifest/2';
  function need(ok,message){if(!ok)throw new Error(message);}
  function shape(v,fields,label){const keys=fields.split(' ');need(v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k)),label+'欄位不符');}
  const id=v=>typeof v==='string'&&/^cpa-[a-z0-9][a-z0-9-]{0,79}$/u.test(v);
  const version=v=>typeof v==='string'&&/^[A-Za-z0-9._-]{1,64}$/u.test(v);
  function validateManifest(m){
    shape(m,'schemaVersion collectionId collectionVersion enabledForProduction banks','題庫清單');
    need(m.schemaVersion===SCHEMA&&m.collectionId==='cpa-phase1b'&&version(m.collectionVersion)&&m.enabledForProduction===false,'不支援的題庫清單版本或使用政策');
    need(Array.isArray(m.banks)&&m.banks.length>0,'題庫清單不可空白');
    const ids=new Set(),files=new Set();let bases=0;
    for(const [i,b] of m.banks.entries()){
      const label='題庫清單第 '+(i+1)+' 項';
      shape(b,'bankId title role bankSchemaVersion bankVersion bankFile sha256 availableQuestionCount',label);
      need(id(b.bankId)&&!ids.has(b.bankId)&&typeof b.title==='string'&&b.title.trim().length>0,label+'識別重複或名稱有誤');
      need(['base','extension'].includes(b.role)&&b.bankSchemaVersion===A.SCHEMA&&version(b.bankVersion),label+'版本或角色有誤');
      need(typeof b.bankFile==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]*\.json$/u.test(b.bankFile)&&!files.has(b.bankFile),label+'檔案重複或路徑不安全');
      need(typeof b.sha256==='string'&&/^[a-f0-9]{64}$/u.test(b.sha256)&&Number.isInteger(b.availableQuestionCount)&&b.availableQuestionCount>0,label+'核對資料有誤');
      if(b.role==='base'){bases++;need(i===0&&b.bankId==='cpa-phase1b','基礎題庫必須是清單第一項');}
      else need(b.bankId!=='cpa-phase1b','擴充題庫不能取代基礎題庫');
      ids.add(b.bankId);files.add(b.bankFile);
    }
    need(bases===1,'題庫清單必須包含一份基礎題庫');return m;
  }
  const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  const stable=v=>JSON.stringify(canonical(v));
  const union=(a,b)=>[...new Set([...a,...b])];
  const uniqueObjects=values=>[...new Map(values.map(v=>[stable(v),v])).values()];
  function signature(q){return stable({sourceType:q.sourceType,section:q.section,kind:q.kind,prompt:q.sourceType==='bidirectional_pinyin'?null:q.prompt,expected:q.expected,entry:q.entry,autoScorable:q.autoScorable,input:q.input,referenceCandidates:q.referenceCandidates,sample:q.sample,relation:q.relation,options:q.options,correctOptionId:q.correctOptionId,wordBank:q.wordBank,sourceOptions:q.sourceOptions,completionTemplate:q.completionTemplate,conflict:q.conflict});}
  function wordKey(q){return q.sourceType==='bidirectional_pinyin'?stable([q.direction,q.entry.hanzi,q.entry.pinyin,q.conflict?[...q.courseKeys].sort():null]):null;}
  // A bank merges into a detached copy; any conflict discards the entire incoming bank.
  function mergeBank(state,model,bank,descriptor){
    const next=C.clone(state),byId=new Map(),words=new Map();let added=0,duplicates=0;
    next.items.forEach((q,i)=>{q.aliases.forEach(id=>byId.set(id,i));const key=wordKey(q);if(key)words.set(key,i);});
    for(const c of model.courses){
      const old=next.courses.find(x=>x.key===c.key);
      if(old){need(old.number===c.number&&old.title===c.title&&old.conflict===c.conflict,'課次識別衝突：'+c.key);old.refs=uniqueObjects([...old.refs,...C.clone(c.refs)]);}
      else next.courses.push(C.clone(c));
    }
    for(const original of model.items){
      const q=C.clone(original),key=wordKey(q),index=byId.has(q.id)?byId.get(q.id):key&&words.has(key)?words.get(key):undefined;
      const provenance={bankId:bank.bankId,bankVersion:bank.bankVersion,sourceRevision:bank.sourceRevision,questionId:q.id,recordId:q.recordId,courseKeys:C.clone(q.courseKeys),trace:C.clone(q.trace)};
      if(index!==undefined){
        const old=next.items[index];need(signature(old)===signature(q),'題目或字詞答案衝突：'+q.id);
        old.courseKeys=union(old.courseKeys,q.courseKeys);old.lessonRefs=uniqueObjects([...old.lessonRefs,...q.lessonRefs]);old.aliases=union(old.aliases,[q.id]);old.provenance.push(provenance);
        byId.set(q.id,index);duplicates++;next.duplicateMap.push({bankId:bank.bankId,questionId:q.id,keptQuestionId:old.id,reason:old.id===q.id?'same-question-id':'same-word-reading-direction'});
      }else{
        if(key)need(!next.items.some(old=>old.sourceType==='bidirectional_pinyin'&&old.direction===q.direction&&old.entry.hanzi===q.entry.hanzi&&old.courseKeys.some(k=>q.courseKeys.includes(k))&&stable(old.entry.pinyin)!==stable(q.entry.pinyin)),'相同課次字詞有不同讀音，需保留語境核對：'+q.entry.hanzi);
        q.aliases=[q.id];q.provenance=[provenance];byId.set(q.id,next.items.length);if(key)words.set(key,next.items.length);next.items.push(q);added++;
      }
    }
    next.courses.sort((a,b)=>Number(a.number)-Number(b.number)||a.key.localeCompare(b.key));
    next.loadReport.push({...descriptor,status:'loaded',rawQuestionCount:model.items.length,addedQuestionCount:added,duplicateQuestionCount:duplicates,error:null});
    return next;
  }
  async function verifyBank(descriptor,text,cryptoProvider){
    need(typeof text==='string','題庫內容缺漏');
    need(cryptoProvider?.subtle,'此瀏覽器無法核對題庫完整性，請更新瀏覽器後重試。');
    const digest=Array.from(new Uint8Array(await cryptoProvider.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
    need(digest===descriptor.sha256,'題庫版本或檔案未同步，請重新載入');
    let bank;try{bank=JSON.parse(text);}catch{throw new Error('題庫 JSON 格式錯誤');}
    need(bank&&bank.bankId===descriptor.bankId&&bank.bankVersion===descriptor.bankVersion&&bank.schemaVersion===descriptor.bankSchemaVersion&&bank.availableQuestionCount===descriptor.availableQuestionCount,'題庫與清單版本不一致');
    const model=A.adapt(bank,null,{role:descriptor.role});return {bank,model};
  }
  async function load({baseURL,embedded=null,fetcher=globalThis.fetch,cryptoProvider=globalThis.crypto,nonce=Date.now()}={}){
    let manifest,manifestURL;
    if(embedded){shape(embedded,'manifest banks','離線快照');manifest=validateManifest(embedded.manifest);need(Array.isArray(embedded.banks),'離線題庫缺漏');const seen=new Set();embedded.banks.forEach(b=>{shape(b,'bankId bankText','離線題庫');need(!seen.has(b.bankId)&&manifest.banks.some(d=>d.bankId===b.bankId)&&typeof b.bankText==='string','離線題庫識別重複或無效');seen.add(b.bankId);});}
    else{
      const base=new URL(baseURL);need(['http:','https:'].includes(base.protocol),'這份 Online 版需要以線上網址開啟；直接開檔請使用 Offline 版。');
      manifestURL=new URL('data/manifest.json',base);manifestURL.searchParams.set('refresh',String(nonce));
      const response=await fetcher(manifestURL.href,{cache:'no-store',credentials:'omit'});need(response.ok,'題庫清單未能載入（HTTP '+response.status+'）');
      try{manifest=await response.json();}catch{throw new Error('題庫清單 JSON 格式錯誤');}validateManifest(manifest);
    }
    const loaded=await Promise.all(manifest.banks.map(async descriptor=>{
      try{
        let text;
        if(embedded){const b=embedded.banks.find(b=>b.bankId===descriptor.bankId);need(b,'離線快照缺少此題庫');text=b.bankText;}
        else{const url=new URL(descriptor.bankFile,manifestURL);need(url.origin===manifestURL.origin&&url.pathname.startsWith(new URL('.',manifestURL).pathname),'題庫路徑有誤');url.searchParams.set('v',descriptor.bankVersion);url.searchParams.set('sha',descriptor.sha256);const response=await fetcher(url.href,{cache:'no-store',credentials:'omit'});need(response.ok,'題庫未能載入（HTTP '+response.status+'）');text=new TextDecoder('utf-8',{fatal:true}).decode(await response.arrayBuffer());}
        return {descriptor,...await verifyBank(descriptor,text,cryptoProvider)};
      }catch(error){return {descriptor,error:error.message};}
    }));
    let state={courses:[],items:[],loadReport:[],duplicateMap:[]};
    for(const entry of loaded){
      const d=entry.descriptor;let error=entry.error;
      if(!error)try{state=mergeBank(state,entry.model,entry.bank,d);}catch(e){error=e.message;}
      if(error){if(d.role==='base')throw new Error(d.title+' 未載入：'+error);state.loadReport.push({...d,status:'failed',rawQuestionCount:0,addedQuestionCount:0,duplicateQuestionCount:0,error});}
    }
    return C.freeze({...state,bankVersion:manifest.collectionVersion,schemaVersion:A.SCHEMA,manifestSchemaVersion:SCHEMA,enabledForProduction:false,availableQuestionCount:state.items.length});
  }
  return Object.freeze({SCHEMA,validateManifest,verifyBank,mergeBank,load});
});
