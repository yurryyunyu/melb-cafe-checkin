// Chinese / English interface. Translates presentation only; saved data and cafe data stay unchanged.
(() => {
'use strict';
const EN = new Map(Object.entries(window.MCC_EN || {}));
const ZH = /[\u3400-\u9fff]/;
const SP = '#fdSplash,#vlSplash,#xuSplash';
// 《七时四十》 chapter text stays Chinese in this version.
const KEEP_ZH = '#qsssPaper';
const ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];
const WEEK = {'一':'Mon','二':'Tue','三':'Wed','四':'Thu','五':'Fri','六':'Sat','日':'Sun'};
const PUNCT = {'，':', ','。':'.','！':'!','？':'?','：':': ','；':'; ','（':'(','）':')','「':'"','」':'"','『':'"','』':'"','《':'"','》':'"','【':'[','】':']','、':', ','～':'~'};
let lang = 'zh';
// Default is Chinese: only an explicit saved choice switches to English.
try {
  if (localStorage.getItem('mcc.lang') === 'en') lang = 'en';
} catch (e) {}
const cafes = new Map();
for (const c of window.SEED_CAFES || []) {
  if (!c.en || ZH.test(c.en)) continue;
  for (const k of ['name', 'short']) if (c[k] && ZH.test(c[k])) cafes.set(c[k], c.en);
}
const norm = s => String(s).replace(/\s+/g, ' ').trim();
const isContent = ch => /[\u3400-\u9fffA-Za-z0-9{]/.test(ch);
function splitCore(s) {
  const m = /[\u3400-\u9fffA-Za-z0-9{]/.exec(s);
  if (!m) return [s, '', ''];
  const start = m.index;
  let end = s.length;
  const pairs = {'）':'（',')':'(','」':'「','』':'『','》':'《','】':'【',']':'['};
  while (end > start) {
    const ch = s[end - 1];
    if (/[\u3400-\u9fffA-Za-z0-9}]/.test(ch)) break;
    if (pairs[ch] && s.slice(start, end).includes(pairs[ch])) break;
    end--;
  }
  return [s.slice(0, start), s.slice(start, end), s.slice(end)];
}
const exact = new Map();
const patterns = [];
const escRe = s => s.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');
for (const [key, value] of EN) {
  exact.set(norm(key), value);
  if (!/\{(?:\d+|[a-z]+)\}/.test(key)) continue;
  const ids = [];
  let re = '', last = 0, m;
  const ph = /\{(\d+|[a-z]+)\}/g;
  while ((m = ph.exec(key))) {
    re += escRe(key.slice(last, m.index));
    re += '([\\s\\S]*?)';
    ids.push(m[1]);
    last = m.index + m[0].length;
  }
  re += escRe(key.slice(last));
  const literal = key.replace(/\{(?:\d+|[a-z]+)\}/g, '');
  const weight = (literal.match(/[\u3400-\u9fff]/g) || []).length * 2 + (literal.match(/[A-Za-z]/g) || []).length * .5;
  if (weight > 0) patterns.push({re: new RegExp('^' + re + '$'), ids, value, weight, key});
}
patterns.sort((a, b) => b.weight - a.weight);
function fill(value, vars) {
  return value.replace(/\{(\d+|[a-z]+)\}/g, (all, id) => Object.prototype.hasOwnProperty.call(vars, id) ? String(vars[id]) : all);
}
const GREET_PRE = ['这么晚还来，夜猫子呀！', '早上好！'];
const cache = new Map();
const enPunct = s => s.replace(/[，。！？：；（）「」『』《》【】、～]/g, c => PUNCT[c]);

function english(input, depth = 0) {
  if (input == null) return input;
  const raw = String(input);
  if (!ZH.test(raw)) return raw;
  if (cache.has(raw)) return cache.get(raw);
  const lead = raw.match(/^\s*/)[0], trail = raw.match(/\s*$/)[0];
  let body = norm(raw), result = null;
  if (cafes.has(body)) result = cafes.get(body);
  else if (exact.has(body)) result = exact.get(body);
  // v52: barista lines are wrapped in 「」; translate the inside, then use curly quotes
  const quoted = result == null && depth < 5 ? /^「([\s\S]+)」$/.exec(body) : null;
  if (quoted) {
    const inner = english(quoted[1], depth + 1);
    if (inner !== quoted[1]) result = '“' + inner.replace(/^["“]|["”]$/g, '') + '”';
  }
  // v52: trailing …… is trimmed before pattern matching, so match this closed-cafe line here
  if (result == null && depth < 5 && !quoted) {
    const wish = /^要是还能再给你做一杯 (.+?) 就好了……$/.exec(body);
    if (wish) result = 'If only I could make you one more ' + english(wish[1], depth + 1) + '…';
  }
  // v52: greeting prefixes are translated separately from the line that follows
  if (result == null && depth < 5 && !quoted) {
    for (const pre of GREET_PRE) {
      if (body.startsWith(pre) && body.length > pre.length) {
        const rest = english(body.slice(pre.length), depth + 1);
        if (!ZH.test(rest)) { result = exact.get(pre) + ' ' + rest; break; }
      }
    }
  }
  if (result == null && depth < 5) {
    // preserve multiple lines as separate translated lines
    if (raw.trim().includes('\n')) {
      const lines = raw.trim().split('\n');
      const translated = lines.map(l => english(l, depth + 1));
      if (translated.some((l, i) => l !== lines[i])) result = translated.join('\n');
    }
    if (result == null) result = translateCore(body, depth);
  }
  const out = result == null ? raw : lead + result + trail;
  if (cache.size > 6000) cache.clear();
  if (depth === 0 || !ZH.test(out)) cache.set(raw, out);
  return out;
}

function translateCore(s, depth) {
  const [pre, core, post] = splitCore(s);
  if (!core) return null;
  const wrap = x => {
    if (!pre && !post) return x;
    const p = enPunct(pre), q = enPunct(post).replace(/\s+$/, '');
    // a sentence already ending in punctuation doesn't need a duplicate
    return p + x.trim() + q;
  };
  if (cafes.has(core)) return wrap(cafes.get(core));
  if (exact.has(core)) return wrap(exact.get(core));

  // Common combinations rendered from separate values.
  {
    let m;
    if ((m = /^(.+?) logo$/.exec(s)) && ZH.test(m[1])) return english(m[1], depth + 1) + ' logo';
    if (/^(HENGFU|YONGKANG|JING'AN|HUANGPU) 手绘地图$/.test(s)) return s.replace('手绘地图', 'hand-drawn map');
    if ((m = /^(HENGFU|YONGKANG|JING'AN|HUANGPU)\s+(.+)$/.exec(s))) return m[1] + ' ' + english(m[2], depth + 1);
    if ((m = /^Lv\.(\d+)\s+(.+)$/.exec(s))) return 'Lv.' + m[1] + ' ' + english(m[2], depth + 1);
    if ((m = /^([春夏秋冬])·(\d+)$/.exec(s))) return exact.get(m[1]) + ' ' + m[2];
    if ((m = /^第\s*(\d+)\s*章\s*·\s*[？?]+$/.exec(s))) return 'Chapter ' + m[1] + ' · ???';
    if ((m = /^(.+?)\s*([🪙🫘].*)$/u.exec(s))) {
      const left = m[1].trim();
      if (exact.has(left)) {
        const right = m[2].replace(/[一-龥]+/g, x => exact.get(x) || x);
        if (!ZH.test(right)) return left ? exact.get(left) + ' ' + right : right;
      }
    }
    if ((m = /^第\s*(\d+)\s*天$/.exec(core))) return wrap('Day ' + m[1]);
    if ((m = /^([春夏秋冬])季\s*第\s*(\d+)\s*天$/.exec(core))) return wrap(exact.get(m[1]) + ', day ' + m[2]);
  }

  {
    const bonus = /^打卡加成 ×(.+?)：(.+)$/.exec(core);
    if (bonus) return wrap('Check-in bonus ×' + bonus[1] + ': ' + english(bonus[2], depth + 1));
  }

  {
    const dist = /^距你\s*(.+)$/.exec(core);
    if (dist) return wrap(english(dist[1], depth + 1) + ' away');
  }

  let partial = null, partialScore = Infinity;
  const consider = candidate => {
    if (candidate == null) return null;
    if (!ZH.test(candidate)) return candidate;
    const score = (candidate.match(/[\u3400-\u9fff]/g) || []).length;
    if (score < partialScore) { partial = candidate; partialScore = score; }
    return null;
  };

  // composite labels such as region · address · distance
  let composite = null;
  const pieces = s.split(/(\s+·\s+)/);
  if (pieces.length > 1) {
    let changed = false;
    const joined = pieces.map((p, i) => {
      if (i % 2 || !ZH.test(p)) return p;
      const tr = english(p, depth + 1);
      if (tr !== p) changed = true;
      return tr;
    }).join('');
    if (changed) {
      composite = joined;
      if (!ZH.test(joined)) return joined;
    }
  }

  let tries = 0;
  for (const p of patterns) {
    const m = p.re.exec(core);
    if (!m) continue;
    if (++tries > 400) break; // v52: the bigger English dictionary has more overlapping patterns
    const vars = {};
    p.ids.forEach((id, i) => {
      const rawPart = m[i + 1].trim();
      let tr = english(rawPart, depth + 1);
      if (rawPart && !ZH.test(rawPart)) {
        // fragments such as "；已获得：..." may start with Chinese punctuation
      } else if (/^[；，。：]/.test(rawPart)) {
        tr = /[；，]/.test(rawPart[0]) ? (rawPart[0] === '；' ? '; ' : ', ') + english(rawPart.slice(1), depth + 1) : enPunct(rawPart[0]).trim() + ' ' + english(rawPart.slice(1), depth + 1);
      }
      vars[id] = tr;
    });
    const candidate = wrap(fill(p.value, vars).replace(/\s{2,}/g, ' ').trim());
    const done = consider(candidate);
    if (done != null) return done;
  }
  if (composite != null) consider(composite);

  // lists and consecutive sentences
  const segs = s.split(/(、|。|！|？|；)/);
  if (segs.length > 1) {
    let changed = false, joined = '';
    for (let i = 0; i < segs.length; i += 2) {
      const p = segs[i], sep = segs[i + 1] || '';
      let tr = p;
      if (ZH.test(p)) {
        tr = english(p, depth + 1);
        if (tr !== p) changed = true;
      }
      joined += tr;
      if (sep) {
        if (changed || !ZH.test(s)) {
          joined += sep === '、' ? ', ' : sep === '。' ? '.' : sep === '！' ? '!' : sep === '？' ? '?' : ';';
          if (sep !== '、' && i + 2 < segs.length && segs[i + 2]) joined += ' ';
        } else joined += sep;
      }
    }
    if (changed) {
      const done = consider(joined);
      if (done != null) return done;
    }
  }
  // Labels followed by a colon, e.g. a translated status followed by an explanation.
  const colon = /^(.+?)：(.+)$/.exec(s);
  if (colon) {
    const a = english(colon[1], depth + 1), b = english(colon[2], depth + 1);
    if (a !== colon[1] || b !== colon[2]) {
      const candidate = a + ': ' + b;
      const done = consider(candidate);
      if (done != null) return done;
    }
  }
  return partial;
}

function t(key, vars) {
  if (key == null) return key;
  const s = String(key);
  const out = lang === 'en' ? english(s) : s;
  return vars ? fill(out, Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, lang === 'en' && typeof v === 'string' ? english(v) : v]))) : out;
}

const textState = new WeakMap();
const attrState = new WeakMap();
function skipAll(el) {
  return !el || !!el.closest(SP + ',' + KEEP_ZH + ',#langToggle,[data-no-i18n],script,style,[contenteditable="true"]');
}
function translateNode(node) {
  const parent = node.parentElement;
  if (skipAll(parent) || parent.closest('textarea,pre,.cx-logo')) return;
  const current = node.nodeValue;
  const state = textState.get(node);
  if (lang === 'zh') {
    if (state) {
      if (current === state.out && current !== state.orig) node.nodeValue = state.orig;
      textState.delete(node);
    }
    return;
  }
  if (state && current === state.out) return;
  let out;
  if (parent.closest('.cal-wk > span') && WEEK[current.trim()]) out = current.replace(current.trim(), WEEK[current.trim()]);
  else if (parent.closest('.fdb-ava')) {
    const name = parent.parentElement && parent.parentElement.querySelector('.fdb-name b');
    const translated = name ? english(name.textContent.trim()) : '';
    out = translated && !ZH.test(translated) ? translated[0].toUpperCase() : english(current);
  }
  else out = english(current);
  if (out !== current) {
    const opt = parent.closest('option');
    if (opt && !opt.hasAttribute('value')) opt.setAttribute('value', opt.value);
    textState.set(node, {orig: current, out});
    node.nodeValue = out;
  } else textState.delete(node);
}
function translateAttrs(el) {
  if (skipAll(el)) return;
  let states = attrState.get(el);
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const current = el.getAttribute(a);
    const st = states && states[a];
    if (lang === 'zh') {
      if (st) {
        if (current === st.out && current !== st.orig) el.setAttribute(a, st.orig);
        delete states[a];
      }
      continue;
    }
    if (st && current === st.out) continue;
    const out = english(current);
    if (out !== current) {
      if (!states) { states = {}; attrState.set(el, states); }
      states[a] = {orig: current, out};
      el.setAttribute(a, out);
    } else if (states) delete states[a];
  }
}
function walk(root) {
  if (!root) return;
  if (root.nodeType === 3) { translateNode(root); return; }
  if (root.nodeType !== 1 && root.nodeType !== 9) return;
  if (root.nodeType === 1) {
    if (skipAll(root)) return;
    translateAttrs(root);
    if (root.matches('textarea,pre,.cx-logo')) return;
  }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
    acceptNode(n) {
      if (n.nodeType === 1 && n.matches(SP + ',' + KEEP_ZH + ',#langToggle,[data-no-i18n],script,style,[contenteditable="true"]')) return NodeFilter.FILTER_REJECT;
      if (n.nodeType === 1 && n !== root && n.matches('textarea,pre,.cx-logo')) {
        translateAttrs(n);
        if (n.matches('.cx-logo')) n.querySelectorAll('img').forEach(translateAttrs);
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  const nodes = [];
  while (tw.nextNode()) nodes.push(tw.currentNode);
  for (const n of nodes) n.nodeType === 3 ? translateNode(n) : translateAttrs(n);
}

let button = null;
function syncButton() {
  if (!button) return;
  const app = document.getElementById('app');
  const home = !!app && app.dataset.view === 'list';
  document.documentElement.classList.toggle('lang-home', home);
  button.hidden = !home;
}
function syncDocumentLanguage() {
  // The approved splash inherits the document language for Chinese font selection.
  // While it is present, keep the root language unchanged without touching the splash itself.
  const splashing = !!document.querySelector(SP);
  const value = lang === 'en' ? 'en' : 'zh-CN';
  const rootLang = splashing ? 'zh-CN' : value;
  if (document.documentElement.lang !== rootLang) document.documentElement.lang = rootLang;
  if (document.body) {
    for (const el of document.body.children) {
      if (el.matches(SP + ',script,style')) continue;
      if (splashing && lang === 'en') {
        if (!el.hasAttribute('lang')) { el.setAttribute('lang', 'en'); el.setAttribute('data-i18n-lang', ''); }
      } else if (el.hasAttribute('data-i18n-lang')) {
        el.removeAttribute('lang'); el.removeAttribute('data-i18n-lang');
      }
    }
  }
}
function serialNote() {
  const page = document.getElementById('qsssList') || document.getElementById('qsssReader');
  const old = document.getElementById('qsssLangNote');
  if (lang !== 'en' || !page) { if (old) old.remove(); return; }
  if (old && old.parentElement === page) return;
  if (old) old.remove();
  const n = document.createElement('p');
  n.id = 'qsssLangNote';
  n.className = 'qsss-lang-note';
  n.lang = 'en';
  n.textContent = 'The story itself is currently in Chinese.';
  const head = page.querySelector('.qsss-head');
  if (head) head.insertAdjacentElement('afterend', n); else page.prepend(n);
}
function updateButton() {
  syncDocumentLanguage();
  document.documentElement.dataset.lang = lang;
  if (!button) return;
  button.setAttribute('aria-label', lang === 'en' ? 'Language: English. Switch to Chinese' : '语言：中文。切换到英文');
  button.title = lang === 'en' ? 'Switch to Chinese' : '切换到 English';
  button.querySelector('[data-l=zh]').classList.toggle('on', lang === 'zh');
  button.querySelector('[data-l=en]').classList.toggle('on', lang === 'en');
}
function setLang(next, save = true) {
  if (next !== 'zh' && next !== 'en') return;
  lang = next;
  if (save) { try { localStorage.setItem('mcc.lang', lang); } catch (e) {} }
  walk(document.documentElement);
  updateButton();
  syncButton();
  serialNote();
  window.dispatchEvent(new CustomEvent('mcc:lang', {detail: {lang}}));
}
const observer = new MutationObserver(records => {
  let viewChanged = false;
  for (const r of records) {
    if (r.type === 'attributes') {
      if (r.attributeName === 'data-view') viewChanged = true;
      else if (lang === 'en') translateAttrs(r.target);
    } else if (r.type === 'characterData') {
      if (lang === 'en') translateNode(r.target);
    } else {
      if (lang === 'en') for (const n of r.addedNodes) walk(n);
    }
  }
  if (viewChanged) syncButton();
  serialNote();
  for (const r of records) {
    if (r.target === document.body && r.type === 'childList') { syncDocumentLanguage(); break; }
  }
});
observer.observe(document.documentElement, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS, 'data-view']});

for (const name of ['alert', 'confirm', 'prompt']) {
  const original = window[name];
  if (typeof original !== 'function') continue;
  window[name] = function (...args) {
    if (lang === 'en' && args.length) args[0] = t(args[0]);
    return original.apply(this, args);
  };
}

function mount() {
  if (button) return;
  button = document.createElement('button');
  button.type = 'button';
  button.id = 'langToggle';
  button.hidden = true;
  button.innerHTML = '<span data-l="zh" lang="zh-CN">中</span><span class="lang-sep" aria-hidden="true">/</span><span data-l="en" lang="en">EN</span>';
  button.addEventListener('click', () => setLang(lang === 'zh' ? 'en' : 'zh'));
  document.body.appendChild(button);
  updateButton();
  walk(document.documentElement);
  syncButton();
  serialNote();
}
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-set-lang]');
  if (b) setLang(b.getAttribute('data-set-lang'));
});
window.addEventListener('hashchange', syncButton);
if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount, {once: true});

window.I18N = {t, setLang, get lang() { return lang; }, refresh: () => { walk(document.documentElement); syncButton(); }};
window.t = t;
})();
