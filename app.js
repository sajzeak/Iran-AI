const $ = (s) => document.querySelector(s);
const num = (n) => n.toLocaleString("fa-IR");
const icon = (name) =>
  `<img src="icons/${name}.svg" alt="" width="21" height="21">`;
const normalize = (s) =>
  s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]/g, "").toLowerCase();
async function load() {
  const response = await fetch("data.json");
  if (!response.ok) throw Error(response.status);
  // Data is plain text, including any user-added examples.
  return JSON.parse(await response.text(), (_, v) =>
    typeof v === "string"
      ? v
          .replaceAll("&", "&amp;")
          .replaceAll("<", "&lt;")
          .replaceAll('"', "&quot;")
      : v,
  );
}
const d = await load().catch((e) => {
  $("main").textContent =
    "بارگذاری داده‌ها انجام نشد. صفحه را دوباره بارگذاری کنید.";
  throw e;
});
const byId = new Map(d.items.map((x) => [x.id, x]));
const link = (id) => `<a href="#${id}">${byId.get(id).title}</a>`;
const topics = [...new Set(d.items.map((x) => x.topic))];
const symbols = [
  "messages-square",
  "building-2",
  "database",
  "cpu",
  "shield-check",
  "handshake",
  "scale",
  "package-check",
];
const answers = ["بله", "خیر", "نامشخص"];
function card(x) {
  return `<article id="${x.id}" tabindex="-1"><small>موضوع «${x.topic}»<br>زمان پیشنهادی بررسی در مرحلهٔ «${d.stages[x.stage - 1]}»</small>
 <h3>${link(x.id)}</h3><p>${x.why}</p><b>نشانه یا پیامد احتمالی</b><p>${x.sign}</p><b>اقدام پیشنهادی</b><p>${x.action}</p><strong>پیگیری این مسئله را به ${x.owner} بسپارید.</strong></article>`;
}
document.title = d.title;
$("main").innerHTML = `
<header><nav><strong><i>${icon("network")}</i>${d.brand}<span class="version">نسخهٔ ${num(d.version)}</span></strong><a href="#map">${d.map}</a><a href="#check">${d.check}</a><a href="#about">${d.about}</a><button id="print">${icon("printer")} چاپ</button></nav></header>
<div class="hero"><h1>${d.title}</h1><p>${d.intro}</p>
<div class="row"><a class="primary" href="#map">${d.buttons[0]} ${icon("arrow-down")}</a><a class="btn" href="#check">${icon("clipboard-check")}${d.buttons[1]}</a></div></div>
<section id="map"><div class="tools"><h2>${d.map}</h2>
<div class="switch"><button id="topic">${icon("git-fork")}بر اساس موضوع</button><button id="stage">${icon("list")}بر اساس مرحله</button></div>
<label class="search">${icon("search")}<input type="search" aria-label="جست‌وجوی موانع" placeholder="جست‌وجوی موانع…"></label><button hidden id="clear">پاک‌کردن فیلتر</button></div>
<p id="guide"></p><div id="groups"></div><div id="status" role="status"></div><div id="panel" class="cards"></div>
<div class="printOnly">${d.items.map(card).join("").replaceAll(' id="', ' id="print-')}</div></section>
<section id="index"><details><summary>فهرست موضوعی ${num(d.items.length)} مانع</summary>
<p>برای ارجاع به یک مسئله، عنوان آن را انتخاب کنید و نشانی صفحه را کپی کنید.</p>
<div class="directory">${topics.map(topic => `<div><h3>${topic}</h3>
${d.items.filter(item => item.topic === topic).map(item => link(item.id)).join("")}</div>`).join("")}</div>
</details></section>
<section><h2>${d.example}</h2><p>${d.scenario}</p><div class="links">${d.related.map(link).join("")}</div></section>
<section><h2>${d.before}</h2><div class="cards">${d.steps.map((x) => `<article><h3>${x.title}</h3>${x.body}</article>`).join("")}</div></section>
<section id="check"><h2>${d.check}</h2><p>${d.hint}</p><form>${d.questions.map((q) => `<fieldset><legend>${q.text}</legend>دربارهٔ ${link(q.id)} بخوانید.<div class="row">${answers.map((a, i) => `<label><input type="radio" name="${q.id}" value="${i}" ${i === 2 ? "checked" : ""}>${a}</label>`).join("")}</div></fieldset>`).join("")}
<button type="reset">بازنشانی</button></form><output></output><h3>اقدام‌های پیشنهادی</h3><ul></ul></section>
<section id="about"><h2>${d.about}</h2><p>${d.note}</p><p>${d.contribute}</p><a href="https://github.com/sajzeak/Iran-AI/issues/new">مشارکت در گیت‌هاب</a></section>`;
let stages = false,
  selected = -1;
const mobile = matchMedia("(max-width: 960px)");
function diagram() {
  return `<div class="effect">${d.effect}</div><svg aria-hidden="true" viewBox="0 0 1000 300" preserveAspectRatio="none">
 <path d="M980 150H170"/><path d="M182 141L168 150L182 159"/>
 ${topics
   .map((_, i) => {
     const x = 890 - (i % 4) * 195,
       y = i < 4 ? 54 : 246;
     return `<g class="${selected === i ? "active" : ""}"><path d="M${x} ${y}L${x - 62} 150"/><circle cx="${x - 62}" cy="150" r="5"/></g>`;
   })
   .join("")}</svg>`;
}
function render() {
  $("#topic").ariaPressed = String(!stages);
  $("#stage").ariaPressed = String(stages);
  $("#guide").textContent = stages ? d.stageGuide : d.guide;
  const query = normalize($("input").value);
  $("#clear").hidden = !$("input").value;
  const matches = d.items.filter((x) =>
    normalize([...Object.values(x), d.stages[x.stage - 1]].join(" ")).includes(
      query,
    ),
  );
  const groups = $("#groups"),
    panel = $("#panel");
  const fish = !stages && !mobile.matches && topics.length === 8;
  groups.className = fish ? "fish" : "tree";
  groups.innerHTML = fish
    ? diagram()
    : stages
      ? ""
      : `<div class="effect">${d.effect}</div>`;
  panel.innerHTML = "";
  const names = stages ? d.stages : topics;
  names.forEach((name, i) => {
    const items = matches.filter((x) =>
      stages ? x.stage === i + 1 : x.topic === name,
    );
    const open = i === selected;
    const btn = document.createElement("button");
    btn.innerHTML = `${stages ? num(i + 1) : icon(symbols[i] || "network")}${name}<span>${num(items.length)}</span>`;
    btn.disabled = !items.length;
    btn.setAttribute("aria-expanded", open);
    btn.setAttribute("aria-controls", "panel");
    btn.onclick = () => {
      history.replaceState(
        null,
        "",
        location.pathname + location.search + "#map",
      );
      selected = open ? -1 : i;
      render();
      groups.querySelectorAll("button")[i].focus({ preventScroll: true });
      if (selected >= 0) panel.scrollIntoView({ block: "nearest" });
    };
    groups.append(btn);
    if (open) {
      panel.innerHTML = items.map(card).join("");
      if (!fish) groups.append(panel);
    }
  });
  if (fish || selected === -1) groups.after($("#status"), panel);
  if (query && selected === -1) panel.innerHTML = matches.map(card).join("");
  $("#status").textContent = query
    ? matches.length
      ? num(matches.length) + " مانع یافت شد"
      : "نتیجه‌ای یافت نشد"
    : "";
}
function route() {
  const x = byId.get(location.hash.slice(1));
  if (x) {
    stages = false;
    selected = topics.indexOf(x.topic);
    $("input").value = "";
    render();
    $("#" + x.id).focus();
  }
  if (location.hash)
    document
      .getElementById(location.hash.slice(1))
      ?.scrollIntoView({ block: "start" });
}
function refresh() {
  selected = -1;
  history.replaceState(null, "", "#map");
  render();
}
$("#topic").onclick = () => {
  stages = false;
  refresh();
};
$("#stage").onclick = () => {
  stages = true;
  refresh();
};
$("input").oninput = refresh;
$("#clear").onclick = () => {
  $("input").value = "";
  refresh();
  $("input").focus();
};
mobile.onchange = render;
window.onhashchange = route;
function summary() {
  const data = new FormData($("form"));
  const counts = [0, 0, 0],
    tasks = [];
  for (const { id } of d.questions) {
    const answer = Number(data.get(id));
    counts[answer]++;
    if (answer)
      tasks.push(
        `<li>${link(id)} (${answers[answer]}) — ${byId.get(id).action}</li>`,
      );
  }
  $("output").textContent = answers
    .map((a, i) => a + " " + num(counts[i]))
    .join(" • ");
  $("ul").innerHTML = tasks.join("");
}
$("form").onchange = summary;
$("form").onreset = () => setTimeout(summary);
$("#print").onclick = () => window.print();
render();
summary();
route();
