/* CPA Phase 1B: session state only. No storage, remote service or EPA dependency. */
(() => {
  'use strict';
  const C = window.CPACore, A = window.CPAR2;
  const screen = document.querySelector('#screen'), homeButton = document.querySelector('#home-button');
  const escape = value => String(value == null ? '' : value).replace(/[&<>"']/gu, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const $ = selector => document.querySelector(selector);
  let model = null, view = 'loading', setupMode = null, session = null;
  let timer = null, generation = 0, sessionCounter = 0, composing = false, endedCompositionAt = -Infinity, loadToken = 0, navLockUntil = 0;
  const clearAdvance = () => { if (timer !== null) clearTimeout(timer); timer = null; generation++; };
  function moveTop() { window.scrollTo({top:0, behavior:'auto'}); }
  function setView(value) { view = value; homeButton.hidden = value === 'home' || value === 'loading'; $('#version-button').hidden = value !== 'home'; }
  function leave() { clearAdvance(); session = null; composing = false; renderHome(); moveTop(); }
  $('#brand-home').addEventListener('click', event => { event.preventDefault(); if (model) leave(); });
  homeButton.addEventListener('click', leave);
  $('#reload-bank').addEventListener('click', load);
  $('#version-button').addEventListener('click', renderVersion);
  async function load() {
    const token = ++loadToken; clearAdvance(); model = null; session = null; setView('loading');
    screen.innerHTML = '<div class="empty">正在準備練習題目…</div>';
    $('#bank-status').textContent = '正在載入題庫…'; $('#bank-error').hidden = true; $('#reload-bank').hidden = true;
    try {
      const snapshotNode = document.getElementById('cpa-offline-snapshot');
      const adapted = await window.CPALoader.load({baseURL:document.baseURI, embedded:snapshotNode ? JSON.parse(snapshotNode.textContent) : null});
      if (token !== loadToken) return;
      model = adapted;
      $('#bank-status').textContent = `題庫已載入：${model.availableQuestionCount} 題`;
      const failed = model.loadReport.filter(bank => bank.status === 'failed');
      if (failed.length) {
        $('#bank-error').textContent = failed.map(bank => `${bank.title}：${bankFailure(bank.error)}，題目未計入。`).join('\n');
        $('#bank-error').hidden = false; $('#reload-bank').hidden = false;
      }
      renderHome();
    } catch (error) {
      if (token !== loadToken) return;
      $('#bank-status').textContent = '題庫未能載入，暫時不能開始練習';
      $('#bank-error').textContent = error.message; $('#bank-error').hidden = false; $('#reload-bank').hidden = false;
      screen.innerHTML = '<div class="panel"><h1>未能準備題目</h1><p>請稍後按「重新載入」；如仍失敗，請交由維護者檢查題庫。</p></div>';
    }
  }
  function renderHome() {
    setView('home');
    const descriptions = ['看拼音，寫出完整字詞','逐字填拼音，再選聲調','用自己的文字說明意思，交由人工批改','分清近義與反義，選填寫或選擇題','補全成語，再試試語境應用','辨字、多音字、名言及語文練習'];
    const symbols = ['字','pīn','解','近','成','語'];
    screen.innerHTML = `<section aria-labelledby="home-title"><div class="intro"><span class="eyebrow">每日一點練習</span><h1 id="home-title">今天想練習甚麼？</h1><p>選一種方式，慢慢練好每一個字。</p></div><div class="category-grid">${A.MODES.map((mode, i) => `<button class="category-card" data-mode="${mode}" id="mode-${mode}" type="button"><span class="category-symbol" aria-hidden="true">${symbols[i]}</span><span><strong>${A.LABELS[mode]}</strong><span class="description">${descriptions[i]}</span><span class="card-action">開始練習 ↗</span></span></button>`).join('')}<button class="category-card exam-card" data-mode="exam" id="mode-exam" type="button"><span class="category-symbol" aria-hidden="true">卷</span><span><strong>模擬答卷</strong><span class="description">選課次和題型，交卷後一起批改</span><span class="card-action">組成我的答卷 ↗</span></span></button></div></section>`;
    screen.querySelectorAll('[data-mode]').forEach(button => button.addEventListener('click', () => renderSetup(button.dataset.mode)));
  }
  function bankFailure(message) {
    if (/HTTP|fetch|network|Failed to fetch/iu.test(message)) return '下載失敗';
    if (/同步|版本不一致/u.test(message)) return '版本未同步';
    if (/衝突|不同讀音/u.test(message)) return '題目內容有衝突';
    return '資料驗證未通過';
  }
  function renderSetup(mode) {
    clearAdvance(); composing = false; session = null; setupMode = mode; setView('setup');
    const exam = mode === 'exam';
    const defaultCourse = model.courses.find(c => c.number === (mode === 'meaning' ? '11' : '5') && !c.conflict)?.key;
    screen.innerHTML = `<section aria-labelledby="setup-title"><div class="intro"><span class="eyebrow">${exam ? '一次練習，多種題型' : '準備開始'}</span><h1 id="setup-title">${exam ? '組成模擬答卷' : A.LABELS[mode]}</h1><p>${exam ? '作答期間可以修改答案；交卷後才統一批改。' : '選擇想溫習的課次，開始後題目集合便會固定。'}</p></div><form id="setup-form" class="panel"><fieldset class="fieldset"><legend>選擇課次（可多選）</legend><div class="actions" style="margin:0 0 14px"><button type="button" class="button quiet" id="select-all">全選可用課次</button><button type="button" class="button quiet" id="select-none">清除選擇</button></div><div class="lesson-grid">${model.courses.map(c => `<label class="check-label"><input type="checkbox" name="course" value="${escape(c.key)}" ${c.key === defaultCourse ? 'checked' : ''} ${exam && c.conflict ? 'disabled' : ''}><span>${escape(c.label)}<small>${c.conflict ? (exam ? '暫未提供模擬答卷' : '人工批改練習') : '字詞及語文練習'}</small></span></label>`).join('')}</div></fieldset>${exam ? `<fieldset class="fieldset"><legend>選擇部分</legend><div class="lesson-grid">${A.MODES.map(s => `<label class="check-label"><input type="checkbox" name="section" value="${s}" checked><span>${A.LABELS[s]}</span></label>`).join('')}</div></fieldset>` : ''}${exam || mode === 'relations' ? `<div class="settings-relation"><div class="setting-row"><label>近反義練習內容<select id="relation-content"><option value="synonym">純近義詞</option><option value="antonym">純反義詞</option><option value="mixed" selected>混合</option></select></label><label>近反義答題方式<select id="relation-mode"><option value="fill">填寫</option><option value="four-choice">選擇題</option><option value="mixed" selected>綜合</option></select></label></div><p class="answer-hint">選擇題只提供有四個合適選項的題目；其餘題目可以用填寫練習。</p></div>` : ''}<div class="setting-row"><label>${exam ? '每部分最多題數' : '練習題數'}<select id="question-limit"><option value="${exam ? '3' : '10'}">${exam ? '3' : '10'} 題</option><option value="${exam ? '5' : '20'}">${exam ? '5' : '20'} 題</option><option value="all">全部可用題目</option></select></label></div><label class="check-label"><input type="checkbox" id="include-manual" ${exam || mode === 'meaning' ? 'checked' : ''}><span>加入人工批改題<small>這類題目交由人工批改，不計入自動成績。</small></span></label><p id="pool-status" class="pool-status" role="status"></p><p id="setup-error" class="error" role="alert" hidden></p><div class="actions"><button class="button" type="submit" id="start-session">${exam ? '開始答卷' : '開始練習'}</button><button class="button secondary" type="button" id="setup-home">返回首頁</button></div></form></section>`;
    const form = $('#setup-form');
    form.addEventListener('change', updatePool);
    $('#select-all').addEventListener('click', () => { form.querySelectorAll('[name=course]:not(:disabled)').forEach(input => input.checked = true); updatePool(); });
    $('#select-none').addEventListener('click', () => { form.querySelectorAll('[name=course]').forEach(input => input.checked = false); updatePool(); });
    $('#setup-home').addEventListener('click', leave);
    form.addEventListener('submit', event => {
      event.preventDefault();
      try {
        const snap = A.snapshot(model, readConfig());
        if (!snap.questions.length) throw new Error('所選課次及題型沒有可用題目；請更改設定。');
        start(snap);
      } catch (error) { $('#setup-error').textContent = error.message; $('#setup-error').hidden = false; }
    });
    updatePool(); moveTop();
  }
  function readConfig() {
    return {sessionType:setupMode === 'exam' ? 'exam' : 'practice', courseKeys:[...screen.querySelectorAll('[name=course]:checked:not(:disabled)')].map(i => i.value),
      sections:setupMode === 'exam' ? [...screen.querySelectorAll('[name=section]:checked')].map(i => i.value) : [setupMode],
      relationContent:$('#relation-content')?.value || 'mixed', relationMode:$('#relation-mode')?.value || 'fill',
      includeManual:$('#include-manual').checked, limit:$('#question-limit').value};
  }
  function updatePool() {
    $('#setup-error').hidden = true;
    try {
      const config = readConfig(), pool = A.select(model, config);
      const auto = pool.filter(q => q.autoScorable).length;
      $('#pool-status').textContent = `可用 ${pool.length} 題 · 自動計分 ${auto} 題 · 人工批改 ${pool.length - auto} 題${config.sections.includes('relations') && config.relationMode === 'four-choice' ? '（僅列出可用選擇題）' : ''}`;
      $('#start-session').disabled = pool.length === 0;
    } catch (error) { $('#pool-status').textContent = error.message; $('#start-session').disabled = true; }
  }
  const emptyAnswer = q => q.kind === 'pinyin' ? q.entry.pinyin.map(() => ({letters:'',tone:null})) : q.kind === 'slots' ? q.expected.map(() => '') : '';
  function start(snap, retry = false) {
    clearAdvance(); composing = false; navLockUntil = 0;
    session = {id:++sessionCounter, snap:C.freeze(C.clone(snap)), index:0, drafts:snap.questions.map(emptyAnswer), results:snap.questions.map(() => null), submitted:false, retry};
    setView('quiz'); renderQuestion(); moveTop();
  }
  function lessonText(q, s) {
    return q.courseKeys.filter(key => s.snap.config.courseKeys.includes(key)).map(key => model.courses.find(c => c.key === key)?.label).filter(Boolean).join('、');
  }
  function renderVersion() {
    if (!model) return;
    clearAdvance(); session = null; setView('version');
    screen.innerHTML = `<section aria-labelledby="version-title"><div class="intro"><h1 id="version-title">版本資訊</h1></div><div class="panel"><dl class="version-list"><dt>App Version</dt><dd>${escape(C.APP_VERSION)}</dd><dt>題庫集合版本</dt><dd>${escape(model.bankVersion)}</dd><dt>Schema Version</dt><dd>${escape(model.schemaVersion)}</dd><dt>交付狀態</dt><dd>R2 Consolidated Candidate · 使用者測試版</dd></dl><h2>本次更新</h2><ul><li>以 Manifest 載入多份獨立課次題庫，自動合併及去重；離線版使用同一套程式及指定題庫快照。</li><li>選項 ID 必須符合格式，未通過驗證的擴充題庫會被排除並顯示提示。</li><li>統一學生用語，保留完整輸入並按空格次序判分。</li><li>學生頁面簡化，維護資料集中於此頁。</li></ul><h2>已選題庫</h2><ul class="loaded-bank-list">${model.loadReport.map(bank => `<li><strong>${escape(bank.title)}</strong> · ${escape(bank.bankVersion)}<br>${bank.status === 'loaded' ? `已載入 ${bank.rawQuestionCount} 題，合併重複 ${bank.duplicateQuestionCount} 題，增加 ${bank.addedQuestionCount} 題` : `${bankFailure(bank.error)}，未計入題數`}</li>`).join('')}</ul><h2>題數定義</h2><p>「題庫已載入」顯示可開啟的練習題目數；雙向練習分方向計算，相同題目在多個課次引用時只計一次，並包含人工批改題。實際練習量以所選課次及設定為準。</p><h2>已知限制及 UAT</h2><p>真實 GitHub Pages、iPhone／iPad Safari 的本次版本尚未完成 UAT。Chromium 及模擬載入結果不能替代實機驗收。</p><p>部分答案仍待教學覆核，只供已授權測試使用；人工題不納入自動分數，並未開啟 Production。</p><p>第 9／10 課的字詞表與工作紙編號不一致，現時保留來源分隔，暫未加入模擬答卷。詳細對照及覆核清單保留在本機管理報告。</p><p>本頁供維護查閱，並非存取保護；公開版本的題目及答案均可被讀取。</p><div class="actions"><button type="button" id="version-home" class="button secondary">返回首頁</button></div></div></section>`;
    $('#version-home').addEventListener('click', leave); moveTop();
  }
  function hanziGrid(q, result) {
    const syllables = q.entry.pinyin;
    const cells = result?.cells || syllables.map((s, i) => ({expected:C.characters(q.entry.hanzi)[i], actual:'', correct:false}));
    return `<div class="hanzi-grid" id="hanzi-grid">${cells.map((cell, i) => `<div class="hanzi-cell"><div class="syllable">${syllables[i] ? escape(C.markedPinyin(syllables[i].letters, syllables[i].tone)) : '多出的字'}</div><div class="glyph ${result && !result.manual ? cell.correct ? 'correct' : 'wrong' : ''}">${result ? escape(result.correct ? cell.expected : cell.actual) : ''}</div><div class="cell-note ${cell.correct ? 'correct' : ''}">${!result || result.manual ? '' : cell.correct ? '✓' : cell.missing ? '少了一字' : cell.extra ? '多了一字' : '字形不符'}</div></div>`).join('')}</div>`;
  }
  function pinyinFields(q, draft, result) {
    return `<div class="pinyin-grid">${C.characters(q.entry.hanzi).map((character, i) => {
      const value = draft[i], cell = result?.cells?.[i];
      const state = !cell ? '' : !cell.lettersCorrect ? 'letters-wrong' : !cell.toneCorrect ? 'tone-wrong' : 'correct';
      return `<div class="pinyin-row ${state}" data-pinyin-row="${i}"><div class="pinyin-top"><span class="pinyin-character">${escape(character)}</span><div class="pinyin-field"><label for="pinyin-${i}">第 ${i + 1} 字拼音字母</label><input class="pinyin-input" id="pinyin-${i}" data-pinyin="${i}" data-expected-length="${q.input.expectedLengths[i]}" value="${escape(value.letters)}" type="text" inputmode="text" autocapitalize="none" autocomplete="off" spellcheck="false" ${result ? 'disabled' : ''}></div><output class="pinyin-preview" id="preview-${i}" for="pinyin-${i}">${escape(value.letters ? C.markedPinyin(value.letters, value.tone) : '—')}</output></div><button type="button" class="tone-toggle" data-tone-toggle="${i}" aria-controls="tone-controls-${i}" aria-expanded="false">聲調：${value.tone === null ? '未選擇' : value.tone === 0 ? '輕聲' : value.tone + ' 聲'} ▾</button><div class="tone-controls" id="tone-controls-${i}" role="group" aria-label="第 ${i + 1} 字聲調">${[1,2,3,4,0].map(tone => `<button type="button" class="tone-button" data-syllable="${i}" data-tone="${tone}" aria-pressed="${tone === value.tone}" ${result ? 'disabled' : ''}>${tone === 0 ? '輕聲' : tone + ' 聲'}</button>`).join('')}</div>${cell && (!cell.lettersCorrect || !cell.toneCorrect) ? `<p class="tone-note wrong">${!cell.lettersCorrect ? '拼音字母不符' : '字母正確'} · ${!cell.toneCorrect ? '聲調不符' : '聲調正確'}；參考 ${escape(C.markedPinyin(cell.expected.letters, cell.expected.tone))}</p>` : ''}</div>`;
    }).join('')}</div><p class="answer-hint">每字輸入拼音字母，再選聲調。ü 保留兩點；輕聲請選「輕聲」。</p>`;
  }
  function answerFields(q, draft, result) {
    const disabled = result ? 'disabled' : '';
    if (q.kind === 'hanzi') return `${hanziGrid(q, result)}<label class="input-label" for="text-answer">輸入完整字詞（${q.input.expectedLength} 字）</label><input id="text-answer" class="text-answer" data-expected-length="${q.input.expectedLength ?? ''}" value="${escape(draft)}" type="text" lang="zh-Hant" inputmode="text" autocomplete="off" autocapitalize="off" spellcheck="false" ${disabled}><p class="answer-hint">可使用系統手寫或鍵盤。完成組字後，再按提交。</p>`;
    if (q.kind === 'pinyin') return pinyinFields(q, draft, result);
    if (q.kind === 'choice') return `<fieldset class="fieldset"><legend class="input-label">選擇一項</legend><div class="choice-list">${q.options.map(o => `<label class="choice-option"><input type="radio" name="choice" value="${escape(o.id)}" ${draft === o.id ? 'checked' : ''} ${disabled}><span>${escape(o.id)}. ${escape(o.text)}</span></label>`).join('')}</div></fieldset>`;
    if (q.kind === 'slots') return `<div class="slots">${q.expected.map((_, i) => `<div class="slot-field"><label for="slot-${i}">第 ${i + 1} 格（${q.input.expectedLengths[i]} 字）</label><input class="slot-answer" id="slot-${i}" data-slot="${i}" data-expected-length="${q.input.expectedLengths[i]}" value="${escape(draft[i])}" autocomplete="off" lang="zh-Hant" ${disabled}></div>`).join('')}</div>`;
    const long = !q.autoScorable || ['quote_matching','poem_recall'].includes(q.sourceType);
    return `<label class="input-label" for="text-answer">${q.sourceType === 'true_false' ? '請填「對」或「錯」' : !q.autoScorable ? '寫下你的答案（人工批改）' : `填寫答案${q.input.expectedLength && q.input.normalization !== 'quotation' ? `（${q.input.expectedLength} 字）` : ''}`}</label>${long ? `<textarea id="text-answer" class="long-answer" data-expected-length="${q.input.expectedLength ?? ''}" lang="zh-Hant" ${disabled}>${escape(draft)}</textarea>` : `<input class="text-answer" id="text-answer" data-expected-length="${q.input.expectedLength ?? ''}" value="${escape(draft)}" lang="zh-Hant" autocomplete="off" ${disabled}>`}${['quote_matching','poem_recall'].includes(q.sourceType) ? '<p class="answer-hint">可省略標點及空格；字詞仍須與題庫相符。</p>' : ''}`;
  }
  function renderQuestion() {
    clearAdvance(); composing = false; setView('quiz');
    const s = session, index = s.index, q = s.snap.questions[index], exam = s.snap.config.sessionType === 'exam';
    const result = exam ? null : s.results[index], draft = s.drafts[index];
    const count = s.snap.questions.length;
    const prompt = q.kind === 'hanzi' ? '看拼音，寫出完整字詞' : q.direction === 'hanzi-to-pinyin' ? q.entry.hanzi : q.prompt;
    screen.innerHTML = `<section aria-labelledby="quiz-title" data-question-id="${escape(q.id)}" data-kind="${q.kind}"><div class="quiz-head"><div><span class="eyebrow">${exam ? '模擬答卷' : s.retry ? '錯題重練' : '單項練習'} · 第 <span id="question-number">${index + 1}</span> / ${count} 題</span><h1 id="quiz-title">${A.LABELS[q.section]}</h1></div><button class="button quiet" id="restart-session" type="button">重新作答</button></div><div class="progress" aria-hidden="true"><span style="width:${(index + 1) / count * 100}%"></span></div>${exam ? `<p class="exam-status">答案暫存於本頁，交卷前可以修改，未即時批改。${!q.autoScorable ? '本題人工批改，不納入自動分母。' : ''}</p><nav class="exam-map" aria-label="答卷題目">${s.snap.questions.map((item, i) => `<button type="button" data-jump="${i}" class="${answered(s.drafts[i]) ? 'drafted' : ''}" aria-label="第 ${i + 1} 題" aria-current="${i === index}">${i + 1}</button>`).join('')}</nav>` : ''}<div class="panel"><div class="question-meta">${q.relation ? `<span class="chip relation">${q.relation === 'synonym' ? '近義詞' : '反義詞'}</span>` : ''}<span class="chip">${escape(lessonText(q, s))}</span><span class="chip">${q.kind === 'choice' ? '選擇題' : '填寫'}</span>${!q.autoScorable ? '<span class="chip manual">人工批改</span>' : ''}</div><div class="${q.direction === 'hanzi-to-pinyin' ? 'target-word' : 'prompt'}" id="question-prompt">${escape(prompt)}</div>${q.wordBank.length ? `<aside class="wordbank"><strong>依詞框作答</strong><div class="wordbank-words">${q.wordBank.map(word => `<span>${escape(word)}</span>`).join('')}</div></aside>` : ''}${q.sourceOptions.length && q.kind !== 'choice' && q.sourceType === 'choose_character' ? `<p class="subtle">可用字：${q.sourceOptions.map(o => escape(o.text)).join('、')}</p>` : ''}<form id="answer-form" novalidate>${answerFields(q, draft, result)}<p class="error" id="answer-error" role="alert" hidden></p>${!exam && !result ? '<div class="actions"><button type="button" id="submit-answer" class="button">提交答案</button></div>' : ''}</form><div id="feedback-region" role="status">${result ? feedback(q, result) : ''}</div>${!exam && result ? `<div class="actions"><button type="button" id="next-question" class="button" ${result.correct ? 'disabled' : ''}>${index + 1 === count ? '查看成績' : '下一題'}</button></div>` : ''}${exam ? `<div class="actions"><button class="button secondary" id="exam-prev" type="button" ${index === 0 ? 'disabled' : ''}>上一題</button><button class="button secondary" id="exam-next" type="button" ${index === count - 1 ? 'disabled' : ''}>下一題</button><button class="button push" id="exam-submit" type="button">交卷</button></div><div id="confirm-region"></div>` : ''}</div></section>`;
    $('#restart-session').addEventListener('click', () => { if (session === s) start(s.snap, s.retry); });
    const form = $('#answer-form');
    form.addEventListener('compositionstart', () => { if (session === s && s.index === index && view === 'quiz') composing = true; }, true);
    form.addEventListener('compositionend', () => { if (session !== s || s.index !== index || view !== 'quiz') return; composing = false; endedCompositionAt = performance.now(); saveDraft(); }, true);
    form.addEventListener('input', event => { if (event.isComposing) composing = true; saveDraft(); updatePreviews(); });
    form.addEventListener('change', () => { saveDraft(); updatePreviews(); });
    form.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      if (composing || event.isComposing || event.keyCode === 229) return;
      if (exam || performance.now() - endedCompositionAt < 80) { if (event.target.tagName !== 'TEXTAREA') event.preventDefault(); }
    });
    form.addEventListener('submit', event => { event.preventDefault(); if (!exam) submitPractice(false); });
    $('#submit-answer')?.addEventListener('click', () => submitPractice(true));
    $('#next-question')?.addEventListener('click', () => { if (session === s && s.index === index && !s.results[index]?.correct) advance(s, index); });
    screen.querySelectorAll('[data-tone-toggle]').forEach(button => button.addEventListener('click', () => {
      const row = button.closest('.pinyin-row'), open = !row.classList.contains('expanded');
      screen.querySelectorAll('.pinyin-row').forEach(r => { r.classList.remove('expanded'); r.querySelector('.tone-toggle')?.setAttribute('aria-expanded', 'false'); });
      row.classList.toggle('expanded', open); button.setAttribute('aria-expanded', String(open));
    }));
    screen.querySelectorAll('[data-tone]').forEach(button => button.addEventListener('click', () => {
      if (result || composing || session !== s) return;
      saveDraft(); s.drafts[index][Number(button.dataset.syllable)].tone = Number(button.dataset.tone); updatePreviews();
    }));
    if (exam) {
      $('#exam-prev').addEventListener('click', () => jump(index - 1, s, index));
      $('#exam-next').addEventListener('click', () => jump(index + 1, s, index));
      screen.querySelectorAll('[data-jump]').forEach(button => button.addEventListener('click', () => jump(Number(button.dataset.jump), s, index)));
      $('#exam-submit').addEventListener('click', () => requestExamSubmit(s));
    }
    if (result?.correct) scheduleAdvance(s, index);
  }
  function saveDraft() {
    if (view !== 'quiz' || !session || session.submitted) return;
    const s = session, q = s.snap.questions[s.index];
    if (s.snap.config.sessionType === 'practice' && s.results[s.index]) return;
    if (q.kind === 'pinyin') s.drafts[s.index] = [...screen.querySelectorAll('[data-pinyin]')].map((input, i) => ({letters:input.value, tone:s.drafts[s.index][i].tone}));
    else if (q.kind === 'slots') s.drafts[s.index] = [...screen.querySelectorAll('[data-slot]')].map(input => input.value);
    else if (q.kind === 'choice') s.drafts[s.index] = screen.querySelector('[name=choice]:checked')?.value || '';
    else s.drafts[s.index] = $('#text-answer')?.value || '';
    screen.querySelector(`[data-jump="${s.index}"]`)?.classList.toggle('drafted', answered(s.drafts[s.index]));
  }
  function updatePreviews() {
    const q = session?.snap.questions[session.index];
    if (!q || q.kind !== 'pinyin') return;
    session.drafts[session.index].forEach((value, i) => {
      const preview = $(`#preview-${i}`); if (preview) preview.textContent = value.letters ? C.markedPinyin(value.letters, value.tone) : '—';
      const toggle = screen.querySelector(`[data-tone-toggle="${i}"]`);
      if (toggle) toggle.textContent = `聲調：${value.tone === null ? '未選擇' : value.tone === 0 ? '輕聲' : value.tone + ' 聲'} ▾`;
      screen.querySelectorAll(`[data-syllable="${i}"]`).forEach(button => button.setAttribute('aria-pressed', String(Number(button.dataset.tone) === value.tone)));
    });
  }
  function answered(value) {
    return Array.isArray(value) ? value.some(item => typeof item === 'object' ? C.normalize(item.letters) || item.tone !== null : C.normalize(item)) : Boolean(C.normalize(value));
  }
  function complete(q, value) {
    if (q.kind === 'pinyin') return value.every(s => C.normalize(s.letters) && C.toneValid(s.tone));
    if (q.kind === 'slots') return value.every(v => C.normalize(v));
    return Boolean(C.normalize(value));
  }
  function submitPractice(explicit) {
    const s = session;
    if (view !== 'quiz' || !s || s.submitted || composing || (!explicit && performance.now() - endedCompositionAt < 80) || s.results[s.index]) return;
    saveDraft(); const q = s.snap.questions[s.index], value = s.drafts[s.index];
    if (!complete(q, value)) { $('#answer-error').textContent = '請完成答案及聲調後再提交。'; $('#answer-error').hidden = false; return; }
    s.results[s.index] = C.grade(q, value); renderQuestion();
  }
  function reference(q) {
    if (q.referenceCandidates.length > 1) return q.referenceCandidates.map(value => Array.isArray(value) ? value.join('、') : String(value)).join(' ／ ');
    return C.expectedText(q) || q.sample || '請交由人工批改。';
  }
  function feedback(q, result) {
    if (result.manual) return `<div class="feedback manual"><h3>已記錄作答</h3><p>本題交由人工批改，不計入自動成績。</p><p>參考答案：</p><p class="reference">${escape(reference(q))}</p></div>`;
    if (result.correct) return '<div class="feedback"><h3>答對了！</h3><p>約 1.5 秒後自動前進。</p></div>';
    return `<div class="feedback wrong"><h3>再看一看</h3><p>正確答案：</p><p class="reference">${escape(C.expectedText(q))}</p><p>看清楚後，按下方按鈕繼續。</p></div>`;
  }
  function scheduleAdvance(s, index) {
    if (document.hidden || view !== 'quiz' || session !== s || !s.results[index]?.correct) return;
    const token = generation;
    timer = setTimeout(() => { timer = null; if (session === s && generation === token && s.index === index && view === 'quiz' && !document.hidden) advance(s, index); }, 1500);
  }
  function advance(s, index) {
    if (session !== s || s.index !== index || !s.results[index]) return;
    clearAdvance();
    if (index + 1 >= s.snap.questions.length) { s.submitted = true; renderResults(); }
    else { s.index++; renderQuestion(); moveTop(); }
  }
  function jump(target, s, index) {
    if (session !== s || s.index !== index || s.submitted || composing || performance.now() < navLockUntil || target < 0 || target >= s.snap.questions.length) return;
    saveDraft(); navLockUntil = performance.now() + 250; s.index = target; renderQuestion(); moveTop();
  }
  function requestExamSubmit(s) {
    if (session !== s || composing || s.submitted) return;
    saveDraft();
    const unfinished = s.snap.questions.filter((q, i) => !complete(q, s.drafts[i])).length;
    $('#confirm-region').innerHTML = `<section class="confirm-box" aria-label="確認交卷"><h3>確認交卷？</h3><p>${unfinished ? `尚有 ${unfinished} 題未完成。自動題交卷後會按未答／不完整答案計為未答對。` : '所有題目已填寫。'}交卷後不能修改；人工題不納入自動計分。</p><div class="actions"><button type="button" id="confirm-submit" class="button">確認交卷</button><button type="button" id="cancel-submit" class="button secondary">繼續作答</button></div></section>`;
    $('#confirm-submit').addEventListener('click', () => {
      if (session !== s || composing || s.submitted || view !== 'quiz') return;
      saveDraft(); s.submitted = true; clearAdvance();
      s.results = s.snap.questions.map((q, i) => C.grade(q, s.drafts[i])); renderResults(); moveTop();
    });
    $('#cancel-submit').addEventListener('click', () => { $('#confirm-region').innerHTML = ''; });
    $('#confirm-submit').focus();
  }
  function answerText(q, value) {
    if (q.kind === 'pinyin') return value.map(s => C.markedPinyin(s.letters, s.tone) + (s.tone === null ? '（未選調）' : '')).join(' ');
    if (q.kind === 'choice') return q.options.find(o => o.id === value)?.text || '未作答';
    return Array.isArray(value) ? value.join('、') : C.normalize(value) || '未作答';
  }
  function renderResults() {
    clearAdvance(); setView('result'); const s = session;
    const summary = C.summarize(s.snap.questions, s.results);
    const wrong = s.snap.questions.filter((q, i) => s.results[i]?.correct === false);
    const review = s.snap.questions.map((q, i) => ({q, i, result:s.results[i]})).filter(row => !row.result?.correct);
    screen.innerHTML = `<section aria-labelledby="result-title"><div class="intro"><span class="eyebrow">${s.snap.config.sessionType === 'exam' ? '答卷已交回' : '本次練習已完成'}</span><h1 id="result-title">看看你的學習成果</h1></div><div class="panel"><div class="score-hero"><div class="score-number" id="score-rate">${summary.rate === null ? '—' : summary.rate + '<small>%</small>'}</div><div class="score-copy"><h2>繼續累積，一點點進步</h2><p id="score-count">${summary.total ? `自動計分答對 ${summary.correct} / ${summary.total} 題` : '本次為人工批改題，未產生自動分數'}</p><p class="subtle">共 ${s.snap.questions.length} 題 · 人工批改 ${summary.manual} 題，已排除於正確率</p></div></div><div class="section-scores">${summary.sections.map(row => `<div class="section-score" data-score-section="${row.section}"><strong>${A.LABELS[row.section]}</strong><div>${row.total ? `${row.correct} / ${row.total} 題答對` : '未計分'}${row.manual ? ` · ${row.manual} 題人工批改` : ''}</div></div>`).join('')}</div><div class="actions"><button class="button" id="retry-wrong" type="button" ${wrong.length ? '' : 'disabled'}>只重練錯題（${wrong.length}）</button><button class="button secondary" id="restart-result" type="button">整份重新作答</button><button class="button quiet" id="result-home" type="button">返回首頁</button></div><p class="answer-hint">只重練已判錯的題目；人工批改題另行查看。</p></div><div class="intro"><h2>錯題與人工批改記錄</h2><p>${review.length ? '對照題庫參考答案，記下下次要留意的地方。' : '本次自動計分題全部答對。'}</p></div><div class="review-list">${review.map(({q,i,result}) => `<article class="review-item ${result?.manual ? 'manual' : ''}" data-review-id="${escape(q.id)}"><span class="chip ${result?.manual ? 'manual' : ''}">${A.LABELS[q.section]} · ${result?.manual ? '待人工批改' : '未答對'}</span><p class="review-prompt">${escape(q.kind === 'hanzi' ? C.displayPinyin(q.entry.pinyin) : q.direction === 'hanzi-to-pinyin' ? q.entry.hanzi : q.prompt)}</p><p class="given-answer">你的答案：${escape(answerText(q, s.drafts[i]))}</p><p class="correct-answer">${result?.manual ? '參考答案' : '正確答案'}：${escape(reference(q))}</p></article>`).join('')}</div></section>`;
    $('#retry-wrong').addEventListener('click', () => { if (!wrong.length || session !== s) return; start({version:s.snap.version, bankVersion:s.snap.bankVersion, config:{...C.clone(s.snap.config),sessionType:'practice'}, questions:C.clone(wrong)}, true); });
    $('#restart-result').addEventListener('click', () => start(s.snap, s.retry)); $('#result-home').addEventListener('click', leave);
  }
  document.addEventListener('visibilitychange', () => {
    clearAdvance();
    if (!document.hidden && view === 'quiz' && session?.snap.config.sessionType === 'practice' && session.results[session.index]?.correct) scheduleAdvance(session, session.index);
  });
  window.addEventListener('pagehide', clearAdvance);
  window.addEventListener('pageshow', () => { if (view === 'quiz' && session?.results[session.index]?.correct) { clearAdvance(); scheduleAdvance(session, session.index); } });
  load();
})();
