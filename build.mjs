// Rebuild both static pages with Node. The browser needs no JSON request.
import { readFileSync, writeFileSync } from "node:fs";
const read = (name) => JSON.parse(readFileSync(name, "utf8"));
const escape = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const safe = (obj) =>
  JSON.parse(JSON.stringify(obj), (_, v) =>
    typeof v === "string" ? escape(v) : v,
  );
const base = read("data.json");
const url = "https://sajzeak.github.io/Iran-AI/";
// Fail on broken references instead of publishing incomplete records.
function validate(d) {
  const ids = new Set(d.items.map((x) => x.id));
  const topics = new Set(d.topics.map((g) => g.id));
  const refs = new Set(d.sources.map((s) => s.id));
  const keys = new Set(d.questions.map((q) => q.key));
  if (
    ids.size !== d.items.length ||
    keys.size !== d.questions.length ||
    topics.size !== d.topics.length
  )
    throw Error("Duplicate identifier");
  for (const key of [...ids, ...topics, ...keys])
    if (!/^[a-z][a-z0-9-]*$/i.test(key))
      throw Error("Invalid identifier: " + key);
  for (const x of d.items) {
    if (
      !topics.has(x.topic) ||
      !refs.has(x.source) ||
      !d.validation[x.validation] ||
      !x.keywords.length ||
      ![x.stage, ...x.affected].every((i) => d.stages[i - 1])
    )
      throw Error("Invalid issue: " + x.id);
  }
  for (const key of [
    ...d.related,
    ...d.chain,
    ...d.items.flatMap((x) => x.parents),
    ...d.questions.map((q) => q.id),
    ...d.research.map((r) => r.related),
  ])
    if (!ids.has(key)) throw Error("Unknown issue: " + key);
  for (const s of d.sources)
    if (s.url !== "-" && !s.url.startsWith("https://"))
      throw Error("Invalid reference URL");
  for (const g of d.topics)
    if (!/^#[0-9a-f]{6}$/i.test(g.color) || !["org", "exec"].includes(g.level))
      throw Error("Invalid topic: " + g.id);
  for (const q of d.questions)
    if (![0, 1, 2, 3].includes(q.group) || typeof q.critical !== "boolean")
      throw Error("Invalid question: " + q.key);
}
validate(base);
function page(en) {
  const t = (fa, eng) => (en ? eng : fa),
    lang = t("fa", "en"),
    dir = t("rtl", "ltr");
  const num = (n) => n.toLocaleString(lang);
  const d = safe(base);
  if (en) {
    const translations = safe(read("en.json"));
    for (const x of d.items) {
      const translated = translations.items[x.id];
      if (!translated) throw Error("Missing translation: " + x.id);
      Object.assign(x, translated);
    }
    for (const q of d.questions) {
      if (!translations.questions[q.key])
        throw Error("Missing question translation: " + q.key);
      Object.assign(q, translations.questions[q.key]);
    }
    for (const r of d.research) {
      if (!translations.research[r.keyword])
        throw Error("Missing research translation: " + r.keyword);
      r.question = translations.research[r.keyword];
    }
    for (const topic of d.topics) topic.name = topic.en;
    d.sources[0].title = translations.field;
    Object.assign(d, translations.copy);
  }
  const { topics, stages, items, questions } = d;
  const byId = new Map(items.map((x) => [x.id, x]));
  const topic = (id) => topics.find((x) => x.id === id);
  const members = (id) => items.filter((x) => x.topic === id);
  const join = (arr, fn) => arr.map(fn).join("");
  const issue = (id, text = byId.get(id).title) =>
    `<a href="#${id}" data-issue="${id}">${text}</a>`;
  const list = (arr) => `<ul>${join(arr, (x) => `<li>${x}</li>`)}</ul>`;
  const icon = (id) =>
    `<img width="20" height="20" alt="" src="icons/${id}.svg">`;
  const btn = (id, name, glyph) =>
    `<button id="${id}" type="button" title="${name}" aria-label="${name}">${icon(glyph)}</button>`;
  const names = {
    org: t("سازمانی", "Organizational"),
    exec: t("اجرایی", "Operational"),
  };
  const nav = {
    map: t("نقشهٔ موانع", "Map"),
    causes: t("روابط علّی", "Causal links"),
    bank: t("بانک مسائل", "Library"),
    check: t("سنجش آمادگی", "Readiness"),
    about: t("روش‌شناسی", "Methods"),
  };

  const hypothesis = t(
    "این مسیرها فرضیه‌اند. برای بررسی آن‌ها باید ترتیب رخدادها و توضیح‌های جایگزین را در پروژهٔ خود بسنجید.",
    "These links are hypotheses. Check the sequence of events and alternative explanations in your project.",
  );
  const source = (id) => {
    const s = d.sources.find((s) => s.id === id);
    return s.url === "-"
      ? s.title
      : `<a dir="ltr" href="${s.url}">${s.title}</a>`;
  };
  const comparison = `<table><caption>${t("دو نگاه به یک پروژهٔ فرضی", "Two perspectives on a hypothetical project")}</caption><thead><tr><th>${t("برداشت احتمالی کارفرما", "A client might say")}</th><th>${t("پرسش تیم فنی", "The technical team asks")}</th></tr></thead><tbody>${join(d.mindsets, ([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`)}</tbody></table>`;
  const filter = (key, title, options) =>
    `<select id="${key}" aria-label="${title}"><option value="">${title}</option>${join(options, ([value, label]) => `<option value="${value}">${label}</option>`)}</select>`;
  // Each branch grows with its children. A wide diagram scrolls instead of losing branches.
  function fish() {
    const cols = Math.ceil(topics.length / 2),
      w = 205 + cols * 286;
    const half = 96 + Math.max(...topics.map((x) => members(x.id).length)) * 39;
    const headX = 91;
    return `<svg xmlns="http://www.w3.org/2000/svg" id="fish" role="group" aria-label="${nav.map}" viewBox="0 0 ${w} ${2 * half}" width="${w}" height="${half * 2}" style="--base:${Math.round(w * 0.84)}px" direction="${dir}" font-family="Vazir,Tahoma,sans-serif">
 <title>${d.title}</title>
 <path d="M${w - 12} ${half}H185" stroke="var(--spine,#25475e)" stroke-width="4" stroke-linecap="round"/>
 <path d="M181 ${half}l15 -10v20z" fill="var(--spine,#25475e)"/>
 <rect x="6" y="${half - 63}" width="164" height="126" rx="18" fill="#14334b"/>
 <g text-anchor="middle" font-weight="700" fill="white" font-size="18">${join(d.effect, (s, i) => `<text x="${headX}" y="${half - 22 + i * 28}">${s}</text>`)}</g>
 ${join(topics, ({ name, color, id }, i) => {
   const side = i < cols ? -1 : 1,
     x = w - ((i % cols) + 1) * 286;
   const branch = members(id),
     anchor = x + 18,
     top = half + side * (half - 38);
   return `<g class="rib" style="--tone:${color}" data-topic="${id}">
 <path class="to-effect" d="M${anchor} ${half}H189 M196 ${half - 7}l-10 7 10 7" fill="none" stroke="${color}" stroke-width="5" opacity="0"/>
 <path class="bone" d="M${anchor} ${half}L${x + 112} ${top}" stroke="${color}" stroke-width="3.2"/>
 <circle cx="${anchor}" cy="${half}" r="6" fill="white" stroke="${color}" stroke-width="3"/>
 <g class="branch" aria-label="${name}" transform="translate(${x + 9},${top - 24})">
 <rect width="266" height="48" rx="12" fill="${color}"/>
 <text x="146" y="30" font-size="17.5" font-weight="700" text-anchor="middle" fill="white">${name}</text>
 <path d="M13 24h12" stroke="white" stroke-width="2"/><path class="plus" d="M19 18v12" stroke="white" stroke-width="2" opacity="0"/></g>
 <g class="twigs">${join(branch, (item, j) => {
   const distance = ((half - 62) * (branch.length - j)) / (branch.length + 1);
   const y = half + side * distance,
     start = anchor + ((distance + side * 16) * 94) / (half - 38);
   return `<a data-issue="${item.id}" href="#${item.id}" aria-label="${item.title}"><title>${item.title}</title>
 <rect x="${start}" y="${y - 18}" width="${x + 270 - start}" height="36" rx="7" fill="transparent"/>
 <path d="M${start} ${y + 16}H${x + 264}" stroke="${color}" stroke-opacity=".47" stroke-width="1.6"/>
 <circle cx="${x + 264}" cy="${y + 16}" r="3" fill="${color}"/>
 <text x="${x + 262}" y="${y + 6}" font-size="17" font-weight="550" fill="var(--ink,#14334b)" text-anchor="${t("start", "end")}">${item.short}</text></a>`;
 })}</g></g>`;
 })}</svg>`;
  }
  const childIds = (x) =>
    items.filter((y) => y.parents.includes(x.id)).map((y) => y.id);
  function links(ids) {
    return `<div class="links">${join(ids, (id) => issue(id))}</div>`;
  }
  function relations(x) {
    const next = childIds(x);
    return `<div class="flow"><div><b>${t("علت احتمالی", "Possible cause")}</b><p>${x.cause}</p>${links(x.parents)}</div>
 <div><b>${t("مانع", "Obstacle")}</b><p>${x.title}</p></div>
 <div><b>${t("پیامد احتمالی", "Possible effect")}</b><p>${x.impact}</p>${links(next)}</div></div>`;
  }
  function article(x) {
    const group = topic(x.topic);
    const research = d.research.filter((r) => r.related === x.id);
    return `<article id="${x.id}" data-level="${group.level}" data-topic="${x.topic}" data-stage="${x.stage}" data-keywords="${d.research
      .filter((r) => r.related === x.id)
      .map((r) => r.keyword)
      .join(
        " ",
      )} ${x.keywords.join(" ")} ${x.short} ${x.id}" style="--tone:${group.color}">
 <small><bdi>${x.id}</bdi> · ${names[group.level]} · ${group.name}</small>
 <h3>${issue(x.id)}</h3>
 <div class="body"><p>${x.why}</p>
 <p><b>${t("نخستین فرصت بررسی", "First check")}</b> — ${stages[x.stage - 1]}<br><b>${t("زمان احتمالی بروز اثر", "Potential impact during")}</b> — ${x.affected.map((i) => stages[i - 1]).join(t("، ", ", "))}</p>
 <h4>${t("نشانه‌ای که می‌توان بررسی کرد", "Observable sign")}</h4><p>${x.sign}</p>
 <h4>${nav.causes}</h4><p>${hypothesis}</p>${relations(x)}
 ${x.id === "F1" ? `<h4>${t("فرضیه‌هایی برای گفت‌وگو با کارکنان", "Hypotheses to discuss with staff")}</h4>${list(d.hypotheses)}` : ""}
 ${x.id === "A1" ? comparison : ""}
 <h4>${t("پیشگیری", "Prevention")}</h4><p>${x.action}</p>
 <h4>${t("اقدام اصلاحی", "Corrective action")}</h4><p>${x.fix}</p>
 <b>${t("مسئول پیشنهادی", "Suggested owner")}</b> — ${x.owner}
 ${research.length ? `<h4>${t("پرسش‌های تکمیلی برای پژوهش", "Further research questions")}</h4>${join(research, (r) => `<p>${r.question}</p>`)}` : ""}
 <footer>${t("منشأ مسئله", "Issue source")} — ${source(x.source)}<br>${t("وضعیت شواهد", "Evidence status")} — ${d.validation[x.validation]}<br>${t("آخرین ویرایش", "Last edit")} <time dir="ltr">${x.updated}</time><p>${t("علت‌ها، پیوندها و راهکارها تفسیر و پیشنهاد گردآورنده‌اند.", "Causes, links and actions are editorial interpretations and proposals.")}</p><a href="#about">${nav.about}</a></footer>
 </div></article>`;
  }
  const statLabels = t(
    ["حوزهٔ بررسی", "مانع ثبت‌شده", "مرحلهٔ پروژه", "پرسش ارزیابی"],
    ["Domains", "Recorded obstacles", "Project stages", "Assessment questions"],
  );
  const stepNames = t(
    ["تعریف مسئله و تیم", "داده و دسترسی", "همکاری و قرارداد", "داوری و تحویل"],
    [
      "Scope and team",
      "Data and access",
      "Collaboration and contract",
      "Arbitration and delivery",
    ],
  );
  const checks = () => {
    const answers = t(["بله", "خیر", "نامشخص"], ["Yes", "No", "Unsure"]);
    const statuses = t(
      ["مانع اجرای پروژه", "نیازمند اقدام", "نیازمند بررسی", "تأییدشده"],
      [
        "Blocking prerequisite",
        "Action needed",
        "Needs investigation",
        "Confirmed",
      ],
    );
    return `<section id="check"><h2>${nav.check}</h2><p>${t("فقط با داشتن شواهد «بله» را انتخاب کنید. پاسخ «نامشخص» یعنی باید بررسی کنید. سؤال‌های بی‌پاسخ وارد نتیجه نمی‌شوند.", "Choose Yes only with evidence. Unsure calls for investigation. Unanswered questions stay out of the results.")}</p>
 <div class="projects interactive"><label><input type="checkbox" id="persist"> ${t("ذخیرهٔ پاسخ‌ها فقط در این مرورگر", "Save answers only in this browser")}</label>
 <div id="saved" hidden><select id="projects" aria-label="${t("پروژه", "Project")}"></select>
 <button id="newProject">${t("پروژهٔ جدید", "New project")}</button><button id="deleteProject">${t("حذف پروژه", "Delete project")}</button></div>
 <span id="notice" role="status"></span></div>
 <form autocomplete="off"><div class="tabs interactive">${join(stepNames, (s, i) => `<button type="button" data-step="${i}">${num(i + 1)}. ${s}</button>`)}</div>
 ${join(
   stepNames,
   (name, i) =>
     `<div class="step"><h3>${name}</h3>${join(
       questions.filter((q) => q.group === i),
       (
         q,
       ) => `<fieldset data-action="${q.task}" data-critical="${q.critical}"><legend>${q.text} ${q.critical ? `<small>${t("پیش‌نیاز ضروری", "Essential")}</small>` : ""}</legend>
 <div class="options">${join(answers, (v, j) => `<label><input type="radio" name="${q.key}" value="${j}">${v}</label>`)}${issue(q.id)}</div></fieldset>`,
     )}</div>`,
 )}
 <div class="tools interactive"><button id="prev" type="button">${t("قبلی", "Previous")}</button><button id="next" class="solid" type="button">${t("بعدی", "Next")}</button>
 <button type="reset">${t("بازنشانی پاسخ‌ها", "Reset answers")}</button></div></form>
 <div id="report" class="interactive"><h3>${t("گزارش آمادگی پروژه", "Project readiness report")} <span id="projectName"></span></h3>
 <output></output><p>${t("پاسخ منفی به پیش‌نیاز ضروری به‌عنوان مانع و سایر پاسخ‌های منفی به‌عنوان اقدام ثبت می‌شوند. این دسته‌بندی پیشنهادی است و حکم شروع یا توقف پروژه نیست.", "No on an essential prerequisite flags a blocker. Other negative answers need action. This is a suggested classification, not a go/no-go decision.")}</p>
 <div id="results">${join(statuses, (s) => `<div><h4>${s}</h4><ul></ul></div>`)}</div></div>
 <div class="tools interactive"><button id="download">${icon("download")}${t("دریافت گزارش", "Download report")}</button><button id="pdf">${icon("printer")}${t("چاپ گزارش / PDF", "Print report / PDF")}</button></div></section>`;
  };
  const langLinks = `<link rel="alternate" hreflang="en" href="${url}en.html"><link rel="alternate" hreflang="fa" href="${url}">`;
  const canonical = url + t("", "en.html");
  return `<!doctype html>
<html lang="${lang}" dir="${dir}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${d.title}</title><meta name="description" content="${d.intro}">
<link rel="canonical" href="${canonical}">${langLinks}
<meta property="og:title" content="${d.title}"><meta property="og:description" content="${d.intro}">
<meta property="og:type" content="website"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${url}preview.png">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${d.title}"><meta name="twitter:description" content="${d.intro}"><meta name="twitter:image" content="${url}preview.png">
<link rel="icon" href="icons/mark.svg"><link rel="stylesheet" href="style.css">
<script defer src="app.js"></script></head>
<body><header><div class="bar">
<a href="#top" class="brand"><img width="40" height="40" alt="" src="icons/mark.svg"> ${d.brand} <small class="version">${t("نسخهٔ", "Version")} ${num(d.version)}</small></a>
<nav id="menu">${join(Object.entries(nav), ([id, name]) => `<a href="#${id}">${name}</a>`)}</nav>
<div class="tools"><a id="language" href="${t("en.html", "index.html")}" lang="${t("en", "fa")}">${t("EN", "فا")}</a>
${btn("theme", t("حالت تاریک", "Dark mode"), "moon")}
${btn("print", t("چاپ صفحه", "Print page"), "printer")}
<button id="menuButton" aria-controls="menu" aria-label="${t("فهرست", "Menu")}" aria-expanded="false">${icon("menu")}</button></div>
</div></header>
<main id="top"><div class="hero">
<h1>${d.title}</h1><div class="subtitle" dir="ltr">${d.subtitle}</div>
<p>${d.intro}</p>
<div class="stats" aria-label="${t("محتوای ثبت‌شده در راهنما", "Content in this guide")}">${join([topics.length, items.length, stages.length, questions.length], (v, i) => `<a href="#${["map", "bank", "stages", "check"][i]}">${icon(["layers", "git-fork", "list", "clipboard-check"][i])}<b>${num(v)}</b> ${statLabels[i]}</a>`)}</div>
</div>
<section id="map"><div class="mapHead"><h2>${nav.map}</h2>
<div class="tools interactive">
<button id="fold">${icon("list")}<span>${t("جمع کردن شاخه‌ها", "Collapse all")}</span></button>
<div class="zoomTools">${btn("out", t("کوچک‌نمایی", "Zoom out"), "minus")}<button id="resetZoom" title="${t("اندازهٔ اصلی", "Reset zoom")}">100%</button>${btn("in", t("بزرگ‌نمایی", "Zoom in"), "plus")}</div>
${btn("full", t("تمام‌صفحه", "Full screen"), "maximize-2")}
<button id="svg">SVG</button><button id="png">PNG</button>
<a class="solid" href="#bank">${icon("search")}${t("جست‌وجوی مسائل", "Search library")}</a>
</div></div>
<p id="guide">${t("برای دیدن علت و راهکار، عنوان یک مانع را انتخاب کنید. با انتخاب نام هر حوزه، شاخهٔ آن باز یا بسته می‌شود.", "Select an obstacle to inspect causes and actions. Select a domain to toggle its branch.")}</p>
<div class="viewport" tabindex="0" role="region" aria-label="${nav.map}">${fish()}</div>
<div id="tree">${join(topics, (g) => `<details style="--tone:${g.color}"><summary>${g.name}</summary>${links(members(g.id).map((x) => x.id))}</details>`)}</div>
<div class="mapFoot"><a href="#causes">${icon("share-2")}${nav.causes}</a><a href="#stages">${icon("list")}${t("چرخهٔ عمر پروژه", "Project lifecycle")}</a><a href="#check">${icon("clipboard-check")}${nav.check}</a></div>
</section>
<section id="scope"><h2>${t("سه سطح بررسی اکوسیستم هوش مصنوعی ایران", "Three levels of analysis")}</h2>
<div class="grid"><details><summary>${t("سطح کلان", "Ecosystem")} <small>${t("در دست توسعه", "In development")}</small></summary><p>${t("این محورها به شواهد مستقل نیاز دارند و در شمار موانع ثبت‌شده نیستند.", "These questions need independent evidence and are outside the recorded obstacles.")}</p>${list(d.macro)}</details>
${join(
  Object.entries(names),
  ([id, name]) =>
    `<div><h3>${name}</h3><p>${topics
      .filter((g) => g.level === id)
      .map((g) => g.name)
      .join(
        t("، ", ", "),
      )}</p><a href="#bank" data-filter="${id}">${t("مرور مسائل این سطح", "Browse this level")}</a></div>`,
)}</div></section>
<section id="causes"><h2>${t("نقشهٔ روابط علّی", "Causal map")}</h2><p>${hypothesis}</p>
<div class="chain">${join(d.chain, (id) => issue(id, byId.get(id).short))}</div>
<div class="interactive"><label>${t("مسئلهٔ مورد بررسی", "Explore an obstacle")} <select id="focus">${join(items, (x) => `<option value="${x.id}">${x.title}</option>`)}</select></label><div id="relations"></div></div>
</section>
<section id="stages"><h2>${t("چرخهٔ عمر پروژه", "Project lifecycle")}</h2><p>${d.stageGuide}</p>
<div class="timeline">${join(stages, (name, i) => `<details><summary><b>${num(i + 1)}</b> ${name}</summary>${links(items.filter((x) => x.stage === i + 1).map((x) => x.id))}</details>`)}</div></section>
<section id="bank"><h2>${nav.bank}</h2>
<div class="filters interactive"><label class="search">${icon("search")}<input type="search" aria-label="${nav.bank}" placeholder="${t("مثلاً دیتا، ددلاین یا PLC", "Try pipeline, deadline or PLC")}"></label>
${filter("level", t("همهٔ سطوح", "All levels"), Object.entries(names))}
${filter(
  "topic",
  t("همهٔ حوزه‌ها", "All domains"),
  topics.map((x) => [x.id, x.name]),
)}
${filter(
  "stage",
  t("مرحلهٔ بررسی", "First check"),
  stages.map((s, i) => [i + 1, s]),
)}
<button id="clear">${t("پاک‌کردن", "Clear")}</button></div>
<p id="status" role="status"></p><div id="records">${join(items, article)}</div></section>
<section id="research"><h2>${t("موضوعات پیشنهادی برای پژوهش در هوش مصنوعی", "AI research agenda")}</h2>
<p>${t("این پرسش‌ها دربارهٔ توسعه، ارزیابی، استقرار مدل و ارزش اقتصادی آن‌اند. هنوز برای آن‌ها شواهد میدانی مستقلی در این مجموعه نداریم. پیوندها برای مطالعهٔ بیشترند.", "These questions on development, evaluation, deployment and economic value have no independent field evidence here. Links provide further reading.")}</p>
${join(d.research, (r) => `<details><summary>${t(r.title, r.keyword)} ${en ? "" : `<small dir="ltr">${r.keyword}</small>`}</summary><p>${r.question}</p><p>${issue(r.related)}</p>${r.source === "-" ? "" : source(r.source)}</details>`)}</section>
<section id="practice"><h2>${d.before}</h2>
<div class="grid">${join(d.steps, (x) => `<div><h3>${x.title}</h3><p>${x.body}</p>${list(x.deliverables)}</div>`)}</div>
${comparison}</section>
${checks()}
<section id="cases"><h2>${t("پروژه‌های هوش مصنوعی در صنعت ایران کجا گیر می‌کنند؟", "Where do industrial AI projects get stuck?")}</h2>
<small>${t("مثال فرضی برای تحلیل، بدون ادعای گزارش یک مورد واقعی", "Illustrative scenario, not a documented case")}</small>
<h3>${d.example}</h3><p>${d.scenario}</p>${links(d.related)}
<p>${t("هنوز مطالعهٔ موردی مستقلی برای انتشار نداریم. تجربهٔ مستند خود را بدون اطلاعات شناسایی‌کننده پیشنهاد کنید.", "No independent case study is available yet. Propose a documented example without identifying information.")}</p></section>
<section id="about"><h2>${nav.about}</h2><p>${d.note}</p><p>${t("هر مانع با یک شناسهٔ پایدار، سطح، نخستین زمان بررسی و مراحل اثرگذاری ثبت شده است. برای اعتبارسنجی، تجربه‌های مستقل، نمونه‌های مخالف و نتایج اندازه‌گیری‌شده لازم‌اند.", "Each record has a stable ID, level, first checkpoint and affected phases. Validation requires independent accounts, counterexamples and measured outcomes.")}</p>
<h3>${t("منابع و مطالعهٔ بیشتر", "Sources and further reading")}</h3><p>${t("تنها منبع میدانی این نسخه روایت اولیه است. آثار دیگر چارچوب‌ها و روش‌های عمومی‌اند و وضعیت صنایع ایران را اثبات نمی‌کنند.", "Only the original account provides field input. General technical references do not establish conditions in Iran.")}</p>${list(d.sources.map((s) => source(s.id)))}
<h3>${t("مشارکت در تکمیل اطلس", "Contribute to the atlas")}</h3><p>${d.contribute}</p><a class="solid" href="https://github.com/sajzeak/Iran-AI/issues/new">${t("ثبت تجربه در گیت‌هاب", "Submit an experience on GitHub")}</a></section>
</main>
<dialog id="side" aria-labelledby="record-title"><div class="tools">${btn("close", t("بستن", "Close"), "x")}<button id="share">${icon("share-2")}${t("کپی پیوند", "Copy link")}</button><span role="status" id="copied"></span></div><div id="detail"></div></dialog>
</body></html>`;
}
const pages = [["index.html", page(false)], ["en.html", page(true)]];
for (const [name, html] of pages) {
  writeFileSync(name, html.replace(/[ \t]+$/gm, "") + "\n");
}
