/* 大野芸術祭 運営ページ（サンプル）
   データは data.js の SAMPLE。押した内容はこのブラウザの localStorage にだけ残す（本番はGASでシートに書く）。 */
(() => {
'use strict';
// data.js を書き換えたら保存の場所も変わる＝前に押した内容は消え、新しいデータから始まる
const KEY = 'ohno-portal-sample-' + [...JSON.stringify(window.SAMPLE)].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7).toString(36);
const copy = o => JSON.parse(JSON.stringify(o));
let DB = load();
function load(){
  try { const s = localStorage.getItem(KEY); if (s) return JSON.parse(s); } catch (e) { /* 壊れていたら最初から */ }
  return normalize(copy(window.SAMPLE));
}
function save(){ try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { /* 保存できなくても画面は動かす */ } }
/* data.js の手順は [名前, 担当チーム, 期限, 状態, 担当の人] の配列。画面では {t, team, who, due, s} にそろえる（s：'' まだ／'進行中'／'済'。del：消した） */
function normalize(db){
  db.tasks.forEach(t => { t.steps = t.steps.map(x => ({t:x[0], team:x[1], due:x[2], s:x[3] === 1 ? '済' : x[3] || '', who:x[4] || '', ask:x[5] ? {n:1, what:'', pay:'なし', fare:'なし', ...x[5]} : null, helpers:x[6] || []})); t.wait = t.wait || []; });
  db.teams.filter(tm => tm.id !== 'jim').forEach(tm => db.spaces.push({id:'t-' + tm.id, name:tm.name + (tm.kind === 'プロジェクト' ? '' : 'チーム'), who:tm.name + 'の人', use:tm.name + 'のタスク'}));
  [...db.tasks, ...db.artists, ...db.venues, ...db.events].forEach(x => { x.log = x.log || []; x.files = x.files || []; });
  [...db.artists, ...db.venues].forEach(x => { x.extra = x.extra || []; });
  db.consults.forEach(c => { c.picks = c.picks || {}; });
  db.artists.forEach(a => db.spaces.push({id:'a-' + a.id, name:'アーティスト ' + a.id, who:'そのアーティスト・コーディネーター・会場の担当', use:'制作・展示・搬入の打合せ'}));
  return db;
}

/* ---------- 日付 ---------- */
const TODAY = DB.today, ASK = DB.askDays;
const open = x => !!x.ask && !isDone(x) && (x.helpers || []).length < x.ask.n; // お手伝いを募集中（人数に達していない）
const helpText = a => `${a.n}人・謝礼${a.pay}・交通費${a.fare}`;
const pad = n => String(n).padStart(2, '0');
const toD = s => new Date(s + 'T00:00:00');
const fmt = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const days = (a, b) => Math.round((toD(b) - toD(a)) / 864e5);
const addDays = (s, n) => { const d = toD(s); d.setDate(d.getDate() + n); return fmt(d); };
const md = s => `${Number(s.slice(5, 7))}/${Number(s.slice(8))}`;
const DOW = '日月火水木金土';
const mdw = s => `${md(s)}（${DOW[toD(s).getDay()]}）`;
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

/* ---------- 画面の状態 ---------- */
const U = {tab:'plan', detail:null, hist:[], open:{}, me:(() => { try { return localStorage.getItem(KEY + '-me'); } catch (e) { return null; } })() || DB.people[0], form:null, cform:null, closing:null, flagFor:null, scroll:null, calMonth:TODAY.slice(0, 7), view:{art:'card', ven:'card'}};

/* ---------- データの組み立て ---------- */
const isDone = x => x.s === '済';
function model(){
  /* アーティスト・会場の手順＝共通の型（準備の型）＋その組・会場だけで足した手順（extra） */
  const isTeam = w => DB.teams.some(tm => tm.id === w);
  const own = (ref, tpl) => [...tpl.map(([t, w, d]) => ({t, team:isTeam(w) ? w : '', who:isTeam(w) ? '' : w, due:d, s:ref.s[t] || ''})), ...ref.extra.map((x, k) => ({...x, extra:k}))];
  const art = DB.artists.map(a => ({id:'a-' + a.id, kind:'artist', team:'coord', title:'アーティスト ' + a.id, sub:[a.kind, a.genre].filter(Boolean).join('・'), owner:'コーディネーター', ref:a, steps:own(a, DB.artistSteps)}));
  const ven = DB.venues.map(v => ({id:'v-' + v.id, kind:'venue', team:'jim', title:v.id, sub:'使うアーティスト：' + v.artists, owner:'事務局', ref:v, steps:own(v, DB.venueSteps)}));
  const agg = (id, list, tpl, team, title, owner, about) => ({id, kind:'agg', of:list, team, title, owner, about,
    steps:tpl.map(([t, w, d], n) => { const s = list.map(i => i.steps[n].s), k = s.filter(x => x === '済').length;
      return {t, team:isTeam(w) ? w : '', who:isTeam(w) ? '' : w, due:d, s:k === list.length ? '済' : s.some(Boolean) ? '進行中' : '', cnt:`${k}/${list.length}`}; })});
  const aggs = [agg('all-art', art, DB.artistSteps, 'coord', 'アーティストごとの準備（8組）', 'コーディネーター', '8組それぞれ、広報素材から搬出まで同じ流れで進める。'),
                agg('all-ven', ven, DB.venueSteps, 'jim', '会場ごとの準備（6会場）', '事務局', '会場それぞれ、オーナーの了承からご挨拶まで同じ流れで進める。')];
  const items = [...DB.tasks.map(t => ({...t, kind:'task', ref:t, steps:t.steps.filter(x => !x.del)})), ...aggs]; // 消した手順は出さない（行は残す）
  return {items, art, ven, all:[...items, ...art, ...ven]};
}
let M = model();
const byId = id => M.all.find(i => i.id === id);
const teamName = id => (DB.teams.find(t => t.id === id) || {name:''}).name;
const whoText = x => x.who || teamName(x.team) || '担当なし'; // 人が決まっていなければ担当チーム
const myTeams = () => DB.member[U.me] || [];
/* タスクの前後：前のタスク（wait）と、後のタスク */
const befores = i => (i.wait || []).map(byId).filter(Boolean);
const afters = i => M.items.filter(x => (x.wait || []).includes(i.id));
const waitingOn = i => status(i) === 'done' ? [] : befores(i).filter(x => status(x) !== 'done');
const blocked = i => waitingOn(i).length > 0 && !!next(i) && days(TODAY, next(i).due) <= ASK; // 前が終わっていないのに、こちらの期限が近い
const otherTeams = i => [...new Set(i.steps.map(x => x.team).filter(t => t && t !== i.team))];
const due = i => i.steps.reduce((m, x) => x.due > m ? x.due : m, i.steps[0]?.due || TODAY);
const byDue = i => i.steps.map((x, n) => n).sort((a, b) => i.steps[a].due.localeCompare(i.steps[b].due) || a - b); // 足した手順も期限の順に
const next = i => i.steps[byDue(i).find(n => !isDone(i.steps[n]))];
const lateStep = x => !isDone(x) && x.due < TODAY;
const soonStep = x => !x.s && x.due >= TODAY && days(TODAY, x.due) <= ASK;

/* 状態は手順と日付から自動で決める。担当が知らせるのは「保留中」「相談したい」だけ。上から順に当てはめる */
function status(i){
  if (i.steps.length && i.steps.every(isDone)) return 'done';
  if (!i.owner) return next(i) && (lateStep(next(i)) || days(TODAY, next(i).due) <= ASK) ? 'none' : 'free'; // 担当なしは、期限が近づいたら赤
  if (i.flag === '相談したい') return 'help';
  if (i.steps.some(lateStep)) return 'over';
  if (i.flag === '保留中') return 'wait';
  if (next(i) && soonStep(next(i))) return 'soon';
  if (i.steps.some(x => x.s)) return 'doing';
  return 'todo';
}
const ST = {done:['終わった','gray'], none:['担当なし','red'], free:['担当なし','pale'], help:['相談したい','red'], over:['期限すぎ','red'], wait:['保留中','yellow'], soon:['期限が近い','yellow'], doing:['進めている','green'], todo:['まだ','pale']};
const isRed = i => ST[status(i)][1] === 'red';
const waitTag = i => blocked(i) ? '<span class="tag wtag">前のタスク未完了</span>' : '';
const teamChips = i => otherTeams(i).map(t => `<span class="tchip">＋${esc(teamName(t))}</span>`).join('');

/* ---------- 共通の部品 ---------- */
const NEXT = {'':'進行中', '進行中':'済', '済':''};
const cellMark = x => isDone(x) ? ['✓', 'c-done'] : x.s ? ['▶', 'c-doing'] : lateStep(x) ? ['！', 'c-over'] : ['・', 'c-none'];
/* 手順の印。押すたびに ・→▶→✓。まとめの行（8組など）は数えるだけなので押せない */
function cell(i, n, big){
  const x = i.steps[n], [m, k] = cellMark(x);
  if (i.kind === 'agg') return `<span class="cell ${k} ro ${big ? 'big' : ''}">${m}</span>`;
  return `<button class="cell ${k} ${big ? 'big' : ''}" data-act="cell" data-id="${i.id}" data-n="${n}" title="${esc(x.t)}" aria-label="${esc(i.title + '：' + x.t)}（いま ${x.s === '済' ? '済' : x.s ? 'やっている' : 'まだ'}）">${m}</button>`;
}
function stepRow(i, n, opt = {}){
  const x = i.steps[n];
  if (opt.edit && U.edit && U.edit[0] === i.id && U.edit[1] === n) return stepForm(i, n);
  return `<div class="step ${isDone(x) ? 'is-done' : x.s ? 'is-doing' : lateStep(x) ? 'is-late' : ''}">${cell(i, n, true)}<span class="grow"><span class="nm">${esc(x.t)}</span>${open(x) ? `<span class="tag wtag">お手伝い募集 ${(x.helpers || []).length}/${x.ask.n}人</span>` : ''}${(x.helpers || []).length && !opt.noWho ? `<span class="helpers">手伝う人：${x.helpers.map(h => esc(h.who) + (h.note ? `（${esc(h.note)}）` : '')).join('、')}</span>` : ''}${x.cnt ? ` <b class="cnt">${x.cnt}</b>` : ''}${opt.task ? `<br><button class="link sub" data-open="${i.id}">${esc(i.title)}</button>` : ''}</span><span class="sub when ${lateStep(x) ? 'late' : ''}">${opt.noWho ? '' : esc(whoText(x)) + '・'}${md(x.due)}</span>${opt.edit ? `<button class="btn sm edit" data-act="editstep" data-id="${i.id}" data-n="${n}" aria-label="${esc(x.t)}を編集">編集</button>` : ''}</div>`;
}
/* 手順を直す（名前・担当チーム・人・期限）・消す。消した手順は行を残して出さない（記録のため） */
const teamOpts = sel => DB.teams.map(tm => `<option value="${tm.id}" ${tm.id === sel ? 'selected' : ''}>${esc(tm.name)}</option>`).join('');
const whoOpts = sel => `<option value="">チームのだれか</option>` + DB.people.map(p => `<option ${p === sel ? 'selected' : ''}>${esc(p)}</option>`).join('');
function stepForm(i, n){
  const x = i.steps[n];
  return `<div class="card form stepform"><input type="text" id="e-title" value="${esc(x.t)}" aria-label="手順の名前">
    <div class="line3"><select id="e-team" aria-label="担当チーム">${teamOpts(x.team)}</select><select id="e-who" aria-label="担当の人">${whoOpts(x.who)}</select><input type="date" id="e-date" value="${esc(x.due)}" aria-label="期限"></div>
    <label class="sub"><input type="checkbox" id="e-ask" ${x.ask ? 'checked' : ''}> サポーターにもお手伝いを募集する</label>
    <div class="askform"><textarea id="e-what" placeholder="作業内容（例：会場の受付。来場者に声をかけ、人数を数える）">${esc(x.ask?.what || '')}</textarea>
    <div class="line3"><label class="sub">人数<input type="number" id="e-n" min="1" max="99" value="${x.ask?.n || 1}"></label><label class="sub">謝礼<select id="e-pay">${['なし', 'あり'].map(v => `<option ${x.ask?.pay === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label><label class="sub">交通費<select id="e-fare">${['なし', 'あり'].map(v => `<option ${x.ask?.fare === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div></div>
    <div class="row-between"><span><button class="btn main sm" data-act="savestep" data-id="${i.id}" data-n="${n}">保存</button> <button class="btn sm" data-act="editstep" data-id="">キャンセル</button></span><button class="btn sm danger" data-act="delstep" data-id="${i.id}" data-n="${n}">この手順を削除</button></div></div>`;
}
const FLAGS = [['保留中', 'yellow', '何を待っているか（例：〇〇さんの返事）'], ['相談したい', 'red', '何を相談したいか（例：枚数を決めたい）']];
function flagButtons(i){
  if (i.kind !== 'task') return '';
  if (!i.owner) return `<div class="states"><button class="btn main" data-act="take" data-id="${i.id}">担当する</button></div>`;
  const f = FLAGS.find(x => x[0] === U.flagFor?.[1]);
  return `<div class="states">${FLAGS.map(([v, c]) => `<button class="${c}" data-act="flag" data-id="${i.id}" data-v="${v}" aria-pressed="${i.flag === v}">${v}</button>`).join('')}</div>
  ${U.flagFor?.[0] === i.id ? `<div class="flagform"><input type="text" id="flagnote" placeholder="${f[2]}" value="${esc(i.flag === f[0] ? i.flagNote : '')}"><button class="btn main sm" data-act="flagsave" data-id="${i.id}" data-v="${f[0]}">知らせる</button><button class="btn sm" data-act="flagcancel">キャンセル</button></div>`
    : i.flag ? `<p class="flagnote ${i.flag === '相談したい' ? 'red' : 'yellow'}"><b>${esc(i.flag)}</b>${i.flagNote ? '：' + esc(i.flagNote) : ''}${i.flag === '相談したい' && isIinn(U.me) ? ` <button class="btn sm" data-act="cform" data-v="new" data-task="${i.id}">相談する</button>` : ''}</p>` : ''}`;
}
const stLabel = i => { const s = ST[status(i)]; return `<span class="st ${s[1]}">${s[0]}</span>`; };
const peopleOpts = sel => DB.people.map(p => `<option ${p === sel ? 'selected' : ''}>${esc(p)}</option>`).join('');

/* ---------- 進行表 ---------- */
const R = DB.range, SPAN = days(R[0], R[1]), pos = d => Math.max(0, Math.min(100, days(R[0], d) / SPAN * 100));
const MONTHS = []; for (let d = R[0]; d <= R[1]; d = fmt(new Date(toD(d).getFullYear(), toD(d).getMonth() + 1, 1))) MONTHS.push(d);
const WEEKS = []; for (let d = addDays(R[0], (8 - toD(R[0]).getDay()) % 7); d <= R[1]; d = addDays(d, 7)) WEEKS.push(d);
const [F0, F1] = DB.festival;
const grid = () => WEEKS.map(d => `<span class="wline" style="left:${pos(d)}%"></span>`).join('') + MONTHS.map(d => `<span class="mline" style="left:${pos(d)}%"></span>`).join('') + `<span class="kaiki" style="left:${pos(F0)}%;width:${pos(addDays(F1, 1)) - pos(F0)}%"></span><span class="today" style="left:${pos(TODAY)}%"></span>`;
function viewPlan(){
  const cnt = c => M.items.filter(i => ST[status(i)][1] === c).length;
  const head = `<div class="row hd"><div class="rname"></div><div class="track">${MONTHS.map(d => `<span class="mlabel" style="left:${pos(d)}%">${Number(d.slice(5, 7))}月</span>`).join('')}${WEEKS.map(d => `<span class="wlabel" style="left:${pos(d)}%">${Number(d.slice(8))}</span>`).join('')}<span class="tlabel" style="left:${pos(TODAY)}%">今日 ${md(TODAY)}</span><span class="klabel" style="left:${pos(F0)}%">会期</span></div></div>`;
  const evRow = `<div class="row evrow"><div class="rname"><span style="padding:6px 0 0 34px;font-weight:700">予定</span></div><div class="track">${grid()}${DB.events.map(e => `<button class="evdot" style="left:${pos(e.date)}%" data-open="ev:${e.id}" title="${esc(mdw(e.date) + ' ' + e.title)}" aria-label="${esc(mdw(e.date) + ' ' + e.title)}"></button>`).join('')}</div></div>`;
  /* ▸で開いたタスク（U.focus）の前後のタスクを目立たせる */
  const f = U.focus && byId(U.focus), rel = new Set(f ? [...befores(f), ...afters(f)].map(x => x.id) : []);
  const rowOf = (i, helping) => {
    const c = ST[status(i)][1], a = pos(addDays(i.steps[byDue(i)[0]].due, -7)), z = pos(due(i)), op = U.open[i.id];
    const cls = [helping ? 'helping' : '', i.id === U.focus ? 'focus' : '', rel.has(i.id) ? 'rel' : ''].join(' ');
    return `<div class="row ${cls}"><div class="rname"><button class="arw" data-act="toggle" data-id="${i.id}" aria-expanded="${!!op}" aria-label="手順を${op ? '閉じる' : '開く'}">${op ? '▾' : '▸'}</button><button class="mname ${c}" data-open="${i.id}"><span class="dot"></span><b>${esc(i.title)}</b>${rel.has(i.id) ? `<span class="tag reltag">${befores(f).includes(i) ? '前のタスク' : '後のタスク'}</span>` : ''}${waitTag(i)}${teamChips(i)}<small>${esc(i.owner || '担当なし')}・${md(due(i))}${i.flag ? `・<span class="st ${c}">${esc(i.flag)}</span>` : ''}</small></button></div>
      <div class="track ${c}">${grid()}<span class="bar" style="left:${a}%;width:${Math.max(1.5, z - a)}%"></span>${i.steps.map(x => `<span class="tick ${isDone(x) ? 'on' : x.s ? 'doing' : ''}" style="left:${pos(x.due)}%" title="${esc(x.t)} ${md(x.due)}"></span>`).join('')}<span class="due" style="left:${z}%" title="${esc(i.title)} ${md(due(i))}"></span></div></div>`
      + (op ? i.steps.map((x, n) => { const k = cellMark(x)[1]; return `<div class="row sub"><div class="rname">${cell(i, n)}<span class="grow">${esc(x.t)}${x.cnt ? ` <b class="cnt">${x.cnt}</b>` : ''}<small>${esc(whoText(x))}・${md(x.due)}</small></span></div><div class="track">${grid()}<span class="pt ${k}" style="left:${pos(x.due)}%"></span></div></div>`; }).join('') : '');
  };
  const sorted = list => list.sort((a, b) => due(a).localeCompare(due(b)));
  const body = (U.team ? DB.teams.filter(tm => tm.id === U.team) : DB.teams).map(tm => `<div class="grp">${esc(tm.name)}${tm.kind === 'プロジェクト' ? '<small>プロジェクト</small>' : ''}</div>` + sorted(M.items.filter(i => i.team === tm.id)).map(i => rowOf(i)).join('')).join('')
    + (U.team ? (h => h.length ? `<div class="grp">ほかのチームのタスク<small>${esc(teamName(U.team))}が手順で関わる</small></div>` + h.map(i => rowOf(i, true)).join('') : '')(sorted(M.items.filter(i => i.team !== U.team && i.steps.some(x => x.team === U.team)))) : '');
  const filter = `<div class="tfilter" role="group" aria-label="チームで絞る">${[['', 'すべて'], ...DB.teams.map(tm => [tm.id, tm.name])].map(([v, l]) => `<button class="btn sm seg" data-act="team" data-v="${v}" aria-pressed="${(U.team || '') === v}">${esc(l)}</button>`).join('')}${isIinn(U.me) ? '<button class="link sub" data-open="set:teams">チーム・プロジェクトの設定</button>' : ''}</div>`;
  const formTask = `<div class="card form"><b>タスクを追加</b><input type="text" id="t-title" placeholder="タスク名（例：会場の下見ツアー）">
    <div class="line2"><select id="t-team">${DB.teams.map(tm => `<option value="${tm.id}">${esc(tm.name)}</option>`).join('')}</select><select id="t-owner"><option value="">担当はまだ決めない</option><option value="${esc(U.me)}">自分が担当する</option></select></div>
    <div class="line2"><input type="text" id="t-step" placeholder="最初の手順（例：日程を決める）"><input type="date" id="t-date" value="${TODAY}"></div>
    <textarea id="t-about" placeholder="なにをするか（なくてもよい）"></textarea>
    <div><button class="btn main" data-act="addtask">追加</button> <button class="btn" data-act="form" data-v="">キャンセル</button></div></div>`;
  return `${isIinn(U.me) ? (U.form === 'task' ? formTask : `<div class="row-between" style="margin-bottom:10px"><span></span><button class="btn" data-act="form" data-v="task">＋ タスクを追加</button></div>`) : ''}
  <p class="legend"><span class="red"><span class="dot"></span>相談・期限すぎ・担当なし ${cnt('red')}</span><span class="yellow"><span class="dot"></span>保留中・期限が近い ${cnt('yellow')}</span><span class="green"><span class="dot"></span>進めている ${cnt('green')}</span><span class="pale"><span class="dot"></span>まだ・担当なし ${cnt('pale')}</span><span class="gray"><span class="dot"></span>終わった ${cnt('gray')}</span><span>◆ 期限</span></p>
  ${filter}${f ? `<p class="sub relnote">「${esc(f.title)}」の前後のタスクに印を付けています（前のタスク／後のタスク）</p>` : ''}
  <div class="tl"><div class="tl-inner">${head}${evRow}${body}</div></div>`;
}

/* ---------- 自分のタスク ---------- */
const PRI = {help:0, over:1, soon:2, wait:3, doing:4, todo:5, none:6, free:6, done:7};
const LATER = 30; // これより先の手順は「もっと先」にたたむ
function mineData(){
  const mine = M.items.filter(i => i.owner === U.me && status(i) !== 'done').sort((a, b) => PRI[status(a)] - PRI[status(b)] || due(a).localeCompare(due(b)));
  const mt = myTeams(), mineStep = (i, x) => x.who === U.me || (x.helpers || []).some(h => h.who === U.me) || (!x.who && x.team !== i.team && mt.includes(x.team)); // 自分あて、またはほかのチームのタスクで自分のチームが担当する手順
  const helps = M.items.filter(i => i.owner !== U.me).map(i => ({i, ns:i.steps.map((x, n) => n).filter(n => mineStep(i, i.steps[n]) && !isDone(i.steps[n]))})).filter(g => g.ns.length)
    .map(g => ({...g, first:g.i.steps[g.ns[0]].due})).sort((a, b) => a.first.localeCompare(b.first));
  const free = M.items.filter(i => !i.owner && status(i) !== 'done').sort((a, b) => due(a).localeCompare(due(b)));
  return {mine, helps, free, polls:DB.polls.filter(waiting)};
}
const nextEv = i => DB.events.filter(e => e.task === i.id && e.date >= TODAY).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
function viewMine(){
  const {mine, helps, free, polls} = mineData();
  const ownCard = i => { const n = next(i);
    return `<div class="card task-card"><div class="row-between"><button class="t" data-open="${i.id}"><span class="dot ${ST[status(i)][1]}"></span>${esc(i.title)}</button>${stLabel(i)}</div>
    ${n ? `<div class="nextlabel">次の手順</div>${stepRow(i, i.steps.indexOf(n))}` : ''}${(e => e ? `<div class="nextev"><span class="sub">次の予定</span><button class="link" data-open="ev:${e.id}">${mdw(e.date)}${e.time ? ' ' + esc(e.time) : ''} ${esc(e.title)}</button></div>` : '')(nextEv(i))}${flagButtons(i)}</div>`; };
  const wanted = M.items.filter(i => i.kind === 'task').flatMap(i => i.steps.map((x, n) => ({i, x, n})).filter(o => open(o.x) && !o.x.helpers.some(h => h.who === U.me))).sort((a, b) => a.x.due.localeCompare(b.x.due));
  const helpCard = g => `<div class="card task-card"><div class="row-between"><button class="t" data-open="${g.i.id}">${esc(g.i.title)}</button><span class="sub">担当：${esc(g.i.owner || 'なし')}</span></div>${g.ns.map(n => stepRow(g.i, n, {noWho:true})).join('')}</div>`;
  const cut = Math.max(2, helps.filter(g => days(TODAY, g.first) <= LATER).length), soon = helps.slice(0, cut), later = helps.slice(cut); // 近いものだけ出し、先のものはたたむ（最低2件は出す）
  const myC = DB.consults.filter(c => !c.closed && c.by === U.me), used = DB.consults.filter(c => c.closed && c.closed.credits.includes(U.me));
  return `${polls.length ? `<div class="card ask">${polls.map(p => `<div class="row-between"><span><b>日程調整</b>　${esc(p.title)}</span><button class="btn main sm" data-tab="sched">返事をする</button></div>`).join('')}</div>` : ''}
  <h2>担当しているタスク（${mine.length}）</h2>${mine.length ? `<div class="cards two">${mine.map(ownCard).join('')}</div>` : '<p class="empty">いまはありません</p>'}
  ${myC.length ? `<h2>自分の相談（${myC.length}）</h2>${ccards(myC)}` : ''}
  ${helps.length ? `<h2>手伝う手順（${helps.reduce((s, g) => s + g.ns.length, 0)}）</h2><div class="cards two">${soon.map(helpCard).join('')}</div>
    ${later.length ? `<details class="more"><summary>もっと先の手順（${later.reduce((s, g) => s + g.ns.length, 0)}）</summary><div class="cards two">${later.map(helpCard).join('')}</div></details>` : ''}` : ''}
  ${free.length && isIinn(U.me) ? `<details class="more"${mine.length ? '' : ' open'}><summary>担当を募集中のタスク（${free.length}）</summary><div class="box">${free.map(i => `<div class="free"><span class="grow"><button class="link" data-open="${i.id}"><b>${esc(i.title)}</b></button><span class="about">${esc(i.about || '')}</span><span class="sub">${esc(teamName(i.team))}・${md(due(i))}まで</span></span>${i.kind === 'task' ? `<button class="btn sm" data-act="take" data-id="${i.id}">担当する</button>` : ''}</div>`).join('')}</div></details>` : ''}
  ${wanted.length ? `<h2>お手伝い募集（${wanted.length}）</h2><div class="box">${wanted.map(o => `<div class="free wanted"><span class="grow"><b>${esc(o.x.t)}</b>${o.x.ask.what ? `<span class="about">${esc(o.x.ask.what)}</span>` : ''}<span class="sub">${md(o.x.due)}まで・${esc(teamName(o.x.team))}・${esc(o.i.title)}</span><span class="cond">${helpText(o.x.ask)}（あと${o.x.ask.n - o.x.helpers.length}人）</span>
    ${U.helpFor && U.helpFor[0] === o.i.id && U.helpFor[1] === o.n ? `<span class="helpform"><textarea id="help-note" placeholder="伝えたいこと（例：土日の午後なら来られます／車を出せます）"></textarea><span><button class="btn main sm" data-act="helpsend" data-id="${o.i.id}" data-n="${o.n}">申し込む</button> <button class="btn sm" data-act="helpstep" data-id="">キャンセル</button></span></span>` : ''}</span>${U.helpFor && U.helpFor[0] === o.i.id && U.helpFor[1] === o.n ? '' : `<button class="btn sm" data-act="helpstep" data-id="${o.i.id}" data-n="${o.n}">手伝う</button>`}</div>`).join('')}</div>` : ''}
  ${used.length ? `<details class="more"><summary>自分の意見が参考にされた相談（${used.length}）</summary>${ccards(used)}</details>` : ''}`;
}

/* ---------- 予定（カレンダー・一覧・日程調整） ---------- */
const waiting = p => p.decided == null && (p.to || DB.people).includes(U.me) && !p.answers[U.me];
const notYet = p => (p.to || []).filter(n => !p.answers[n]);
const best = p => { const sc = p.cands.map((c, k) => { const v = Object.values(p.answers).map(a => a[k]); return [v.filter(x => x === '○').length, -v.filter(x => x === '×').length]; });
  let b = 0; sc.forEach((s, k) => { if (s[0] > sc[b][0] || (s[0] === sc[b][0] && s[1] > sc[b][1])) b = k; }); return Object.keys(p.answers).length ? b : -1; };
const candText = c => `${mdw(c[0])} ${c[1]}`;
function pollCard(p){
  const b = best(p), names = Object.keys(p.answers), mine = p.answers[U.me] || [];
  return `<div class="card poll"><div class="row-between"><b>${esc(p.title)}</b><span class="sub">${esc(p.place || '')}・呼びかけ：${esc(p.by)}</span></div>${taskLink(p.task)}
  <table><thead><tr><th style="text-align:left">候補</th><th>あなた（${esc(U.me)}）</th></tr></thead><tbody>
  ${p.cands.map((c, k) => { const v = names.map(n => p.answers[n][k]); const cn = s => v.filter(x => x === s).length;
    return `<tr class="${k === b ? 'best' : ''}"><td class="c"><b>${esc(candText(c))}</b><div class="names"><b class="cnts">○${cn('○')} △${cn('△')} ×${cn('×')}</b>　${names.map(n => `${esc(n)}${p.answers[n][k] || '－'}`).join('　')}</div></td>
    <td><span class="ans">${['○','△','×'].map(s => `<button data-act="ans" data-id="${p.id}" data-k="${k}" data-v="${s}" aria-pressed="${mine[k] === s}" aria-label="${esc(candText(c))} ${s}">${s}</button>`).join('')}</span></td></tr>`; }).join('')}
  </tbody></table>
  <div class="row-between" style="margin-top:8px"><span class="sub">返事 ${names.length}人${notYet(p).length ? `・まだ：${notYet(p).map(esc).join('、')}` : ''}</span>${b >= 0 ? `<button class="btn main sm" data-act="decide" data-id="${p.id}" data-k="${b}">${esc(candText(p.cands[b]))} に決める</button>` : ''}</div></div>`;
}
function calendar(){
  const [y, m] = U.calMonth.split('-').map(Number), first = new Date(y, m - 1, 1), start = addDays(fmt(first), -first.getDay());
  const ms = M.items.map(i => ({date:due(i), title:'◆' + i.title, id:i.id}));
  const cells = []; for (let k = 0; k < 42; k++) { const d = addDays(start, k); if (k >= 35 && d.slice(0, 7) !== U.calMonth) break;
    const evs = DB.events.filter(e => e.date === d), mss = ms.filter(e => e.date === d);
    cells.push(`<div class="day ${d.slice(0, 7) !== U.calMonth ? 'out' : ''} ${d === TODAY ? 'is-today' : ''} ${d >= F0 && d <= F1 ? 'is-kaiki' : ''}"><span class="n">${Number(d.slice(8))}</span>${evs.map(e => `<button class="ev" data-open="ev:${e.id}" title="${esc(e.title)}">${esc((e.time ? e.time + ' ' : '') + e.title)}</button>`).join('')}${mss.map(e => `<button class="ev ms" data-open="${e.id}" title="${esc(e.title)}">${esc(e.title)}</button>`).join('')}</div>`); }
  return `<div class="cal"><div class="cal-head"><button class="btn sm" data-act="cal" data-v="-1" aria-label="前の月">‹</button><b>${y}年${m}月</b><button class="btn sm" data-act="cal" data-v="1" aria-label="次の月">›</button></div>
  <div class="cal-grid">${[...DOW].map(w => `<div class="dow">${w}</div>`).join('')}${cells.join('')}</div></div>`;
}
const taskSel = (id, sel) => `<select id="${id}" aria-label="関係するタスク"><option value="">関係するタスク（なくてもよい）</option>${DB.tasks.map(t => `<option value="${t.id}" ${sel === t.id ? 'selected' : ''}>${esc(t.title)}</option>`).join('')}</select>`;
const taskLink = id => (t => t ? `<button class="link sub" data-open="${t.id}">タスク：${esc(t.title)}</button>` : '')(id && task(id));
const evItem = e => `<button class="item" data-open="ev:${e.id}"><span class="d">${md(e.date)}<small>（${DOW[toD(e.date).getDay()]}）${esc(e.time)}</small></span><span><b>${esc(e.title)}</b>${e.place ? `<br><span class="sub">${esc(e.place)}</span>` : ''}${e.files.length ? `<br><span class="sub">資料 ${e.files.length}</span>` : ''}</span></button>`;
function viewSched(){
  const open = DB.polls.filter(p => p.decided == null), sorted = [...DB.events].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const up = sorted.filter(e => e.date >= TODAY), past = sorted.filter(e => e.date < TODAY).reverse();
  const formEvent = `<div class="card form"><b>予定を登録</b><input type="text" id="f-title" placeholder="何の予定か（例：全体ミーティング #03）"><div class="line" style="grid-template-columns:150px 1fr"><input type="date" id="f-date" value="${TODAY}"><input type="text" id="f-time" placeholder="時間（例：19:00〜）"></div><input type="text" id="f-place" placeholder="場所（例：事務所・オンライン）">${taskSel('f-task', U.ftask)}<div><button class="btn main" data-act="addevent">登録</button> <button class="btn" data-act="form" data-v="">キャンセル</button></div></div>`;
  const formPoll = `<div class="card form"><b>日程調整を開始</b><input type="text" id="p-title" placeholder="何の集まりか（例：サインの打合せ）"><input type="text" id="p-place" placeholder="場所（例：オンライン）">${taskSel('p-task', U.ftask)}<span class="sub">来てほしい人</span><div class="pick">${DB.people.map(n => `<label><input type="checkbox" class="p-to" value="${esc(n)}" ${n === U.me ? 'checked' : ''}>${esc(n)}</label>`).join('')}</div>
    <span class="sub">候補の日と時間（時間は「夜」「午後」などでもよい）</span><div id="cands">${[0, 1, 2].map(() => `<div class="line" style="margin-bottom:6px"><input type="date" class="c-date"><input type="text" class="c-time" placeholder="例：19:00〜／夜"></div>`).join('')}</div>
    <div><button class="btn sm" data-act="morecand">＋候補を追加</button></div><div><button class="btn main" data-act="addpoll">開始</button> <button class="btn" data-act="form" data-v="">キャンセル</button></div></div>`;
  return `<div class="row-between"><span></span><span><button class="btn" data-act="form" data-v="event">＋予定を登録</button> <button class="btn" data-act="form" data-v="poll">＋日程調整を開始</button></span></div>
  ${U.form === 'event' ? formEvent : U.form === 'poll' ? formPoll : ''}
  ${open.length ? `<h2>日程調整中（${open.length}）</h2><div class="cards">${open.map(pollCard).join('')}</div>` : ''}
  <div class="dgrid" style="margin-top:8px"><div><h2>カレンダー</h2>${calendar()}</div>
  <div><h2>これからの予定</h2>${up.length ? `<div class="evlist">${up.map(evItem).join('')}</div>` : '<p class="empty">ありません</p>'}
  ${past.length ? `<details class="more"><summary>これまでの予定（${past.length}）</summary><div class="evlist">${past.map(evItem).join('')}</div></details>` : ''}</div></div>`;
}

/* ---------- アーティスト・会場 ---------- */
function matrix(list, cols){
  return `<div class="grid"><table class="mx"><thead><tr><th class="who"></th>${cols.map(c => `<th>${esc(c[0])}</th>`).join('')}</tr></thead><tbody>${list.map(i => `<tr><td class="who"><button data-open="${i.id}">${esc(i.title.replace('アーティスト ', ''))}<small>${esc(i.kind === 'artist' ? i.sub : i.ref.artists)}</small></button></td>${cols.map((c, n) => `<td>${cell(i, n)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <p class="sub" style="margin:6px 0 0">✓済　▶やっている　！期限すぎ　・まだ</p>`;
}
function pcards(list){
  return `<div class="cards three">${list.map(i => { const d = i.steps.filter(isDone).length, all = i.steps.length, iss = (i.ref.issues || []).filter(x => x[1] !== '解決').length;
    return `<button class="pcard" data-open="${i.id}"><div class="row-between"><span class="nm">${esc(i.kind === 'artist' ? i.ref.id : i.title)}</span><span class="sub">準備 ${d}/${all}</span></div>
    <div class="sub">${esc(i.kind === 'artist' ? i.sub : i.ref.artists)}</div>${i.ref.hope ? `<div class="sub">会場の希望：${esc(i.ref.hope)}</div>` : ''}
    ${next(i) ? `<div class="sub">次：${esc(next(i).t)}（${md(next(i).due)}）</div>` : ''}${iss ? `<div class="sub" style="color:var(--clay)">課題 ${iss}</div>` : ''}<div class="pbar"><i style="width:${d / all * 100}%"></i></div></button>`; }).join('')}</div>`;
}
const viewToggle = k => `<span>${[['card','カード'], ['table','準備の表']].map(([v, l]) => `<button class="btn sm seg" data-act="view" data-k="${k}" data-v="${v}" aria-pressed="${U.view[k] === v}">${l}</button>`).join(' ')}</span>`;
function viewPeople(){
  return `<div class="row-between"><h2 style="margin:0">アーティスト（${M.art.length}組）</h2>${viewToggle('art')}</div><div style="margin-top:10px">${U.view.art === 'card' ? pcards(M.art) : matrix(M.art, DB.artistSteps)}</div>
  <div class="row-between" style="margin-top:28px"><h2 style="margin:0">会場（${M.ven.length}か所）</h2>${viewToggle('ven')}</div><div style="margin-top:10px">${U.view.ven === 'card' ? pcards(M.ven) : matrix(M.ven, DB.venueSteps)}</div>`;
}

/* ---------- 詳細ページ ---------- */
function related(i){
  if (i.kind === 'artist' || i.kind === 'venue') return [[byId(i.kind === 'artist' ? 'all-art' : 'all-ven'), '一覧']];
  const before = (i.wait || []).map(byId).filter(Boolean).map(x => [x, '先に必要']);
  const after = M.items.filter(x => (x.wait || []).includes(i.id)).map(x => [x, 'これを使う']);
  return [...new Map([...before, ...after].map(r => [r[0].id, r])).values()];
}
const empty = '<p class="empty">まだありません</p>';
/* 資料・ファイルとメモは、タスク・アーティスト・会場・予定で同じ形 */
const filesBox = (id, files) => `${files.length ? files.map(([n, k, u]) => `<div class="file">${u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(n)}</a>` : esc(n)}<small>${esc(k)}${u ? '' : '・リンク未設定'}</small></div>`).join('') : empty}
  <div class="addrow"><input type="text" id="file-name" placeholder="名前（例：議事録）"><input type="text" id="file-url" placeholder="リンク（https://…）"><button class="btn" data-act="addfile" data-id="${id}">追加</button></div>`;
const memoBox = (id, log) => `${log.length ? `<div class="box">${[...log].reverse().map(([d, who, t]) => `<div class="c"><span>${md(d)}・${esc(who)}</span>${esc(t)}</div>`).join('')}</div>` : ''}
  <div class="addrow two"><input type="text" id="memo" placeholder="決まったこと・あとで役立つことを1行で"><button class="btn" data-act="memo" data-id="${id}">記録</button></div>`;
/* タスクの前後。実行委員は、前のタスクを追加・外すができる */
const depRow = (x, del) => `<div class="file dep"><span class="dot ${ST[status(x)][1]}"></span><span class="grow"><button class="link" data-open="${x.id}">${esc(x.title)}</button><small>${esc(teamName(x.team))}・${md(due(x))}まで・<span class="st ${ST[status(x)][1]}">${ST[status(x)][0]}</span></small></span>${del ? `<button class="btn sm" data-act="deldep" data-id="${del}" data-v="${x.id}" aria-label="${esc(x.title)}を解除">解除</button>` : ''}</div>`;
function depBox(i){
  const b = befores(i), a = afters(i), can = isIinn(U.me), cands = M.items.filter(x => x.id !== i.id && !b.includes(x)).sort((p, q) => due(p).localeCompare(due(q)));
  return `<h2>前のタスク</h2>${b.length ? b.map(x => depRow(x, can && i.id)).join('') : empty}
  ${can ? `<div class="addrow two"><select id="dep-add" aria-label="前のタスクを追加"><option value="">前のタスクを追加</option>${cands.map(x => `<option value="${x.id}">${esc(teamName(x.team))}：${esc(x.title)}</option>`).join('')}</select><button class="btn" data-act="adddep" data-id="${i.id}">追加</button></div>` : ''}
  <h2>後のタスク</h2>${a.length ? a.map(x => depRow(x)).join('') : empty}`;
}
/* タスクの予定：このタスクに付いた予定と日程調整。足すと予定ページにも出る */
function taskSched(i){
  const evs = DB.events.filter(e => e.task === i.id).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)), ps = DB.polls.filter(p => p.task === i.id && p.decided == null);
  return `<h2>予定</h2>${ps.map(p => `<div class="file"><span class="tag wtag">日程調整中</span><button class="link" data-tab="sched">${esc(p.title)}</button></div>`).join('')}${evs.length ? `<div class="evlist">${evs.map(evItem).join('')}</div>` : ps.length ? '' : empty}
  ${isIinn(U.me) ? `<div style="margin-top:8px"><button class="btn" data-act="form" data-v="event" data-task="${i.id}">＋ 予定を登録</button> <button class="btn" data-act="form" data-v="poll" data-task="${i.id}">＋ 日程調整を開始</button></div>` : ''}`;
}
function viewDetail(i){
  const r = i.ref || {}, rel = related(i), canAdd = i.kind !== 'agg';
  return `<button class="btn" data-act="back">← 戻る</button>
  <section class="dhead ${ST[status(i)][1]}"><div class="dtop"><span class="teamchip">${esc(teamName(i.team))}</span>${i.kind === 'artist' || i.kind === 'venue' ? '' : `<span class="stpill">${ST[status(i)][0]}</span>`}</div><h3>${esc(i.title)}</h3>
  <p class="sub" style="margin:0">${i.sub ? esc(i.sub) + '・' : ''}担当：${esc(i.owner || 'なし')}・${mdw(due(i))}まで${i.kind === 'artist' || i.kind === 'venue' ? `・準備 ${i.steps.filter(isDone).length}/${i.steps.length}` : ''}</p>
  ${blocked(i) ? `<p class="flagnote yellow"><b>前のタスク未完了</b>：${waitingOn(i).map(x => esc(x.title)).join('、')} がまだ終わっていません</p>` : ''}
  ${flagButtons(i)}</section>
  ${chatBtn(i.kind, i)}
  <div class="dgrid"><div>
    <h2>概要</h2>${i.about || r.hope ? `<p style="margin:0">${esc(i.about || '')}</p>${r.hope ? `<p class="sub" style="margin:4px 0 0">会場の希望：${esc(r.hope)}</p>` : ''}` : empty}
    <h2>手順</h2><div class="box">${byDue(i).map(n => stepRow(i, n, {edit:i.kind === 'task' && isIinn(U.me)})).join('')}</div>
    ${canAdd ? `<div class="addstep"><input type="text" id="s-title" placeholder="手順を追加（例：見積もりをとる）"><select id="s-team" aria-label="担当チーム">${teamOpts(i.team)}</select><select id="s-who" aria-label="担当の人">${whoOpts('')}</select><input type="date" id="s-date" value="${TODAY}"><button class="btn" data-act="addstep" data-id="${i.id}">追加</button></div>` : ''}
    ${i.kind === 'agg' ? `<h2>${i.id === 'all-art' ? 'アーティストごと' : '会場ごと'}</h2>${matrix(i.of, i.id === 'all-art' ? DB.artistSteps : DB.venueSteps)}` : ''}
    ${r.issues ? `<h2>課題</h2><div class="box">${r.issues.map(([t, s]) => `<div class="c"><span>${esc(s)}</span>${esc(t)}</div>`).join('')}</div>` : ''}
    ${i.kind === 'task' ? (cs => `<h2>相談</h2>${cs.length ? ccards(cs) : ''}${isIinn(U.me) ? `<div style="margin-top:8px"><button class="btn" data-act="cform" data-v="new" data-task="${i.id}">＋ このタスクについて相談する</button></div>` : cs.length ? '' : empty}`)(DB.consults.filter(c => c.task === i.id)) : ''}
    ${i.kind === 'task' ? taskSched(i) : ''}
    ${canAdd ? `<h2>メモ・経緯</h2>${memoBox(i.id, r.log)}` : ''}
  </div><aside>
    ${i.kind === 'artist' ? `<h2>公開する情報</h2><div class="box"><div class="c"><span>呼び名</span>${esc(r.id)}</div><div class="c"><span>参加のかたち・ジャンル</span>${esc(i.sub || '未定')}</div><div class="c"><span>会場</span>${esc(r.venue || '未定')}</div></div>` : ''}
    ${canAdd ? `<h2>資料・ファイル</h2>${filesBox(i.id, r.files)}` : ''}
    ${i.kind === 'task' ? depBox(i) : `<h2>関連するタスク</h2>${rel.length ? rel.map(([x, how]) => `<div class="file"><button class="link" data-open="${x.id}">${esc(x.title)}</button><small>${how}・${esc(teamName(x.team))}・${md(due(x))}・${ST[status(x)][0]}</small></div>`).join('') : empty}`}
    ${i.kind === 'task' || i.kind === 'agg' ? `<h2>前回の実績</h2>${r.last ? `<div class="box">${esc(r.last)}</div>` : empty}` : ''}
    ${i.kind === 'task' ? `<h2>連絡先など</h2>${(r.contacts || []).length ? r.contacts.map(c => `<div class="file">${esc(c)}</div>`).join('') : empty}` : ''}
  </aside></div>`;
}
function viewEvent(e){
  return `<button class="btn" data-act="back">← 戻る</button>
  <p class="sub" style="margin:14px 0 0">予定</p><h3>${esc(e.title)}</h3>
  <p class="sub" style="margin:0">${mdw(e.date)}${e.time ? ' ' + esc(e.time) : ''}${e.place ? '・' + esc(e.place) : ''}</p>
  ${taskLink(e.task)}
  ${chatBtn('event', e)}
  ${(cs => cs.length ? `<h2>この会議で決めること</h2>${ccards(cs)}` : '')(DB.consults.filter(c => c.ev === e.id))}
  <div class="dgrid"><div><h2>メモ・決まったこと</h2>${memoBox('ev:' + e.id, e.log)}</div>
  <aside><h2>議事録・資料</h2>${filesBox('ev:' + e.id, e.files)}</aside></div>`;
}

/* ---------- チャット（Gチャット）とのつなぎ。話すのはGチャットのスレッド、目次と記録はポータル ---------- */
const teamSpace = id => id === 'jim' ? 'iin' : 't-' + id;
const spaceName = id => (DB.spaces.find(x => x.id === id) || {name:id}).name;
function chatOf(kind, x){
  if (kind === 'artist') return ['a-' + x.ref.id, ''];
  if (kind === 'venue') return ['iin', '【会場】' + x.title];
  if (kind === 'consult') return ['all', '【相談】' + x.title];
  if (kind === 'event') return ['all', `【予定】${md(x.date)} ${x.title}`];
  return [teamSpace(x.team), '【タスク】' + x.title];
}
function chatBtn(kind, x){ const [sp, th] = chatOf(kind, x);
  return `<div class="chatlink"><button class="btn chatbtn" data-act="chat" data-sp="${sp}" data-th="${esc(th)}">💬 チャットで話す</button><span class="sub">${esc(spaceName(sp))}${th ? '　›　' + esc(th) : ''}</span><button class="link sub" data-open="help:chat">使い方</button></div>`; }
const gmsg = (title, lines) => `<div class="gmsg"><span class="gapp">大野芸術祭ポータル（自動）</span><b>${esc(title)}</b>${lines.filter(Boolean).map(l => `<span>${esc(l)}</span>`).join('')}<span class="glink">ポータルで開く ›</span></div>`;
/* チーム・プロジェクトの設定。実行委員ならだれでも。タスクや手順で使っているものは消せない（先にタスクを移す） */
const teamUsed = id => DB.tasks.filter(t => t.team === id || t.steps.some(x => x.team === id)).length;
function viewTeams(){
  const kinds = k => ['チーム', 'プロジェクト'].map(v => `<option ${v === k ? 'selected' : ''}>${v}</option>`).join('');
  return `<button class="btn" data-act="back">← 戻る</button><h3 style="margin-top:14px">チーム・プロジェクトの設定</h3>
  <div class="box">${DB.teams.map((tm, n) => { const c = teamUsed(tm.id); return `<div class="trow">
    <input type="text" id="tn-${tm.id}" value="${esc(tm.name)}" aria-label="名前"><select id="tk-${tm.id}" aria-label="種類">${kinds(tm.kind)}</select>
    <small>タスク${c}件</small>
    <button class="btn sm" data-act="tmove" data-id="${tm.id}" data-v="-1" ${n ? '' : 'disabled'} aria-label="${esc(tm.name)}を上へ">↑</button><button class="btn sm" data-act="tmove" data-id="${tm.id}" data-v="1" ${n < DB.teams.length - 1 ? '' : 'disabled'} aria-label="${esc(tm.name)}を下へ">↓</button>
    <button class="btn sm danger" data-act="tdel" data-id="${tm.id}" ${c || tm.id === 'jim' ? 'disabled title="タスクがあるので削除できません"' : ''}>削除</button></div>`; }).join('')}</div>
  <div><button class="btn main" data-act="tsave">保存</button></div>
  <h2>追加</h2><div class="trow"><input type="text" id="tn-new" placeholder="名前（例：音楽イベント）"><select id="tk-new" aria-label="種類">${kinds('プロジェクト')}</select><button class="btn" data-act="tadd">追加</button></div>`;
}
function viewHelp(){
  const sp = DB.spaces.filter(x => !x.id.startsWith('a-'));
  return `<button class="btn" data-act="back">← 戻る</button><h3 style="margin-top:14px">チャットの使い方</h3>
  <p>話し合いは Googleチャット、決まったことと予定はこのポータル。チャットの中で場所を探さなくても、ポータルの「💬 チャットで話す」から、その話題が開きます。</p>
  <h2>覚えることは3つ</h2><div class="cards three help3">
    <div class="card"><b class="num">1</b><b>知らせのリンクを押す</b>${gmsg('【相談】チラシの表面', ['デザイナーさんが相談しています'])}</div>
    <div class="card"><b class="num">2</b><b>スレッドに返信する</b><div class="gmsg"><b>【タスク】保険</b><span>事務局：イベント保険、去年と同じでいい？</span><span class="greply">↩ 返信</span></div></div>
    <div class="card"><b class="num">3</b><b>👍で反応する</b><div class="gmsg"><span>まち：駐車場は3か所使えそうです</span><span class="greact">👍 3　😊 1</span></div></div></div>
  <h2>スペース（話す場所）</h2><div class="grid"><table class="mx sp"><thead><tr><th class="who">スペース</th><th>入る人</th><th>話すこと</th></tr></thead><tbody>
  ${sp.map(x => `<tr><td class="who"><b>${esc(x.name)}</b></td><td>${esc(x.who)}</td><td>${esc(x.use)}</td></tr>`).join('')}
  <tr><td class="who"><b>アーティスト A〜H</b></td><td>そのアーティスト・コーディネーター・会場の担当（1組に1つ）</td><td>制作・展示・搬入の打合せ</td></tr></tbody></table></div>
  <h2>はじめに（1回だけ）</h2><ol class="steps"><li>スマホに「Google Chat」アプリを入れる</li><li>事務局から届く招待で「参加」を押す</li><li>通知は「自分あて」と「フォローしているスレッド」だけにする</li></ol>
  <h2>新しい話を始めるとき</h2><p style="margin:0">ポータルの相談やタスクの「💬 チャットで話す」から。話題ごとのスレッドができます。</p>`;
}

/* ---------- 相談（みんなの意見をもとに決める。返事は強いない・締め切りなし・決定は相談した人） ---------- */
const KINDS = {easy:['意見募集', 'コメントで意見を集める'], pick:['投票', '案を並べて、いいねで選ぶ'], meet:['会議で決定', 'コメントを集めて、会議で決める']};
const roleOf = n => DB.roles[n] || 'サポーター';
const isIinn = n => roleOf(n) === '実行委員';
const cById = id => DB.consults.find(c => 'c:' + c.id === id);
const isImg = u => /\.(png|jpe?g|gif|svg|webp)$/i.test(u || '');
const optName = o => o.t.split('：')[0];
const pickCount = c => c.opts.map((o, k) => Object.values(c.picks).filter(p => p.includes(k)).length);
const pickText = c => { const n = pickCount(c); return c.opts.map((o, k) => `${optName(o)} ${n[k]}`).join('・'); };
function ccard(c){
  const t = c.task && byId(c.task);
  return `<button class="crow" data-open="c:${c.id}"><span class="grow"><span class="ttl"><span class="ktag k-${c.kind}">${KINDS[c.kind][0]}</span> <b>${esc(c.title)}</b></span>
    <span class="sub">${t ? esc(t.title) + '・' : ''}${esc(c.by)}${c.kind === 'pick' ? '・' + esc(pickText(c)) : ''}</span>
    ${c.closed ? `<span class="last">決定：${esc(c.closed.text)}</span>` : ''}</span>
    <span class="side">${c.closed ? `<span class="st green">${md(c.closed.date)} 決定</span>` : c.aim ? `<span class="sub">${md(c.aim)}まで</span>` : ''}</span></button>`;
}
const ccards = list => `<div class="clist">${list.map(ccard).join('')}</div>`;
function consultForm(){
  const f = U.cform, ups = DB.events.filter(e => e.date >= TODAY).sort((a, b) => a.date.localeCompare(b.date));
  return `<div class="card form"><b>新しい相談</b>
  <input type="text" id="c-title" placeholder="件名（例：チラシの表面はどちらの案にするか）" value="${esc(f.title || '')}">
  <div class="kinds">${Object.entries(KINDS).map(([k, [l, s]]) => `<button class="kbtn" data-act="ckind" data-v="${k}" aria-pressed="${f.kind === k}"><b>${l}</b><small>${s}</small></button>`).join('')}</div>
  <textarea id="c-body" placeholder="内容（なくてもよい）">${esc(f.body || '')}</textarea>
  ${f.kind === 'pick' ? `<div id="c-opts">${[0, 1, 2].map(k => `<input type="text" class="c-opt" placeholder="案${'ABC'[k]}（例：文字を大きく）${k > 1 ? '　なくてもよい' : ''}" style="margin-bottom:6px">`).join('')}</div>` : ''}
  ${f.kind === 'meet' ? `<select id="c-ev"><option value="">決める会議</option>${ups.map(e => `<option value="${e.id}">${mdw(e.date)} ${esc(e.title)}</option>`).join('')}</select>` : ''}
  <input type="text" id="c-link" placeholder="画像・資料のリンク（https://…　なくてもよい）" value="${esc(f.link || '')}">
  <div class="line2">${taskSel('c-task', f.task)}
  <label class="sub">いつまでに決めたいか<input type="date" id="c-aim" value="${esc(f.aim || '')}"></label></div>
  <div><button class="btn main" data-act="addconsult">相談する</button> <button class="btn" data-act="cform" data-v="close">キャンセル</button></div></div>`;
}
function viewConsults(){
  const open = DB.consults.filter(c => !c.closed), done = DB.consults.filter(c => c.closed).sort((a, b) => b.closed.date.localeCompare(a.closed.date));
  return `${isIinn(U.me) && !U.cform ? `<button class="btn main" data-act="cform" data-v="new">＋ 新しい相談</button>` : ''}
  ${U.cform ? consultForm() : ''}
  <h2>相談中（${open.length}）</h2>${open.length ? ccards(open) : '<p class="empty">いまはありません</p>'}
  ${done.length ? `<details class="more"><summary>決まったこと（${done.length}）</summary>${ccards(done)}</details>` : ''}`;
}
function viewConsult(c){
  const t = c.task && byId(c.task), ev = c.ev && DB.events.find(e => e.id === c.ev), names = DB.people.filter(n => n !== c.by);
  const opts = c.kind === 'pick' ? (n => `<div class="opts">${c.opts.map((o, k) => `<div class="opt">${isImg(o.img) ? `<img src="${esc(o.img)}" alt="${esc(o.t)}">` : ''}<b>${esc(o.t)}</b>
    ${c.closed ? `<span class="sub">いいね ${n[k]}</span>` : `<button class="btn sm like" data-act="pick" data-id="${c.id}" data-k="${k}" aria-pressed="${(c.picks[U.me] || []).includes(k)}">👍 いいね ${n[k]}</button>`}</div>`).join('')}</div>`)(pickCount(c)) : '';
  return `<button class="btn" data-act="back">← 戻る</button>
  <p style="margin:14px 0 0"><span class="ktag k-${c.kind}">${KINDS[c.kind][0]}</span></p><h3>${esc(c.title)}</h3>
  <p class="sub" style="margin:0">${esc(c.by)}${t ? `・<button class="link sub" data-open="${t.id}">${esc(t.title)}</button>` : ''}${ev ? `・<button class="link sub" data-open="ev:${ev.id}">${md(ev.date)} ${esc(ev.title)}で決める</button>` : ''}${c.aim ? `・${md(c.aim)}までに決めたい` : ''}</p>
  ${c.closed ? `<div class="decided"><b>決定</b><span class="sub">　${mdw(c.closed.date)}</span><p>${esc(c.closed.text)}</p>${c.closed.credits.length ? `<p class="sub">参考にした意見：${c.closed.credits.map(esc).join('・')}</p>` : ''}</div>` : ''}
  ${c.body ? `<p>${esc(c.body)}</p>` : ''}${c.link ? (isImg(c.link) ? `<img class="cimg" src="${esc(c.link)}" alt="">` : `<p><a href="${esc(c.link)}" target="_blank" rel="noopener">資料を開く</a></p>`) : ''}
  ${opts}
  <h2>話し合い</h2>${chatBtn('consult', c)}
  <h2>チャットに流れる知らせ</h2><div class="gmsgs">${gmsg('【相談】' + c.title, [`${c.by}さんが相談しています（${KINDS[c.kind][0]}）`, c.aim && `${md(c.aim)}までに決めたい`])}${c.closed ? gmsg('【決定】' + c.title, [c.closed.text]) : ''}</div>
  ${!c.closed && c.by === U.me ? (U.closing === c.id ? `<div class="card form" style="margin-top:14px"><b>決定する</b>
    <textarea id="close-text" placeholder="決まったこと（例：A案に。文字はもう少し大きくする）"></textarea>
    ${names.length ? `<span class="sub">参考にした意見</span><div class="pick">${names.map(nm => `<label><input type="checkbox" class="cr" value="${esc(nm)}">${esc(nm)}</label>`).join('')}</div>` : ''}
    <div><button class="btn main" data-act="closeconsult" data-id="${c.id}">決定する</button> <button class="btn" data-act="closing" data-id="">キャンセル</button></div></div>`
    : `<div style="margin-top:14px"><button class="btn" data-act="closing" data-id="${c.id}">決定する</button></div>`) : ''}`;
}

/* ---------- 全体 ---------- */
const TABS = [['plan','進行表'], ['mine','自分のタスク'], ['consult','相談'], ['sched','予定'], ['people','アーティスト・会場']];
const evById = id => DB.events.find(e => 'ev:' + e.id === id);
/* タブの数字＝自分が動いたほうがいいもの（担当タスクの期限すぎ・期限が近い、手伝う手順の期限すぎ・期限が近い、返事していない日程調整） */
function badge(){
  const {mine, helps, polls} = mineData();
  return mine.filter(i => ['over', 'soon'].includes(status(i))).length + helps.reduce((s, g) => s + g.ns.filter(n => lateStep(g.i.steps[n]) || soonStep(g.i.steps[n])).length, 0) + polls.length;
}
function render(){
  M = model();
  const b = badge();
  document.getElementById('who').innerHTML = peopleOpts(U.me);
  document.getElementById('tabs').innerHTML = TABS.map(([k, v]) => `<button role="tab" data-tab="${k}" aria-selected="${U.tab === k && !U.detail}">${v}${k === 'mine' && b ? `<span class="badge">${b}</span>` : ''}</button>`).join('');
  const ev = U.detail && evById(U.detail), co = U.detail && cById(U.detail), d = U.detail && !ev && !co && byId(U.detail);
  document.getElementById('view').innerHTML = U.detail === 'help:chat' ? viewHelp() : U.detail === 'set:teams' ? viewTeams() : ev ? viewEvent(ev) : co ? viewConsult(co) : d ? viewDetail(d) : {plan:viewPlan, mine:viewMine, consult:viewConsults, sched:viewSched, people:viewPeople}[U.tab]();
  const tl = document.querySelector('.tl');
  if (tl && U.scroll != null) tl.scrollLeft = U.scroll;
}
document.addEventListener('scroll', e => { if (e.target.classList && e.target.classList.contains('tl')) U.scroll = e.target.scrollLeft; }, true);
document.getElementById('who').addEventListener('change', e => { U.me = e.target.value; try { localStorage.setItem(KEY + '-me', U.me); } catch (er) {} render(); });

/* 確認・お知らせはページ内のダイアログで（Artifactの枠では confirm / alert が使えない） */
const dlg = document.getElementById('dlg'); let dlgFn = null;
function ask(msg, fn){ document.getElementById('dlg-msg').textContent = msg; dlgFn = fn || null; document.getElementById('dlg-no').hidden = !fn; dlg.showModal(); }
const say = msg => ask(msg);
document.getElementById('dlg-ok').addEventListener('click', () => { const fn = dlgFn; dlgFn = null; dlg.close(); if (fn) { fn(); save(); render(); } });
document.getElementById('dlg-no').addEventListener('click', () => { dlgFn = null; dlg.close(); });

const val = id => (document.getElementById(id) || {}).value?.trim() || '';
const task = id => DB.tasks.find(x => x.id === id);
const target = id => evById(id) || byId(id).ref; // メモ・資料を足す先
const backToTask = () => { if (U.from) { U.detail = U.from; U.from = null; window.scrollTo(0, 0); } }; // タスクの詳細から足したときは、そのタスクに戻る
const ACT = {
  helpstep: d => { U.helpFor = d.id ? [d.id, Number(d.n)] : null; },
  helpsend: d => { const i = byId(d.id), x = i.steps[Number(d.n)]; if (!open(x)) return say('募集は締め切られました'), false; const note = val('help-note').slice(0, 200);
    x.helpers.push({who:U.me, note, date:TODAY}); i.ref.log.push([TODAY, U.me, `手順「${x.t}」のお手伝いに申し込んだ${note ? '：' + note : ''}`]); U.helpFor = null; },
  tsave: () => { const names = DB.teams.map(tm => val('tn-' + tm.id)); if (names.some(v => !v)) return say('名前が空のものがあります'), false;
    DB.teams.forEach((tm, n) => { tm.name = names[n]; tm.kind = val('tk-' + tm.id); const sp = DB.spaces.find(x => x.id === 't-' + tm.id); if (sp) sp.name = tm.name + (tm.kind === 'プロジェクト' ? '' : 'チーム'); }); say('保存しました'); return false; },
  tadd: () => { const name = val('tn-new'), kind = val('tk-new'); if (!name) return say('名前を入れてください'), false; if (DB.teams.some(tm => tm.name === name)) return say('同じ名前があります'), false;
    const id = 'tm' + Date.now().toString(36); DB.teams.push({id, name, kind}); DB.spaces.push({id:'t-' + id, name:name + (kind === 'プロジェクト' ? '' : 'チーム'), who:name + 'の人', use:name + 'のタスク'}); },
  tmove: d => { const n = DB.teams.findIndex(tm => tm.id === d.id), m = n + Number(d.v); if (m < 0 || m >= DB.teams.length) return false; [DB.teams[n], DB.teams[m]] = [DB.teams[m], DB.teams[n]]; },
  tdel: d => { const tm = DB.teams.find(x => x.id === d.id); if (teamUsed(tm.id)) return say('タスクがあるので削除できません'), false;
    ask(`「${tm.name}」を削除しますか？`, () => { DB.teams = DB.teams.filter(x => x !== tm); DB.spaces = DB.spaces.filter(x => x.id !== 't-' + tm.id); Object.values(DB.member).forEach(a => { const k = a.indexOf(tm.id); if (k >= 0) a.splice(k, 1); }); if (U.team === tm.id) U.team = ''; }); return false; },
  toggle: d => { U.open[d.id] = !U.open[d.id]; U.focus = U.open[d.id] ? d.id : U.focus === d.id ? null : U.focus; },
  team: d => { U.team = d.v || ''; },
  take: d => { const t = task(d.id); ask(`「${t.title}」の担当になりますか？`, () => { t.owner = U.me; }); return false; },
  editstep: d => { U.edit = d.id ? [d.id, Number(d.n)] : null; },
  savestep: d => { const i = byId(d.id), x = i.steps[Number(d.n)], title = val('e-title'), date = val('e-date'); if (!title || !date) return say('手順の名前と期限を入れてください'), false;
    Object.assign(x, {t:title, team:val('e-team'), who:val('e-who'), due:date, ask:document.getElementById('e-ask').checked ? {n:Math.max(1, Math.min(99, Number(val('e-n')) || 1)), what:val('e-what'), pay:val('e-pay'), fare:val('e-fare')} : null, helpers:x.helpers || []}); i.ref.steps.sort((a, b) => a.due.localeCompare(b.due)); U.edit = null; },
  delstep: d => { const i = byId(d.id), x = i.steps[Number(d.n)]; if (i.steps.length < 2) return say('手順が1つだけのときは消せません。名前や期限を直してください'), false;
    ask(`手順「${x.t}」を消しますか？`, () => { x.del = true; U.edit = null; }); return false; },
  adddep: d => { const v = val('dep-add'); if (!v) return false; const t = task(d.id); if (!t.wait.includes(v)) t.wait.push(v); },
  deldep: d => { const t = task(d.id); t.wait = t.wait.filter(w => w !== d.v); },
  flag: d => { const t = task(d.id); if (t.flag === d.v) { t.flag = ''; t.flagNote = ''; U.flagFor = null; } else U.flagFor = [t.id, d.v]; },
  flagsave: d => { const t = task(d.id); t.flag = d.v; t.flagNote = val('flagnote'); U.flagFor = null; },
  flagcancel: () => { U.flagFor = null; },
  cell: d => { const i = byId(d.id), x = i.steps[Number(d.n)], nx = NEXT[x.s];
    if (i.kind === 'task') x.s = nx; else if (x.extra != null) i.ref.extra[x.extra].s = nx; else i.ref.s[x.t] = nx; },
  addstep: d => { const i = byId(d.id), title = val('s-title'), date = val('s-date'); if (!title || !date) return say('手順の名前と期限を入れてください'), false;
    const list = i.kind === 'task' ? i.ref.steps : i.ref.extra; list.push({t:title, team:val('s-team'), who:val('s-who'), due:date, s:''}); list.sort((a, b) => a.due.localeCompare(b.due)); },
  addtask: () => { const title = val('t-title'), step = val('t-step'), date = val('t-date'), owner = val('t-owner');
    if (!title || !step || !date) return say('タスク名と、最初の手順・期限を入れてください'), false;
    const id = 't' + Date.now(); DB.tasks.push({id, team:val('t-team'), title, owner, about:val('t-about'), wait:[], steps:[{t:step, team:val('t-team'), who:'', due:date, s:''}], log:[], files:[]});
    U.form = null; U.hist.push(U.detail); U.detail = id; window.scrollTo(0, 0); },
  memo: d => { const t = val('memo'); if (!t) return false; target(d.id).log.push([TODAY, U.me, t]); },
  addfile: d => { const n = val('file-name'), u = val('file-url'); if (!n) return say('名前を入れてください'), false;
    if (u && !/^https?:\/\//.test(u)) return say('リンクは https:// から入れてください'), false; target(d.id).files.push([n, '資料', u]); },
  cform: d => { if (d.v === 'close') { U.cform = null; return; } U.cform = {kind:'easy', task:d.task || ''}; U.from = d.task || null; U.tab = 'consult'; U.detail = null; U.hist = []; window.scrollTo(0, 0); },
  ckind: d => { U.cform = {...U.cform, task:val('c-task'), title:val('c-title'), body:val('c-body'), link:val('c-link'), aim:val('c-aim'), kind:d.v}; },
  addconsult: () => { const f = U.cform, title = val('c-title'), link = val('c-link'), opts = [...document.querySelectorAll('.c-opt')].map(x => x.value.trim()).filter(Boolean);
    if (!title) return say('件名を入れてください'), false;
    if (link && !/^https?:\/\//.test(link)) return say('リンクは https:// から入れてください'), false;
    if (f.kind === 'pick' && opts.length < 2) return say('案を2つ以上入れてください'), false;
    const c = {id:'c' + Date.now(), kind:f.kind, task:val('c-task'), title, body:val('c-body'), link, aim:val('c-aim'), by:U.me, picks:{}};
    if (f.kind === 'pick') c.opts = opts.map((t, k) => ({t:`${'ABC'[k]}案：${t}`}));
    if (f.kind === 'meet') c.ev = val('c-ev');
    DB.consults.unshift(c); U.cform = null; U.hist = [U.from || null]; U.from = null; U.detail = 'c:' + c.id; },
  pick: d => { const c = DB.consults.find(x => x.id === d.id), k = Number(d.k), p = c.picks[U.me] || []; c.picks[U.me] = p.includes(k) ? p.filter(x => x !== k) : [...p, k]; },
  chat: d => { say(`本番では Googleチャットが開きます。\nスペース：${spaceName(d.sp)}${d.th ? '\nスレッド：' + d.th : ''}`); return false; },
  closing: d => { U.closing = d.id || null; },
  closeconsult: d => { const c = DB.consults.find(x => x.id === d.id), text = val('close-text'); if (!text) return say('決まったことを書いてください'), false;
    c.closed = {date:TODAY, text, credits:[...document.querySelectorAll('.cr:checked')].map(x => x.value)}; U.closing = null;
    const t = c.task && task(c.task); if (t) t.log.push([TODAY, U.me, `相談「${c.title}」の決定：${text}${c.kind === 'pick' ? `（${pickText(c)}）` : ''}`]); },
  view: d => { U.view[d.k] = d.v; },
  form: d => { U.form = d.v || null; U.ftask = d.task || ''; if (d.task) { U.from = d.task; U.tab = 'sched'; U.detail = null; U.hist = []; window.scrollTo(0, 0); } },
  cal: d => { const [y, m] = U.calMonth.split('-').map(Number); const x = new Date(y, m - 1 + Number(d.v), 1); U.calMonth = fmt(x).slice(0, 7); },
  ans: d => { const p = DB.polls.find(x => x.id === d.id); const a = p.answers[U.me] || p.cands.map(() => ''); a[Number(d.k)] = a[Number(d.k)] === d.v ? '' : d.v; p.answers[U.me] = a; },
  decide: d => { const p = DB.polls.find(x => x.id === d.id), c = p.cands[Number(d.k)];
    ask(`「${p.title}」を ${candText(c)} に決めて、予定に入れますか？`, () => { p.decided = Number(d.k); DB.events.push({id:'e' + Date.now(), date:c[0], time:c[1], title:p.title, place:p.place, task:p.task || '', files:[], log:[]}); }); return false; },
  morecand: () => { document.getElementById('cands').insertAdjacentHTML('beforeend', '<div class="line" style="margin-bottom:6px"><input type="date" class="c-date"><input type="text" class="c-time" placeholder="例：19:00〜／夜"></div>'); return false; },
  addpoll: () => { const title = val('p-title'), cands = [...document.querySelectorAll('#cands .line')].map(l => [l.querySelector('.c-date').value, l.querySelector('.c-time').value.trim()]).filter(c => c[0]);
    if (!title || cands.length < 2) return say('何の集まりかと、候補を2つ以上入れてください'), false;
    DB.polls.unshift({id:'p' + Date.now(), title, place:val('p-place'), task:val('p-task'), by:U.me, to:[...document.querySelectorAll('.p-to:checked')].map(x => x.value), cands, answers:{}}); U.form = null; backToTask(); },
  addevent: () => { const title = val('f-title'), date = val('f-date'); if (!title || !date) return say('何の予定かと日付を入れてください'), false;
    DB.events.push({id:'e' + Date.now(), date, time:val('f-time'), title, place:val('f-place'), task:val('f-task'), files:[], log:[]}); U.form = null; backToTask(); },
  back: () => { U.detail = U.hist.pop() || null; },
  reset: () => { ask('押した内容を消して、最初の状態に戻しますか？', () => { try { localStorage.removeItem(KEY); } catch (e) {} DB = load(); U.detail = null; U.hist = []; U.form = null; U.cform = null; }); return false; }
};
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.id === 'who') return; const d = b.dataset;
  if (d.tab) { U.tab = d.tab; U.detail = null; U.hist = []; U.form = null; U.cform = null; U.from = null; window.scrollTo(0, 0); }
  else if (d.open) { U.hist.push(U.detail); U.detail = d.open; U.flagFor = null; U.closing = null; U.edit = null; window.scrollTo(0, 0); }
  else if (d.act && ACT[d.act]) { if (ACT[d.act](d) === false) return; save(); }
  else return;
  render();
});
/* 自己チェック：wait の先があるか、状態がどれかに当てはまるか、印が ・→▶→✓→・ と一周するか */
M.items.forEach(i => { (i.wait || []).forEach(w => console.assert(byId(w), 'wait not found', i.id, w)); console.assert(ST[status(i)], 'status', i.id);
  if (i.kind === 'task') i.steps.forEach(x => console.assert(teamName(x.team), 'step team', i.id, x.t)); console.assert(teamName(i.team), 'team', i.id); });
[...DB.events, ...DB.polls].forEach(x => console.assert(!x.task || task(x.task), 'event/poll task', x.id));
console.assert(NEXT[NEXT[NEXT['']]] === '', 'cycle');
DB.consults.forEach(c => { console.assert(KINDS[c.kind], 'kind', c.id); console.assert(!c.task || byId(c.task), 'consult task', c.id); });
render();
})();
