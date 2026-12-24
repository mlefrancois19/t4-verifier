'use strict';
// Deterministic matching rules. Runs on the server so results can't be altered in the browser.
const CONFIG = {
  income: { passAbsolute: 1, reviewPercent: 2 },   // dollars, percent
  minConfidence: 0.85,
  nameEditDistance: 2,
  expectedTaxYearAtLeast: new Date().getFullYear() - 2
};

/* ---------- Matching engine (deterministic, no network) ---------- */
const NICKNAMES = [["robert","bob","rob","bobby"],["william","bill","will","billy"],["james","jim","jimmy"],["elizabeth","liz","beth","betty"],["michael","mike"],["jennifer","jen","jenny"],["alexander","alex"],["catherine","katherine","kate","katie"],["christopher","chris"],["margaret","maggie","peggy"],["joseph","joe"],["richard","rick","dick"],["thomas","tom"],["jean","john","jonathan"],["stephanie","steph"]];
const LEGAL_SUFFIXES = new Set(["inc","incorporated","ltd","ltee","limited","corp","corporation","co","company","llc","lp","sa","senc","enr","cie","the","le","la","les","of","and","et","&"]);

const norm = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9&\s-]/g, " ").replace(/\s+/g, " ").trim();

function lev(a, b){
  const m = a.length, n = b.length; if(!m) return n; if(!n) return m;
  let prev = Array.from({length:n+1}, (_, j) => j);
  for(let i=1;i<=m;i++){ const cur=[i];
    for(let j=1;j<=n;j++) cur[j]=Math.min(prev[j]+1, cur[j-1]+1, prev[j-1]+(a[i-1]===b[j-1]?0:1));
    prev = cur; }
  return prev[n];
}
const sameNickname = (a, b) => NICKNAMES.some(g => g.includes(a) && g.includes(b));

function compareIncome(typed, t4){
  const a = parseMoney(typed), b = t4;
  if(a == null || b == null) return res("review", "income_unreadable", "We couldn’t read the income value. An advisor will check it.");
  const diff = Math.abs(a - b), pct = b ? diff / b * 100 : 100;
  if(diff <= CONFIG.income.passAbsolute) return res("pass", "income_exact", "The amounts match.");
  if(pct <= CONFIG.income.reviewPercent) return res("review", "income_close", "The amounts are close. Your T4 may include bonuses or taxable benefits, so an advisor will confirm.");
  return res("fail", "income_mismatch", "The amount you entered differs from Box 14 on your T4.");
}

function compareName(typed, t4){
  let b = t4 || ""; if(b.includes(",")){ const [last, first] = b.split(","); b = first + " " + last; }
  const A = norm(typed).split(" ").filter(Boolean), B = norm(b).split(" ").filter(Boolean);
  if(!A.length || !B.length) return res("review", "name_unreadable", "We couldn’t read the name on the T4. An advisor will check it.");
  if(A.join(" ") === B.join(" ")) return res("pass", "name_exact", "The names match.");
  const [fa, la] = [A[0], A[A.length-1]], [fb, lb] = [B[0], B[B.length-1]];
  if(fa === fb && la === lb) return res("pass", "name_middle", "The names match. The T4 includes a middle name or initial.");
  if([...A].sort().join(" ") === [...B].sort().join(" ")) return res("review", "name_order", "The names use a different order. An advisor will confirm.");
  if(la === lb && (sameNickname(fa, fb) || fa[0] === fb[0])) return res("review", "name_variant", "The first name looks like a variation. An advisor will confirm.");
  if(fa === fb && (la.split("-").includes(lb) || lb.split("-").includes(la))) return res("review", "name_hyphen", "The last name differs by a hyphenated part. An advisor will confirm.");
  const joinedA = A.join(" "), joinedB = B.join(" ");
  if(Math.min(joinedA.length, joinedB.length) >= 8 && lev(joinedA, joinedB) <= CONFIG.nameEditDistance) return res("review", "name_typo", "The names differ by a few characters. An advisor will confirm.");
  return res("fail", "name_mismatch", "The name you entered doesn’t match the name on the T4.");
}

function compareEmployer(typed, t4){
  const core = s => norm(s).split(" ").filter(w => w && !LEGAL_SUFFIXES.has(w));
  const A = core(typed), B = core(t4);
  if(!A.length || !B.length) return res("review", "employer_unreadable", "We couldn’t read the employer on the T4. An advisor will check it.");
  const ja = A.join(" "), jb = B.join(" ");
  if(ja === jb) return res("pass", "employer_exact", "The employer names match.");
  const [small, big] = A.length <= B.length ? [A, B] : [B, A];
  if(small.every(w => big.includes(w))) return res("pass", "employer_subset", "The employer names match. One includes extra words, such as a legal suffix.");
  const overlap = A.filter(w => B.includes(w)).length / Math.max(A.length, B.length);
  const ratio = 1 - lev(ja, jb) / Math.max(ja.length, jb.length);
  if(overlap >= 0.5 || ratio >= 0.8) return res("review", "employer_similar", "The employer names are similar. A trade name can differ from the legal name, so an advisor will confirm.");
  return res("review", "employer_different", "The employer name doesn’t clearly match. A trade name or parent company can differ from the legal name, so an advisor will confirm.");
}

function runChecks(form, t4){
  const lowConf = k => (t4.confidence?.[k] ?? 1) < CONFIG.minConfidence;
  const downgrade = (r, k) => lowConf(k) && r.status !== "review"
    ? res("review", r.code + "_low_confidence", "We weren’t fully sure we read this field correctly. An advisor will confirm.") : r;
  return [
    { key:"name", label:"Applicant name", typed:form.name, found:t4.employee_name, ...downgrade(compareName(form.name, t4.employee_name), "employee_name") },
    { key:"employer", label:"Employer name", typed:form.employer, found:t4.employer_name, ...downgrade(compareEmployer(form.employer, t4.employer_name), "employer_name") },
    { key:"income", label:"Income (Box 14)", typed:fmtMoney(parseMoney(form.income)) || form.income, found:fmtMoney(t4.box_14), ...downgrade(compareIncome(form.income, t4.box_14), "box_14") }
  ];
}
const res = (status, code, message) => ({ status, code, message });
function parseMoney(s){ if(typeof s === "number") return s; const t = String(s||"").replace(/[^\d.,-]/g, "").replace(/,(?=\d{3}\b)/g, "").replace(",", "."); const n = parseFloat(t); return isNaN(n) ? null : n; }
const fmtMoney = n => n == null ? "" : n.toLocaleString("en-CA", {style:"currency", currency:"CAD"});


const overallStatus = checks => checks.some(c => c.status === "fail") ? "fail" : checks.some(c => c.status === "review") ? "review" : "pass";
module.exports = { CONFIG, runChecks, overallStatus, compareIncome, compareName, compareEmployer, parseMoney };
