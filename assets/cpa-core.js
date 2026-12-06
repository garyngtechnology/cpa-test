(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.CPACore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const APP_VERSION = '0.1.0-r2-consolidated.candidate.1';
  const normalize = value => String(value == null ? '' : value).normalize('NFC').trim();
  const letters = value => normalize(value).toLowerCase();
  const characters = value => Array.from(normalize(value));
  const toneValid = value => Number.isInteger(value) && value >= 0 && value <= 4;
  const clone = value => JSON.parse(JSON.stringify(value));
  function freeze(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze); Object.freeze(value);
    }
    return value;
  }
  const marks = {a:'āáǎà', e:'ēéěè', i:'īíǐì', o:'ōóǒò', u:'ūúǔù', ü:'ǖǘǚǜ'};
  function markedPinyin(value, tone) {
    const base = letters(value);
    if (!/^[a-zü]+$/u.test(base) || !toneValid(tone) || tone === 0) return base;
    let position = base.indexOf('a');
    if (position < 0) position = base.indexOf('e');
    if (position < 0 && base.includes('ou')) position = base.indexOf('o');
    if (position < 0) for (let i = base.length - 1; i >= 0; i--) if (marks[base[i]]) { position = i; break; }
    if (position < 0) return base;
    return base.slice(0, position) + marks[base[position]][tone - 1] + base.slice(position + 1);
  }
  function parsePinyin(value) {
    let base = letters(value), tone = 0, count = 0;
    for (const [vowel, accents] of Object.entries(marks)) {
      base = Array.from(base, character => {
        const index = accents.indexOf(character);
        if (index < 0) return character;
        tone = index + 1; count++; return vowel;
      }).join('');
    }
    const digit = base.match(/[0-4]$/u);
    if (digit) { if (count) return null; tone = Number(digit[0]); base = base.slice(0, -1); }
    if (count > 1 || !/^[a-zü]+$/u.test(base) || !/[aeiouü]/u.test(base)) return null;
    return {letters:base, tone};
  }
  const displayPinyin = syllables => syllables.map(s => markedPinyin(s.letters, s.tone)).join(' ');
  function shuffle(items, random = Math.random) {
    const result = [...items];
    for (let i = result.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1)); [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  function gradeHanzi(entry, value) {
    const answer = normalize(value);
    const correct = [entry.hanzi, ...(entry.acceptedAnswers?.hanzi || [])].includes(answer);
    const expected = correct ? answer : entry.hanzi;
    const actual = characters(answer), target = characters(expected);
    const cells = Array.from({length:Math.max(actual.length, target.length)}, (_, i) => ({
      actual:actual[i] || '', expected:target[i] || '', correct:actual[i] === target[i],
      missing:i >= actual.length, extra:i >= target.length
    }));
    return {correct, answer, expected, cells, lengthMismatch:actual.length !== target.length};
  }
  function gradePinyin(entry, values) {
    const submitted = (Array.isArray(values) ? values : []).map(s => ({letters:letters(s.letters), tone:s.tone}));
    const comparisons = [entry.pinyin, ...(entry.acceptedAnswers?.pinyin || [])].map(candidate => {
      const cells = candidate.map((expected, i) => {
        const actual = submitted[i] || {letters:'', tone:null};
        return {lettersCorrect:actual.letters === expected.letters,
          toneCorrect:toneValid(actual.tone) && actual.tone === expected.tone, actual, expected};
      });
      return {cells, penalty:Math.abs(candidate.length - submitted.length) + cells.reduce((n, c) => n + Number(!c.lettersCorrect) + Number(!c.toneCorrect), 0)};
    });
    comparisons.sort((a, b) => a.penalty - b.penalty);
    return {correct:comparisons[0].penalty === 0, cells:comparisons[0].cells, answer:submitted, expected:entry.pinyin};
  }
  const quotation = value => normalize(value).replace(/[\s，。！？；：、,.!?;:「」『』“”‘’]/gu, '');
  function expectedText(q) {
    if (q.kind === 'hanzi') return q.entry.hanzi;
    if (q.kind === 'pinyin') return displayPinyin(q.entry.pinyin);
    if (q.kind === 'choice') return q.options.find(o => o.id === q.correctOptionId)?.text || '';
    if (q.sourceType === 'true_false') return q.expected === true ? '對' : '錯';
    if (Array.isArray(q.expected)) return q.expected.join('、');
    return q.expected == null ? '' : String(q.expected);
  }
  function grade(q, value) {
    // This gate is independent of input: reference candidates never become strict answers.
    if (!q.autoScorable) return {correct:null, manual:true, answer:clone(value == null ? '' : value), expected:expectedText(q)};
    let result;
    if (q.kind === 'hanzi') result = gradeHanzi(q.entry, value);
    else if (q.kind === 'pinyin') result = gradePinyin(q.entry, value);
    else if (q.kind === 'slots') {
      const answer = (Array.isArray(value) ? value : []).map(normalize);
      const cells = q.expected.map((expected, i) => ({actual:answer[i] || '', expected, correct:answer[i] === expected}));
      result = {correct:answer.length === q.expected.length && cells.every(c => c.correct), answer, cells};
    } else if (q.kind === 'choice') {
      result = {correct:q.options.length === 4 && q.options.some(o => o.id === value) && value === q.correctOptionId, answer:value};
    } else if (q.sourceType === 'true_false') {
      const answer = normalize(value);
      const mapped = ['對','正確'].includes(answer) ? true : ['錯','錯誤'].includes(answer) ? false : null;
      result = {correct:mapped !== null && mapped === q.expected, answer};
    } else {
      const answer = normalize(value), canonical = normalize(q.expected);
      const clean = ['quote_matching','poem_recall'].includes(q.sourceType) ? quotation : normalize;
      const inBank = !q.wordBank.length || q.wordBank.includes(answer);
      // R2 candidates are provenance, not automatically accepted alternatives.
      result = {correct:inBank && clean(answer) === clean(canonical), answer};
    }
    return {...result, manual:false, expected:expectedText(q)};
  }
  function summarize(questions, results) {
    const sections = new Map();
    questions.forEach((q, i) => {
      if (!sections.has(q.section)) sections.set(q.section, {section:q.section, total:0, correct:0, manual:0, wrongIds:[]});
      const s = sections.get(q.section); const result = results[i];
      if (!q.autoScorable || !result || result.manual) s.manual++;
      else { s.total++; if (result.correct) s.correct++; else s.wrongIds.push(q.id); }
    });
    const rows = [...sections.values()];
    const total = rows.reduce((n, s) => n + s.total, 0), correct = rows.reduce((n, s) => n + s.correct, 0);
    return {total, correct, rate:total ? Math.round(correct / total * 100) : null,
      manual:rows.reduce((n, s) => n + s.manual, 0), sections:rows};
  }
  return Object.freeze({APP_VERSION, normalize, letters, characters, toneValid, clone, freeze, markedPinyin, parsePinyin, displayPinyin, shuffle,
    gradeHanzi, gradePinyin, expectedText, grade, summarize});
});
