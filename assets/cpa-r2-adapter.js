(function(root,factory){'use strict';const node=typeof module==='object'&&module.exports;const api=factory(node?require('./cpa-core.js'):root.CPACore,node?require('./cpa-schema.js'):root.CPASchema);if(node)module.exports=api;else root.CPAR2=api;})(typeof globalThis!=='undefined'?globalThis:this,function(C,S){
  'use strict';
  const MODES=Object.freeze(['pinyin-to-hanzi','hanzi-to-pinyin','meaning','relations','idioms','other']);
  const LABELS=Object.freeze({'pinyin-to-hanzi':'拼音寫漢字','hanzi-to-pinyin':'漢字寫拼音',meaning:'詞語／成語解釋',relations:'近義／反義詞',idioms:'成語練習',other:'其他語文練習'});
  const SCHEMA='cpa-runtime-bank/2',MANIFEST_SCHEMA='cpa-bank-manifest/1';
  const TYPES=['bidirectional_pinyin','synonym','antonym','word_definition','idiom_completion','idiom_application','choose_character','polyphone','conjunction','context_cloze','measure_word','history_reference','poem_recall','quote_matching','reading_comprehension','author_knowledge','true_false','open_response'];
  function need(ok,message){if(!ok)throw new Error('題庫資料有誤：'+message);}
  function shape(value,fields,label){const names=fields.split(' ');need(value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===names.length&&names.every(n=>Object.prototype.hasOwnProperty.call(value,n)),label+'欄位不符');}
  function map(list,label){need(Array.isArray(list),label+'格式錯誤');const m=new Map();for(const x of list){need(x&&typeof x.id==='string'&&x.id&&!m.has(x.id),label+'ID 缺漏或重複');m.set(x.id,x);}return m;}
  function validateManifest(m){shape(m,'schemaVersion bankId bankSchemaVersion bankVersion bankFile sha256 availableQuestionCount enabledForProduction','Manifest');need(m.schemaVersion===MANIFEST_SCHEMA&&m.bankId==='cpa-phase1b'&&m.bankSchemaVersion===SCHEMA,'不支援的題庫版本');need(/^[A-Za-z0-9._-]{1,64}$/u.test(m.bankVersion)&&/^[A-Za-z0-9][A-Za-z0-9._-]*\.json$/u.test(m.bankFile),'Manifest 檔案或版本無效');need(/^[a-f0-9]{64}$/u.test(m.sha256)&&Number.isInteger(m.availableQuestionCount)&&m.availableQuestionCount>0&&m.enabledForProduction===false,'Manifest 核對資料無效');return m;}
  function options(items,correct,id){need(typeof correct==='string'&&correct.trim()===correct&&correct.length>0,'正解選項 ID 必須為非空字串');need(Array.isArray(items)&&items.length===4&&items.every(o=>o&&typeof o.id==='string'&&o.id.trim()===o.id&&o.id.length>0&&typeof o.text==='string'&&C.normalize(o.text))&&new Set(items.map(o=>o.id)).size===4&&new Set(items.map(o=>C.normalize(o.text))).size===4,'選擇題須有四個互異選項及字串 ID');need(items.filter(o=>o.id===correct).length===1,'正解選項無效');}
  function syllables(s,hanzi){need(Array.isArray(s)&&s.length===C.characters(hanzi).length&&s.length>0,'字數與音節不符');s.forEach(p=>need(p&&/^[a-zü]+$/u.test(p.letters)&&/[aeiouü]/u.test(p.letters)&&C.toneValid(p.tone),'拼音或聲調無效'));}
  const quote=s=>C.normalize(s).replace(/[\s，。！？；：、,.!?;:「」『』“”‘’]/gu,'');
  function adapt(bank,manifest,{role='base'}={}){
    S.validate(bank);
    need(['base','extension'].includes(role),'題庫角色無效');
    if(manifest)validateManifest(manifest);
    shape(bank,'schemaVersion bankId bankVersion sourceRevision enabledForProduction authoritativeTeacherKey availableQuestionCount courses sourceCatalog lexemes materials questions','題庫');
    need(bank&&bank.schemaVersion===SCHEMA&&(role!=='base'||bank.bankId==='cpa-phase1b')&&typeof bank.bankVersion==='string'&&bank.enabledForProduction===false&&bank.authoritativeTeacherKey===false,'題庫識別或使用政策無效');
    need(typeof bank.sourceRevision==='string'&&bank.sourceRevision&&Number.isInteger(bank.availableQuestionCount)&&bank.availableQuestionCount>0,'來源版本或題數無效');
    if(manifest)need(bank.bankVersion===manifest.bankVersion&&bank.schemaVersion===manifest.bankSchemaVersion&&bank.availableQuestionCount===manifest.availableQuestionCount,'題庫與 Manifest 版本不一致，請重新載入');
    const lexemes=map(bank.lexemes,'詞條'),sources=map(bank.sourceCatalog,'來源'),materials=map(bank.materials,'詞框'),questions=map(bank.questions,'題目');
    need(Array.isArray(bank.courses)&&bank.courses.length>0,'課次缺漏');const courseMap=new Map();
    for(const c of bank.courses){shape(c,'key number title conflict refs','課次');need(typeof c.key==='string'&&!courseMap.has(c.key)&&/^[1-9][0-9]{0,2}$/u.test(c.number)&&typeof c.title==='string'&&c.title&&typeof c.conflict==='boolean'&&Array.isArray(c.refs)&&c.refs.length,'課次資料有誤');need(!['9','10'].includes(c.number)||c.conflict,'課次來源須分開');c.refs.forEach(r=>{shape(r,'namespace number title','課次來源');need(['numeric-vocabulary','worksheet'].includes(r.namespace)&&r.number===c.number&&r.title===c.title,'來源課次對應有誤');});need(c.conflict?(c.refs.length===1&&c.key===`${c.refs[0].namespace}:${c.number}:${c.title}`):c.key===`lesson:${c.number}:${c.title}`,'課次來源分組有誤');courseMap.set(c.key,c);}
    bank.sourceCatalog.forEach(s=>shape(s,'id','來源'));
    for(const l of bank.lexemes){shape(l,'id hanzi readings','詞條');need(typeof l.hanzi==='string'&&C.normalize(l.hanzi)===l.hanzi&&l.hanzi,'字詞無效');map(l.readings,'讀音');l.readings.forEach(r=>{shape(r,'id syllables','讀音');syllables(r.syllables,l.hanzi);});}
    for(const m of bank.materials){shape(m,'id items','詞框');need(Array.isArray(m.items)&&m.items.length&&new Set(m.items).size===m.items.length&&m.items.every(x=>typeof x==='string'&&x),'詞框資料有誤');}
    const items=[];
    for(const q of bank.questions){
      shape(q,'id sourceType section courseKeys kind prompt expected autoScorable referenceCandidates sample lexemeId readingId entry materialIds relation options correctOptionId sourceOptions completionTemplate input trace','題目');
      shape(q.trace,'recordId sourceIds locations answerStatus remarks origin choiceOrigin','題目來源');
      need(TYPES.includes(q.sourceType)&&['vocabulary','hanzi','pinyin','text','slots','choice','manual'].includes(q.kind)&&typeof q.prompt==='string'&&q.prompt,'不支援的題型');
      need(q.kind!=='hanzi'&&(q.sourceType==='bidirectional_pinyin')===(q.kind==='vocabulary'),'題目與輸入結構不一致');
      if(q.kind==='pinyin')need(q.sourceType==='polyphone','拼音題缺少語境類別');
      if(q.sourceType==='open_response')need(!q.autoScorable&&q.kind==='manual','開放題必須人工批改');
      need(Array.isArray(q.courseKeys)&&q.courseKeys.length&&q.courseKeys.every(k=>courseMap.has(k)),'課次參照無效');
      need(q.trace&&q.trace.recordId===q.id&&Array.isArray(q.trace.sourceIds)&&q.trace.sourceIds.length&&q.trace.sourceIds.every(id=>sources.has(id))&&Array.isArray(q.trace.locations)&&q.trace.locations.length&&q.trace.locations.every(p=>q.trace.sourceIds.includes(p.sourceId)&&typeof p.section==='string'&&(p.questionNo===null||typeof p.questionNo==='string')&&typeof p.anchor==='string'),'來源對照缺漏');
      need(['user-approved','source-supported','inferred','needs-review'].includes(q.trace.answerStatus)&&Array.isArray(q.trace.remarks),'答案狀態無效');
      q.trace.locations.forEach(p=>shape(p,'sourceId section questionNo anchor','原題位置'));
      need(typeof q.autoScorable==='boolean'&&Array.isArray(q.referenceCandidates)&&Array.isArray(q.materialIds)&&q.materialIds.every(id=>materials.has(id)),'答案格式無效');
      need((q.expected===null||typeof q.expected==='string'||typeof q.expected==='boolean'||(Array.isArray(q.expected)&&q.expected.every(s=>typeof s==='string')))&&q.referenceCandidates.every(v=>typeof v==='string'||typeof v==='boolean'||(Array.isArray(v)&&v.every(s=>typeof s==='string'))),'答案內容無效');
      const conflict=q.courseKeys.some(k=>courseMap.get(k).conflict);
      if(q.autoScorable)need(q.trace.answerStatus!=='needs-review'&&q.trace.remarks.every(r=>r==='repeated-in-source-deduplicated')&&!conflict&&q.referenceCandidates.length<=1&&q.kind!=='manual','人工批改題不可自動計分');
      const input=q.input;need(input&&typeof input.structure==='string','缺少輸入結構');
      if(q.kind==='vocabulary'){
        shape(input,'structure hanziLength pinyinLengths','雙向輸入');need(q.expected===null&&q.entry===null,'雙向答案結構無效');
        need(q.sourceType==='bidirectional_pinyin'&&q.section==='vocabulary','雙向題型無效');
        const lex=lexemes.get(q.lexemeId),reading=lex?.readings.find(r=>r.id===q.readingId);need(reading,'詞條讀音參照無效');
        need(input.structure==='bidirectional'&&input.hanziLength===C.characters(lex.hanzi).length&&JSON.stringify(input.pinyinLengths)===JSON.stringify(reading.syllables.map(s=>C.characters(s.letters).length)),'雙向輸入字數有誤');
      }else{
        need(MODES.includes(q.section),'題目分類無效');
        if(q.kind==='pinyin'){shape(input,'structure expectedLengths','拼音輸入');shape(q.entry,'hanzi pinyin acceptedAnswers','拼音答案');syllables(q.entry.pinyin,q.entry.hanzi);shape(q.entry.acceptedAnswers,'hanzi pinyin','拼音接受範圍');need(Array.isArray(q.entry.acceptedAnswers.hanzi)&&!q.entry.acceptedAnswers.hanzi.length&&Array.isArray(q.entry.acceptedAnswers.pinyin)&&!q.entry.acceptedAnswers.pinyin.length,'拼音接受範圍未核對');const parsed=C.parsePinyin(q.expected);need(parsed&&q.entry.pinyin.length===1&&parsed.letters===q.entry.pinyin[0].letters&&parsed.tone===q.entry.pinyin[0].tone,'語境讀音不一致');need(input.structure==='syllables'&&JSON.stringify(input.expectedLengths)===JSON.stringify(q.entry.pinyin.map(s=>C.characters(s.letters).length)),'拼音欄位結構有誤');}
        else if(q.kind==='slots'){shape(input,'structure expectedLengths','多空輸入');need(Array.isArray(q.expected)&&q.expected.length&&q.expected.every(s=>typeof s==='string'&&s)&&typeof q.completionTemplate==='string'&&(q.completionTemplate.match(/□/gu)||[]).length===q.expected.length,'多空題結構有誤');need(input.structure==='ordered-slots'&&JSON.stringify(input.expectedLengths)===JSON.stringify(q.expected.map(s=>C.characters(s).length)),'每格字數有誤');}
        else if(q.kind==='choice'){shape(input,'structure optionCount','選擇題輸入');need(input.structure==='choice'&&input.optionCount===4&&typeof q.expected==='string'&&q.expected,'選擇題格式有誤');}
        else{shape(input,'structure expectedLength normalization','文字輸入');need(input.structure==='text'&&['nfc-trim','quotation'].includes(input.normalization),'文字輸入格式有誤');if(q.autoScorable)need(q.sourceType==='true_false'?typeof q.expected==='boolean':typeof q.expected==='string'&&q.expected,'封閉答案格式無效');const n=q.autoScorable&&q.sourceType!=='true_false'?C.characters(input.normalization==='quotation'?quote(q.expected):q.expected).length:null;need(input.expectedLength===n,'預期字數有誤');}
      }
      need(Array.isArray(q.options)&&Array.isArray(q.sourceOptions),'選項資料無效');
      if(q.options.length){options(q.options,q.correctOptionId,q.id);need(q.autoScorable,'人工題不能改成選擇題');const answers=q.options.filter(o=>o.text===q.expected||o.id===q.expected);need(answers.length===1&&answers[0].id===q.correctOptionId,'選擇題答案不一致');}
      else need(q.kind!=='choice'&&q.correctOptionId===null,'選擇題不足四項');
      if(q.section==='relations')need(['synonym','antonym'].includes(q.relation)&&q.materialIds.length&&q.materialIds.flatMap(id=>materials.get(id).items).includes(q.expected),'近反義詞框或答案有誤');
      const base={...C.clone(q),recordId:q.id,wordBank:q.materialIds.flatMap(id=>materials.get(id).items),conflict,verification:{status:q.trace.answerStatus},enabledForProduction:false,lessonRefs:q.courseKeys.flatMap(k=>courseMap.get(k).refs)};
      if(q.kind==='vocabulary'){
        const lex=lexemes.get(q.lexemeId),r=lex.readings.find(r=>r.id===q.readingId),entry={hanzi:lex.hanzi,pinyin:C.clone(r.syllables),acceptedAnswers:{hanzi:[],pinyin:[]}};
        for(const direction of ['pinyin-to-hanzi','hanzi-to-pinyin'])items.push({...C.clone(base),id:q.id+'/'+direction,section:direction,direction,kind:direction==='pinyin-to-hanzi'?'hanzi':'pinyin',entry:C.clone(entry),input:direction==='pinyin-to-hanzi'?{structure:'text',expectedLength:q.input.hanziLength,normalization:'nfc-trim'}:{structure:'syllables',expectedLengths:C.clone(q.input.pinyinLengths)}});
      }else items.push(base);
    }
    const approved={'vp-14875312dfa1':'馱運','ws-l03-012':'恭敬','ws-l05-006':'不堪一擊','ws-l06-002':'dàn','ws-l11-012':'yào'};
    if(role==='base')need(bank.questions.filter(q=>q.trace.answerStatus==='user-approved').length===5,'使用者確認範圍有誤');
    for(const q of bank.questions.filter(q=>q.trace.answerStatus==='user-approved'))need(Object.prototype.hasOwnProperty.call(approved,q.id),'未獲批准的 User Approved 狀態');
    for(const[id,value]of Object.entries(approved)){const q=questions.get(id);if(role==='base'||q)need(q?.trace.answerStatus==='user-approved'&&(q.kind==='vocabulary'?lexemes.get(q.lexemeId)?.hanzi:q.expected)===value,'使用者已確認答案不符');}
    need(items.length===bank.availableQuestionCount&&new Set(items.map(q=>q.id)).size===items.length,'可作答題數有誤');
    return C.freeze({bankVersion:bank.bankVersion,schemaVersion:bank.schemaVersion,enabledForProduction:false,availableQuestionCount:items.length,courses:bank.courses.map(c=>({...C.clone(c),label:`第 ${c.number} 課 · ${c.title}${c.conflict?(c.refs[0].namespace==='numeric-vocabulary'?'（字詞）':'（語文練習）'):''}`})),items});
  }
  function select(model,config){
    need(config&&['practice','exam'].includes(config.sessionType),'練習方式無效');need(Array.isArray(config.courseKeys)&&config.courseKeys.length&&config.courseKeys.every(k=>model.courses.some(c=>c.key===k)),'請選擇課次');need(Array.isArray(config.sections)&&config.sections.length&&config.sections.every(m=>MODES.includes(m)),'請選擇題型');need(['synonym','antonym','mixed'].includes(config.relationContent)&&['fill','four-choice','mixed'].includes(config.relationMode),'近反義設定無效');
    if(config.sessionType==='exam')need(!config.courseKeys.some(k=>model.courses.find(c=>c.key===k).conflict),'所選課次暫未提供模擬答卷');
    const chosen=new Set(config.courseKeys),seen=new Set();let eligible=0;
    return C.freeze(model.items.filter(q=>{if(seen.has(q.id)||!config.sections.includes(q.section)||!q.courseKeys.some(k=>chosen.has(k))||(!config.includeManual&&!q.autoScorable))return false;if(q.section==='relations'&&config.relationContent!=='mixed'&&q.relation!==config.relationContent)return false;if(q.section==='relations'&&config.relationMode==='four-choice'&&q.options.length!==4)return false;seen.add(q.id);return true;}).map(q=>{const item=C.clone(q);if(q.section==='relations'){item.kind=config.relationMode==='four-choice'||(config.relationMode==='mixed'&&q.options.length===4&&eligible++%2===0)?'choice':'text';if(item.kind==='choice')item.prompt=item.prompt.replace(/寫出/u,'選出');}return item;}));
  }
  function snapshot(model,config,random=Math.random){const pool=select(model,config);const limit=config.limit==='all'?Infinity:Number(config.limit);need(limit===Infinity||(Number.isInteger(limit)&&limit>0&&limit<=50),'題數設定無效');const questions=config.sessionType==='exam'?config.sections.flatMap(s=>C.shuffle(pool.filter(q=>q.section===s),random).slice(0,limit)):C.shuffle(pool,random).slice(0,limit);return C.freeze({version:C.APP_VERSION,bankVersion:model.bankVersion,config:C.clone(config),questions:C.clone(questions)});}
  return Object.freeze({MODES,LABELS,SCHEMA,MANIFEST_SCHEMA,validateManifest,adapt,select,snapshot});
});
