/* Логіка сайту: окремі сторінки-папки (/quiz/, /manage/ ...), сторінки та обробники подій. */
const app = document.getElementById("app");
const S = StorageService;

let run = null;      // поточне проходження квізу
let draft = null;    // квіз, який створюється/редагується
let editName = null; // назва квізу, що редагується
let qIdx = 0;        // номер питання в редакторі
let viewTs = null;   // який результат показувати

/* Адреси без .html: кожна сторінка — окрема папка з index.html.
   ROOT — шлях до кореня сайту (задається в <body data-root="...">). */
const ROOT = document.body.dataset.root || "./";
const url = p => ROOT + p + (location.protocol === "file:" ? "index.html" : "");
const persist = () => S.setKey("state", { run, draft, editName, qIdx, viewTs });
function restore() {
  const s = S.getKey("state") || {};
  run = s.run ?? null; draft = s.draft ?? null; editName = s.editName ?? null;
  qIdx = s.qIdx ?? 0; viewTs = s.viewTs ?? null;
}
function go(path) { persist(); location.href = url(path); }

/* ---------- допоміжне ---------- */
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const img = path => {
  const src = path || CONFIG.images.defaultCard;
  // Повна адреса: відносні шляхи в CSS-змінних рахуються від css/style.css, тому робимо абсолютну
  const full = new URL(/^(https?:|data:)/.test(src) ? src : ROOT + src, document.baseURI).href;
  return `style="--img:url('${esc(full)}')" data-src="${esc(full)}" data-hint="${esc(src)}"`;
};
function checkImages() {  // якщо файлу картинки немає — показуємо підказку, який файл додати
  document.querySelectorAll(".pic[data-src]").forEach(el => {
    const i = new Image();
    i.onerror = () => { if (CONFIG.showImageHints) el.classList.add("noimg"); };
    i.src = el.dataset.src;
  });
}
const quizzes = () => S.getKey("quizzes") || [];
const clone = o => JSON.parse(JSON.stringify(o));
const isRight = (q, a) => {
  const c = q.options.filter(o => o.isCorrect).map(o => o.text);
  return c.length > 0 && c.length === a.length && c.every(t => a.includes(t));
};

function summarize(quiz, answers) {
  if (quiz.outcomes) {
    const tally = Array(quiz.outcomes.length).fill(0);
    quiz.questions.forEach((q, i) => (answers[i] || []).forEach(a => {
      const o = q.options.find(o => o.text === a);
      if (o && tally[o.value] !== undefined) tally[o.value]++;
    }));
    const top = tally.indexOf(Math.max(...tally));
    return { top, tally, text: (quiz.resultLabel || "Твій результат") + ": " + quiz.outcomes[top].name };
  }
  let score = 0, max = 0;
  quiz.questions.forEach((q, i) => {
    max += q.options.reduce((s, o) => s + Math.max(o.value, 0), 0);
    score += q.options.filter(o => (answers[i] || []).includes(o.text)).reduce((s, o) => s + o.value, 0);
  });
  return { score, max, text: `${score} з ${max} балів` };
}

/* ---------- сторінки ---------- */
function home() {
  const cards = quizzes().map((q, i) => `
    <article class="card">
      <div class="pic" ${img(q.image)}></div>
      <div class="card-body">
        <h3>${esc(q.name)}</h3>
        <p>${esc(q.description)}</p>
        <small>Питань: ${q.questions.length}</small>
        <button class="btn" data-act="start" data-i="${i}">Пройти квіз</button>
      </div>
    </article>`).join("");
  app.innerHTML = `
    <section class="hero pic" ${img(CONFIG.images.hero)}>
      <div><h1>${esc(CONFIG.heroTitle)}</h1><p>${esc(CONFIG.tagline)}</p></div>
    </section>
    <section class="panel help">
      <h2>Як це працює</h2>
      <p>Обери квіз нижче й відповідай на питання по одному. Наприкінці побачиш результат і розбір відповідей.
      Усі результати зберігаються в твоєму браузері — їх можна переглянути в розділі «Результати».
      У розділі «Керування» можна створити власний квіз, змінити або видалити наявний.</p>
    </section>
    <h2 class="section-title">Обери свій квіз</h2>
    <div class="grid">${cards || '<p class="empty">Квізів поки немає. Створи перший у розділі «Керування».</p>'}</div>`;
}

function quizPage() {
  const quiz = S.getKey("selected");
  if (!quiz || !quiz.questions) { go(""); return; }
  if (!run || run.name !== quiz.name) run = { name: quiz.name, i: 0, answers: [] };
  const q = quiz.questions[run.i], n = quiz.questions.length;
  const multi = q.options.filter(o => o.isCorrect).length > 1;
  const next = quiz.questions[run.i + 1];
  app.innerHTML = `
    <h1 class="page-title">${esc(quiz.name)}</h1>
    <div class="layout">
      <aside class="panel side">
        <p><b>Поточне:</b> ${run.i + 1} з ${n}</p>
        <p><b>Залишилось:</b> ${n - run.i - 1}</p>
        ${next ? `<p class="muted">Наступне питання:</p><div class="mini">${esc(next.text)}</div>` : '<p class="muted">Це останнє питання</p>'}
        <a class="btn ghost" href="${url('')}">Повернутись додому</a>
      </aside>
      <section class="panel main">
        <div class="q-head"><h2>${esc(q.text)}</h2>
          <button class="btn" data-act="next">${run.i + 1 < n ? "Далі" : "Завершити"}</button></div>
        ${multi ? '<p class="muted">Обери всі правильні варіанти.</p>' : ""}
        <div class="options">${q.options.map(o => `
          <label class="option"><input type="${multi ? "checkbox" : "radio"}" name="opt" value="${esc(o.text)}"><span>${esc(o.text)}</span></label>`).join("")}</div>
        <p class="err" id="err"></p>
      </section>
    </div>`;
}

function resultPage() {
  const results = S.getKey("results") || [];
  const res = viewTs ? results.find(r => r.timestamp === viewTs) : results[results.length - 1];
  if (!res) { app.innerHTML = `<p class="empty">Результатів ще немає. <a href="${url("")}">Пройди перший квіз!</a></p>`; return; }
  const quiz = S.findValue("quizzes", x => x.name === res.quizName, true);
  let body = "<p>Цей квіз видалено, тому детальний розбір недоступний.</p>";
  if (quiz) {
    const r = summarize(quiz, res.answers);
    if (quiz.outcomes) {
      const o = quiz.outcomes[r.top];
      body = `<div class="outcome"><div class="pic" ${img(o.image)}></div><div><h2>${esc(o.name)}</h2><p>${esc(o.description)}</p></div></div>
        <h3>Твої збіги</h3>${quiz.outcomes.map((x, k) => `<div class="bar"><span>${esc(x.name)}</span><i style="width:${Math.round(100 * r.tally[k] / quiz.questions.length)}%"></i></div>`).join("")}`;
    } else {
      const pct = r.max ? r.score / r.max : 0;
      body = `<div class="score">${r.score}<small> / ${r.max}</small></div>
        <p class="center">${pct >= 0.8 ? "Блискучий результат! Ти справжній знавець моди." : pct >= 0.5 ? "Гарний результат, ще трохи — і буде ідеально." : "Є куди рости — спробуй ще раз!"}</p>
        <h3>Розбір відповідей</h3>${quiz.questions.map((q, i) => {
          const a = res.answers[i] || [], ok = isRight(q, a);
          return `<div class="rev ${ok ? "good" : "bad"}"><b>${i + 1}. ${esc(q.text)}</b><p>Твоя відповідь: ${esc(a.join(", "))}</p>
            ${ok ? "" : `<p>Правильно: ${esc(q.options.filter(o => o.isCorrect).map(o => o.text).join(", "))}</p>`}</div>`;
        }).join("")}`;
    }
  }
  const qi = quizzes().findIndex(x => x.name === res.quizName);
  app.innerHTML = `<h1 class="page-title">Результат: ${esc(res.quizName)}</h1><div class="panel">${body}</div>
    <div class="toolbar"><a class="btn ghost" href="${url('')}">На головну</a>
    ${qi >= 0 ? `<button class="btn" data-act="start" data-i="${qi}">Пройти ще раз</button>` : ""}
    <a class="btn ghost" href="${url('results/')}">Усі результати</a></div>`;
}

function resultsPage() {
  const list = (S.getKey("results") || []).slice().reverse();
  app.innerHTML = `<h1 class="page-title">Історія результатів</h1>
    <div class="toolbar"><button class="btn danger" data-act="clearResults">Очистити історію</button></div>
    ${list.map(r => `<div class="row panel"><div><h3>${esc(r.quizName)}</h3><p>${esc(r.summary)}</p>
      <small>${new Date(r.timestamp).toLocaleString("uk-UA")}</small></div>
      <div><button class="btn ghost sm" data-act="viewRes" data-ts="${esc(r.timestamp)}">Переглянути</button>
      <button class="btn danger sm" data-act="delRes" data-ts="${esc(r.timestamp)}">Видалити</button></div></div>`).join("")
      || '<p class="empty">Тут поки порожньо. Пройди квіз, і результат з\'явиться в цьому списку.</p>'}`;
}

function managePage() {
  const list = quizzes();
  app.innerHTML = `<h1 class="page-title">Керування квізами</h1>
    <div class="toolbar"><button class="btn" data-act="newQuiz">Створити квіз</button>
    <button class="btn ghost" data-act="restoreQuizzes">Повернути стандартні квізи</button></div>
    ${list.map((q, i) => `<div class="row panel"><div><h3>${esc(q.name)}</h3><small>Питань: ${q.questions.length}</small></div>
      <div><button class="btn ghost sm" data-act="edit" data-i="${i}">Редагувати</button>
      <button class="btn danger sm" data-act="del" data-i="${i}">Видалити</button></div></div>`).join("")
      || '<p class="empty">Квізів немає. Створи перший!</p>'}`;
}

const blankQ = () => ({ text: "", options: [{ text: "", value: 0, isCorrect: false }, { text: "", value: 0, isCorrect: false }] });

function createPage() {
  if (!draft) { draft = { name: "", description: "", questions: [blankQ()] }; qIdx = 0; }
  const q = draft.questions[qIdx], last = draft.questions.length - 1, out = !!draft.outcomes;
  app.innerHTML = `
    <input class="title-input" data-f="name" placeholder="Назва квізу" value="${esc(draft.name)}">
    <textarea class="desc-input" data-f="desc" rows="2" placeholder="Короткий опис квізу">${esc(draft.description)}</textarea>
    <div class="layout">
      <aside class="panel side">
        <p><b>Питань усього:</b> ${draft.questions.length}</p>
        <button class="btn ghost" data-act="addQ">Додати питання</button>
        <button class="btn ghost" data-act="prevQ" ${qIdx ? "" : "disabled"}>До попереднього</button>
        <button class="btn" data-act="saveQuiz">Зберегти квіз</button>
        <button class="btn danger" data-act="leave">Повернутись</button>
      </aside>
      <section class="panel main">
        <p class="muted">Питання ${qIdx + 1} з ${last + 1}</p>
        <div class="q-head"><input data-f="qtext" placeholder="Текст питання" value="${esc(q.text)}">
          <button class="btn ghost" data-act="nextQ" ${qIdx < last ? "" : "disabled"}>Далі</button></div>
        ${q.options.map((o, k) => `<div class="opt-row">
          <input class="num" type="number" data-f="oval" data-o="${k}" value="${o.value}" title="${out ? "Номер результату" : "Бали"}">
          <input data-f="otext" data-o="${k}" placeholder="Варіант відповіді" value="${esc(o.text)}">
          <label class="chk"><input type="checkbox" data-f="ocor" data-o="${k}" ${o.isCorrect ? "checked" : ""}> вірна</label>
          <button class="btn danger sm" data-act="rmOpt" data-o="${k}" title="Видалити варіант">✕</button></div>`).join("")}
        <div class="toolbar"><button class="btn ghost" data-act="addOpt">Додати варіант</button>
        <button class="btn danger" data-act="rmQ">Видалити питання</button></div>
      </section>
    </div>`;
}

/* ---------- дії ---------- */
function finish(quiz) {
  const r = summarize(quiz, run.answers);
  S.addValue("results", { timestamp: new Date().toISOString(), quizName: quiz.name, summary: r.text, answers: run.answers }, true);
  viewTs = null; run = null;
  go("quiz/result/");
}

function saveQuiz() {
  const d = clone(draft);
  d.name = d.name.trim(); d.description = d.description.trim();
  d.questions.forEach(q => { q.text = q.text.trim(); q.options = q.options.filter(o => o.text.trim()); });
  const list = quizzes();
  let err = "";
  if (!d.name) err = "Вкажи назву квізу.";
  else if (list.some(x => x.name === d.name && x.name !== editName)) err = "Квіз із такою назвою вже існує.";
  else d.questions.forEach((q, i) => {
    if (err) return;
    if (!q.text) err = `Питання ${i + 1}: введи текст питання.`;
    else if (q.options.length < 2) err = `Питання ${i + 1}: потрібно щонайменше 2 варіанти.`;
    else if (!d.outcomes && !q.options.some(o => o.isCorrect)) err = `Питання ${i + 1}: познач хоча б одну вірну відповідь.`;
  });
  if (err) { alert(err); return; }
  const exists = editName !== null && list.some(x => x.name === editName);
  S.setKey("quizzes", exists ? list.map(x => x.name === editName ? d : x) : [...list, d]);
  draft = null; editName = null;
  go("manage/");
}

const actions = {
  start(d) { S.setKey("selected", quizzes()[+d.i]); run = null; go("quiz/"); },
  next() {
    const picked = [...app.querySelectorAll("[name=opt]:checked")].map(x => x.value);
    if (!picked.length) { document.getElementById("err").textContent = "Обери відповідь, щоб продовжити."; return; }
    const quiz = S.getKey("selected");
    run.answers[run.i] = picked;
    if (run.i + 1 < quiz.questions.length) { run.i++; quizPage(); } else finish(quiz);
  },
  viewRes(d) { viewTs = d.ts; go("quiz/result/"); },
  delRes(d) { if (confirm("Видалити цей результат?")) { S.setKey("results", (S.getKey("results") || []).filter(r => r.timestamp !== d.ts)); resultsPage(); } },
  clearResults() { if (confirm("Видалити всю історію результатів?")) { S.setKey("results", []); resultsPage(); } },
  newQuiz() { draft = null; editName = null; go("quiz/create/"); },
  edit(d) { const q = quizzes()[+d.i]; draft = clone(q); editName = q.name; qIdx = 0; go("quiz/create/"); },
  del(d) { const q = quizzes()[+d.i]; if (confirm(`Видалити квіз «${q.name}»?`)) { S.removeValue("quizzes", q, true); managePage(); } },
  restoreQuizzes() {
    const have = quizzes().map(x => x.name);
    S.setKey("quizzes", [...quizzes(), ...clone(DEFAULT_QUIZZES).filter(x => !have.includes(x.name))]);
    managePage();
  },
  addQ() { draft.questions.push(blankQ()); qIdx = draft.questions.length - 1; createPage(); },
  prevQ() { if (qIdx) { qIdx--; createPage(); } },
  nextQ() { if (qIdx < draft.questions.length - 1) { qIdx++; createPage(); } },
  addOpt() { draft.questions[qIdx].options.push({ text: "", value: 0, isCorrect: false }); createPage(); },
  rmOpt(d) { draft.questions[qIdx].options.splice(+d.o, 1); createPage(); },
  rmQ() {
    if (draft.questions.length > 1) { draft.questions.splice(qIdx, 1); qIdx = Math.max(0, qIdx - 1); }
    else draft.questions[0] = blankQ();
    createPage();
  },
  saveQuiz,
  leave() { draft = null; editName = null; go("manage/"); }
};

document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]");
  if (el && actions[el.dataset.act]) { actions[el.dataset.act](el.dataset); persist(); }
});

document.addEventListener("input", e => {
  const t = e.target, f = t.dataset.f;
  if (!f || !draft) return;
  const o = +t.dataset.o, q = draft.questions[qIdx];
  if (f === "name") draft.name = t.value;
  else if (f === "desc") draft.description = t.value;
  else if (f === "qtext") q.text = t.value;
  else if (f === "otext") q.options[o].text = t.value;
  else if (f === "oval") q.options[o].value = +t.value || 0;
  else if (f === "ocor") {
    q.options[o].isCorrect = t.checked;
    if (t.checked && !q.options[o].value) {
      q.options[o].value = 1;
      t.closest(".opt-row").querySelector("[data-f=oval]").value = 1;
    }
  }
  persist();
});

/* ---------- сторінки та запуск ---------- */
const routes = { home, quiz: quizPage, result: resultPage, create: createPage, manage: managePage, results: resultsPage };

function render() {
  const page = document.body.dataset.page || "home";
  (routes[page] || home)();
  document.querySelectorAll("#top nav a").forEach(a => a.classList.toggle("on", a.dataset.page === page));
}

function init() {
  // Прибираємо index.html з адреси (на сервері та GitHub Pages)
  if (location.protocol !== "file:" && /index\.html$/.test(location.pathname))
    history.replaceState(null, "", location.pathname.replace(/index\.html$/, "") + location.search);
  const st = S.getStorage(), fresh = clone(DEFAULT_QUIZZES);
  if (!st) S.setStorage({ quizzes: fresh, results: [], selected: null, dataVersion: CONFIG.dataVersion });
  else if (st.dataVersion !== CONFIG.dataVersion)
    S.setStorage({ ...st, quizzes: [...fresh, ...(st.quizzes || []).filter(x => !x.builtin)], dataVersion: CONFIG.dataVersion });
  document.title = CONFIG.siteTitle + " — квізи про поні";
  document.getElementById("top").innerHTML = `<a class="logo" href="${url("")}">${esc(CONFIG.siteTitle)}</a>
    <nav><a data-page="home" href="${url("")}">Квізи</a><a data-page="results" href="${url("results/")}">Результати</a><a data-page="manage" href="${url("manage/")}">Керування</a></nav>`;
  document.getElementById("footer").textContent = CONFIG.footer;
  restore();
  new MutationObserver(checkImages).observe(app, { childList: true });
  render();
}
try {
  init();
} catch (e) {
  app.innerHTML = '<div class="panel"><h2>Помилка завантаження</h2><p>' + esc(e.message) + '</p></div>';
}
