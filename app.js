const $ = (s) => document.querySelector(s);
const all = (s) => Array.from(document.querySelectorAll(s));
const root = document.documentElement;
const fa = root.lang === "fa";
const t = (f, e) => (fa ? f : e);
const num = (n) => n.toLocaleString(root.lang);
const on = (id, fn) => $(id).addEventListener("click", fn);
const text = (parent, tag, value) => {
  const node = document.createElement(tag);
  node.textContent = value;
  parent.append(node);
  return node;
};
function download(blob, name) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function setupNav() {
  on("#print", () => window.print());
  on("#theme", () => {
    const dark = root.classList.toggle("dark");
    $("#theme").ariaPressed = String(dark);
    $("#theme img").src = dark ? "icons/sun.svg" : "icons/moon.svg";
  });
  function menu(open) {
    $("#menu").classList.toggle("open", open);
    $("#menuButton").setAttribute("aria-expanded", open);
  }
  on("#menuButton", () => menu(!$("#menu").classList.contains("open")));
  on("#menu", () => menu(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("#menu").classList.contains("open")) {
      menu(false);
      $("#menuButton").focus();
    }
  });
}
const side = $("#side"),
  fish = $("#fish");
const records = new Map(all("#records article").map((a) => [a.id, a]));
function highlight(id) {
  const node = fish.querySelector(`a[data-issue="${id}"]`);
  fish.querySelectorAll(".active").forEach((n) => n.classList.remove("active"));
  if (!node) return;
  const rib = node.closest(".rib");
  fold(rib, false);
  node.classList.add("active");
  rib.classList.add("active");
  $("#focus").value = id;
  showRelations();
}
function showRelations() {
  $("#relations").replaceChildren(
    records.get($("#focus").value).querySelector(".flow").cloneNode(true),
  );
}
function route() {
  const id = location.hash.slice(1);
  const article = records.get(id);
  $("#language").hash = location.hash;
  if (!article) {
    if (side.open) side.close();
    highlight("");
    return;
  }
  const copy = article.cloneNode(true);
  copy.removeAttribute("id");
  copy.hidden = false;
  const title = copy.querySelector("h3");
  title.textContent = title.textContent;
  title.id = "record-title";
  $("#detail").replaceChildren(copy);
  $("#copied").textContent = "";
  highlight(id);
  if (!side.open) side.showModal();
  side.scrollTop = 0;
  $("#close").focus({ preventScroll: true });
}
function closeRecord() {
  if (history.state?.issue) history.back();
  else {
    history.replaceState(null, "", "#map");
    route();
    $("#map").scrollIntoView();
  }
}
function setupRecords() {
  $("#focus").onchange = showRelations;
  showRelations();
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a");
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (a.dataset.issue) {
      e.preventDefault();
      const id = a.dataset.issue;
      if (!side.open) history.pushState({ issue: true }, "", "#" + id);
      else history.replaceState(history.state, "", "#" + id);
      route();
    } else if (side.contains(a)) {
      if ($("#map").classList.contains("wide")) expand(false);
      side.close();
    }
  });
  on("#close", closeRecord);
  side.oncancel = (e) => {
    e.preventDefault();
    closeRecord();
  };
  side.onclick = (e) => {
    const rect = side.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right) closeRecord();
  };
  on("#share", async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      $("#copied").textContent = t("کپی شد", "Copied");
    } catch {
      $("#copied").textContent = location.href;
    }
  });
  window.addEventListener("hashchange", route);
  route();
}
function fold(rib, closed) {
  rib.querySelector(".branch").setAttribute("aria-expanded", !closed);
  rib
    .querySelector(".twigs")
    .setAttribute("display", closed ? "none" : "inline");
  rib.querySelector(".plus").setAttribute("opacity", closed ? 1 : 0);
  $("#fold span").textContent = $('.branch[aria-expanded="true"]')
    ? t("جمع کردن شاخه‌ها", "Collapse all")
    : t("باز کردن شاخه‌ها", "Expand all");
}
const view = $(".viewport");
let zoom = 1;
function scale(value) {
  const old = fish.getBoundingClientRect(),
    bounds = view.getBoundingClientRect();
  zoom = Math.min(3, Math.max(0.7, Math.round(value * 10) / 10));
  fish.style.width = zoom * 100 + "%";
  fish.style.setProperty("--scale", zoom);
  $("#resetZoom").textContent = Math.round(zoom * 100) + "%";
  const now = fish.getBoundingClientRect();
  if (old.width) {
    const rx = (bounds.left + bounds.width / 2 - old.left) / old.width;
    const ry = (bounds.top + bounds.height / 2 - old.top) / old.height;
    view.scrollLeft += now.left - old.left + rx * (now.width - old.width);
    view.scrollTop += now.top - old.top + ry * (now.height - old.height);
  }
}
function expand(wide) {
  $("#map").classList.toggle("wide", wide);
  root.classList.toggle("locked", wide);
  all("header,main > :not(#map),.mapFoot,#map .solid").forEach(
    (el) => (el.inert = wide),
  );
  $("#full").ariaPressed = String(wide);
  $("#full img").src = wide ? "icons/shrink.svg" : "icons/maximize-2.svg";
  $("#full").focus();
  scale(1);
  if (wide) document.documentElement.requestFullscreen?.().catch(() => {});
  else if (document.fullscreenElement) document.exitFullscreen();
}
async function exportMap(png) {
  const copy = fish.cloneNode(true);
  copy.removeAttribute("style");
  copy.setAttribute("style", "background:white;--ink:#14334b;--spine:#25475e");
  copy
    .querySelectorAll("a")
    .forEach((a) =>
      a.setAttribute(
        "href",
        location.href.split("#")[0] + a.getAttribute("href"),
      ),
    );
  const response = await fetch("fonts/vazirmatn.woff2");
  if (!response.ok) throw Error("font");
  const font = new Uint8Array(await response.arrayBuffer());
  const style = document.createElementNS(fish.namespaceURI, "style");
  style.textContent = `@font-face{font-family:Vazir;font-weight:100 900;src:url(data:font/woff2;base64,${btoa(Array.from(font, (b) => String.fromCharCode(b)).join(""))})}`;
  copy.prepend(style);
  const blob = new Blob([new XMLSerializer().serializeToString(copy)], {
    type: "image/svg+xml;charset=utf-8",
  });
  if (!png) return download(blob, "iran-ai.svg");
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth * 2;
    canvas.height = image.naturalHeight * 2;
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((result) => download(result, "iran-ai.png"));
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
function setupMap() {
  const ribs = all(".rib");
  for (const rib of ribs) {
    const label = rib.querySelector(".branch");
    label.setAttribute("role", "button");
    label.setAttribute("aria-expanded", "true");
    label.setAttribute("tabindex", "0");
    label.onclick = () =>
      fold(rib, label.getAttribute("aria-expanded") === "true");
    label.onkeydown = (e) => {
      if (["Enter", " "].includes(e.key)) {
        e.preventDefault();
        label.onclick();
      }
    };
  }
  on("#fold", () => {
    const closed = ribs.some(
      (r) =>
        r.querySelector(".branch").getAttribute("aria-expanded") === "true",
    );
    ribs.forEach((r) => fold(r, closed));
  });
  on("#in", () => scale(zoom + 0.25));
  on("#out", () => scale(zoom - 0.25));
  on("#resetZoom", () => scale(1));
  on("#full", () => expand(!$("#map").classList.contains("wide")));
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement) expand(false);
  });
  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      !side.open &&
      $("#map").classList.contains("wide")
    )
      expand(false);
  });
  for (const id of ["svg", "png"])
    on("#" + id, () =>
      exportMap(id === "png").catch(() =>
        alert(t("دریافت تصویر انجام نشد.", "Export failed.")),
      ),
    );
  let start;
  view.onpointerdown = (e) => {
    if (e.pointerType === "mouse" && e.button === 0)
      start = {
        x: e.clientX,
        y: e.clientY,
        left: view.scrollLeft,
        top: view.scrollTop,
      };
  };
  view.onpointermove = (e) => {
    if (!start || !(e.buttons & 1)) return;
    const dx = start.x - e.clientX,
      dy = start.y - e.clientY;
    if (Math.hypot(dx, dy) > 5) {
      view.setPointerCapture(e.pointerId);
      view.scrollTo(start.left + dx, start.top + dy);
    }
  };
  view.onpointerup = view.onpointercancel = () => (start = null);
  view.ondragstart = (e) => e.preventDefault();
}
function setupSearch() {
  const input = $("input[type=search]");
  const normalize = (s) =>
    s
      .toLowerCase()
      .replace(/ي|ى/g, "ی")
      .replace(/ك/g, "ک")
      .replace(/[\u064b-\u065f\s‌ـ-]/g, "")
      .replaceAll("دیتا", "داده");
  const fields = all(".filters select");
  const index = new Map(
    [...records.values()].map((a) => {
      const copy = a.cloneNode(true);
      copy.querySelectorAll("footer, .links, h4").forEach((n) => n.remove());
      return [a, normalize(copy.textContent + a.dataset.keywords)];
    }),
  );
  const research = all("#research details");
  function search() {
    const q = normalize(input.value);
    let count = 0,
      extra = 0;
    for (const [a, words] of index) {
      a.hidden =
        !words.includes(q) ||
        fields.some((f) => f.value && a.dataset[f.id] !== f.value);
      if (!a.hidden) count++;
    }
    for (const r of research) {
      r.hidden = !!q && !normalize(r.textContent).includes(q);
      if (!r.hidden) extra++;
    }
    const status = $("#status");
    status.textContent = count
      ? num(count) + t(" مانع ثبت‌شده", " recorded obstacles")
      : t("نتیجه‌ای در موانع ثبت‌شده یافت نشد.", "No matching records.");
    if (q && extra)
      text(
        status,
        "a",
        num(extra) + t(" موضوع پژوهشی", " research topics"),
      ).href = "#research";
  }
  function reset(level = "") {
    input.value = "";
    fields.forEach((f) => (f.value = ""));
    $("#level").value = level;
    search();
  }
  input.oninput = search;
  fields.forEach((f) => (f.onchange = search));
  on("#clear", () => {
    reset();
    input.focus();
  });
  all("[data-filter]").forEach(
    (a) => (a.onclick = () => reset(a.dataset.filter)),
  );
  search();
}
function setupCheck() {
  const form = $("form"),
    steps = all(".step"),
    tabs = all("[data-step]"),
    output = $("output");
  const save = $("#persist"),
    projects = $("#projects"),
    key = "iran-ai:check:v1";
  const groups = all("#results ul");
  let state = { projects: [], current: 0 },
    step = 0;
  function show(i) {
    step = i;
    steps.forEach((s, j) => {
      s.hidden = j !== i;
      tabs[j].ariaPressed = String(j === i);
    });
    $("#prev").disabled = i === 0;
    $("#next").disabled = i === steps.length - 1;
  }
  tabs.forEach((tab, i) => (tab.onclick = () => show(i)));
  for (const [id, by] of [
    ["#prev", -1],
    ["#next", 1],
  ])
    on(id, () => {
      show(step + by);
      tabs[step].focus();
      tabs[step].scrollIntoView({ block: "start" });
    });
  const qs = all("fieldset");
  function summary() {
    const counts = [0, 0, 0];
    groups.forEach((g) => g.replaceChildren());
    for (const fs of qs) {
      const checked = fs.querySelector(":checked");
      if (!checked) continue;
      const value = Number(checked.value);
      counts[value]++;
      const group =
        value === 0
          ? 3
          : value === 2
            ? 2
            : fs.dataset.critical === "true"
              ? 0
              : 1;
      const li = text(
        groups[group],
        "li",
        fs.querySelector("legend").firstChild.textContent,
      );
      text(li, "strong", checked.parentElement.textContent);
      if (value !== 0) text(li, "p", fs.dataset.action);
      li.append(fs.querySelector("a").cloneNode(true));
    }
    const answered = counts.reduce((a, b) => a + b, 0);
    output.textContent =
      t("پاسخ‌داده‌شده ", "Answered ") +
      num(answered) +
      " / " +
      num(qs.length) +
      " — " +
      t(
        ["بله", "خیر", "نامشخص", "بی‌پاسخ"],
        ["Yes", "No", "Unsure", "Unanswered"],
      )
        .map((s, i) => s + " " + num([...counts, qs.length - answered][i]))
        .join(" · ");
    groups.forEach((g) => (g.parentElement.hidden = !g.children.length));
  }
  const active = () => state.projects[state.current];
  const note = $("#notice");
  function write() {
    try {
      if (save.checked) {
        active().answers = Object.fromEntries(new FormData(form));
        localStorage.setItem(key, JSON.stringify(state));
      } else localStorage.removeItem(key);
      note.textContent = "";
    } catch {
      note.textContent = t(
        "تغییر ذخیره نشد. تنظیمات محلی مرورگر را بررسی کنید.",
        "Changes not saved. Check browser storage.",
      );
    }
  }
  function restore() {
    $("#saved").hidden = !save.checked;
    projects.replaceChildren();
    state.projects.forEach(
      (p, i) => (text(projects, "option", p.name).value = i),
    );
    projects.value = state.current;
    $("#projectName").textContent = active()?.name || "";
    for (const input of form.elements)
      if (input.type === "radio")
        input.checked = active()?.answers[input.name] === input.value;
    show(0);
    summary();
  }
  const confirmDelete = () =>
    confirm(t("اطلاعات ذخیره‌شده حذف شود؟", "Delete the saved data?"));
  function create(first) {
    const name = prompt(
      t("نام غیرمحرمانهٔ پروژه", "Non-confidential project name"),
    )?.trim();
    if (!name || state.projects.some((p) => p.name === name)) {
      if (name) alert(t("نام دیگری انتخاب کنید.", "Choose a different name."));
      return false;
    }
    state.current =
      state.projects.push({
        name,
        answers: first ? Object.fromEntries(new FormData(form)) : {},
      }) - 1;
    restore();
    write();
    return true;
  }
  save.onchange = () => {
    if (save.checked) {
      if (!create(true)) save.checked = false;
    } else if (confirmDelete()) {
      state = { projects: [], current: 0 };
      restore();
      write();
    } else save.checked = true;
  };
  projects.onchange = () => {
    state.current = Number(projects.value);
    restore();
    write();
  };
  on("#newProject", () => create(false));
  on("#deleteProject", () => {
    if (!confirmDelete()) return;
    state.projects.splice(state.current, 1);
    state.current = 0;
    save.checked = !!state.projects.length;
    restore();
    write();
  });
  form.onchange = () => {
    summary();
    if (save.checked) write();
  };
  form.onreset = () =>
    setTimeout(() => {
      summary();
      show(0);
      if (save.checked) write();
    });
  form.onsubmit = (e) => e.preventDefault();
  on("#download", () => {
    const report = $("#report").cloneNode(true);
    report.querySelectorAll("[hidden]").forEach((el) => el.remove());
    report.querySelectorAll("a").forEach((a) => (a.href = a.href));
    const html = `<!doctype html><html lang="${root.lang}" dir="${root.dir}"><meta charset="utf-8"><title>${document.title}</title><style>body{max-width:780px;margin:auto;padding:2rem;font:16px/2 Tahoma,sans-serif}strong{margin:1rem}li{break-inside:avoid}h4{color:#006e69}</style><h2>${document.title}</h2>${report.outerHTML}</html>`;
    download(new Blob([html], { type: "text/html" }), "iran-ai-report.html");
  });
  on("#pdf", () => {
    root.classList.add("reportOnly");
    window.print();
  });
  window.addEventListener("afterprint", () =>
    root.classList.remove("reportOnly"),
  );
  try {
    const data = JSON.parse(localStorage.getItem(key));
    if (data?.projects?.[data.current]?.answers) {
      state = data;
      save.checked = true;
    }
  } catch {
    note.textContent = t(
      "ذخیرهٔ محلی در دسترس نیست.",
      "Local storage unavailable.",
    );
  }
  restore();
}
setupNav();
setupMap();
setupSearch();
setupCheck();
setupRecords();
root.classList.add("js");
