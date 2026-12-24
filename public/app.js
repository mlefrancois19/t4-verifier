const CONFIG = { maxFileBytes: 10 * 1024 * 1024, allowedTypes: ["application/pdf", "image/jpeg", "image/png"] };
const parseMoney = s => { const t = String(s || "").replace(/[^\d.,-]/g, "").replace(/,(?=\d{3}\b)/g, "").replace(",", "."); const n = parseFloat(t); return isNaN(n) ? null : n; };

const $ = id => document.getElementById(id);
let chosenFile = null;

const drop = $("drop"), fileInput = $("file");
drop.addEventListener("click", () => fileInput.click());
drop.addEventListener("keydown", e => { if(e.key === "Enter" || e.key === " "){ e.preventDefault(); fileInput.click(); } });
["dragenter","dragover"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave","drop"].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", e => setFile(e.dataTransfer.files[0]));
fileInput.addEventListener("change", () => setFile(fileInput.files[0]));

function setFile(f){
  const err = $("file-err"); err.textContent = ""; chosenFile = null;
  if(!f) return;
  if(!CONFIG.allowedTypes.includes(f.type)){ err.textContent = "Upload a PDF, JPG or PNG file."; return; }
  if(f.size > CONFIG.maxFileBytes){ err.textContent = "The file is larger than 10 MB. Upload a smaller file."; return; }
  chosenFile = f; $("drop-text").textContent = f.name;
}

function validate(){
  const v = { name:$("name").value.trim(), employer:$("employer").value.trim(), income:$("income").value.trim() };
  const errs = {
    name: v.name ? "" : "Enter your full name.",
    employer: v.employer ? "" : "Enter your employer’s name.",
    income: parseMoney(v.income) > 0 ? "" : "Enter your income as a number, for example 85000.",
    file: chosenFile ? "" : ($("file-err").textContent || "Upload your T4.")
  };
  for(const k of Object.keys(errs)){ $(k + "-err").textContent = errs[k]; const el = $(k === "file" ? "drop" : k); el.setAttribute("aria-invalid", errs[k] ? "true" : "false"); }
  const first = Object.keys(errs).find(k => errs[k]);
  if(first) ($(first === "file" ? "drop" : first)).focus();
  return first ? null : v;
}

$("form").addEventListener("submit", async e => {
  e.preventDefault();
  const v = validate(); if(!v) return;
  const btn = $("submit"); btn.disabled = true; btn.textContent = "Checking your T4…";
  try{
    const body = new FormData();
    body.append("name", v.name); body.append("employer", v.employer); body.append("income", v.income); body.append("t4", chosenFile);
    const r = await fetch("/api/verify", { method: "POST", body });
    const data = await r.json().catch(() => ({}));
    if(!r.ok) return showReupload(data.message || "We couldn’t read this file. Upload a clearer copy, or contact your advisor.");
    render(data.checks, data.demo);
  }catch(err){
    showReupload("We couldn’t read this file. Upload a clearer copy, or contact your advisor.");
  }finally{ btn.disabled = false; btn.textContent = "Check my T4"; }
});

function showReupload(msg){ $("file-err").textContent = msg; $("drop").focus(); chosenFile = null; $("drop-text").innerHTML = "<strong>Choose a file</strong> or drop it here"; fileInput.value = ""; }

const LABEL = { pass:"Pass", review:"Needs review", fail:"Fail" };
function render(checks, demo){
  const overall = checks.some(c => c.status === "fail") ? "fail" : checks.some(c => c.status === "review") ? "review" : "pass";
  const summaryText = { pass:"All three checks passed.", review:"An advisor needs to review part of your application. You don’t need to do anything else.", fail:"One or more details don’t match your T4. Check what you entered, or upload a different T4." }[overall];
  const s = $("summary"); s.innerHTML = ""; const d = document.createElement("div"); d.className = "summary " + overall; d.textContent = summaryText; s.appendChild(d);
  const wrap = $("results"); wrap.innerHTML = "";
  checks.forEach(c => {
    const box = document.createElement("div"); box.className = "result";
    box.innerHTML = '<div class="result-head"><h3 style="margin:0;font-size:1rem"></h3><span class="badge"></span></div><dl><dt>You entered</dt><dd class="typed"></dd><dt>Your T4 says</dt><dd class="found"></dd></dl><p class="reason"></p>';
    box.querySelector("h3").textContent = c.label;
    const b = box.querySelector(".badge"); b.className = "badge " + c.status; b.textContent = LABEL[c.status];
    box.querySelector(".typed").textContent = c.typed || "–";
    box.querySelector(".found").textContent = c.found || "Not readable";
    box.querySelector(".reason").textContent = c.message;
    wrap.appendChild(box);
  });
  if(demo){ const n = $("demo-notice"); n.classList.remove("hidden"); $("results-card").insertBefore(n, $("summary")); }
  $("form-card").classList.add("hidden"); $("results-card").classList.remove("hidden"); $("results-title").focus?.();
  $("results-card").scrollIntoView({ behavior:"smooth" });
}

$("edit").addEventListener("click", () => { $("results-card").classList.add("hidden"); $("form-card").classList.remove("hidden"); $("name").focus(); });
$("reupload").addEventListener("click", () => { showReupload(""); $("results-card").classList.add("hidden"); $("form-card").classList.remove("hidden"); });
