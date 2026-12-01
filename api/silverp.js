// 케어온길 실버타운·양로원 페이지 (검색엔진용, 서버에서 HTML을 바로 만들어 보냄)
//  /silver/area/{sido}  → /api/silverp?sido={sido}   시·도의 실버타운·양로원·노인공동생활가정 목록
//  /silver/{id}         → /api/silverp?id={id}       시설 한 곳 (silver_facilities.id)
//  화면에서 찾기·비교는 /silver (silver.html). 자료: 보건복지부 노인복지시설 현황 + 공개 자료 조사(info). CDN 하루 캐시.
import { sb } from "../lib/db.js";
import { esc, num, page, send } from "./area.js";
import { geocode } from "../lib/kakao.js";

export const config = { maxDuration: 20 };
const SITE = "https://www.careongil.kr";
const SIDO = { 11: ["서울특별시"], 26: ["부산광역시"], 27: ["대구광역시"], 28: ["인천광역시"], 30: ["대전광역시"], 31: ["울산광역시"], 36: ["세종특별자치시"],
  41: ["경기도"], 43: ["충청북도"], 44: ["충청남도"], 47: ["경상북도"], 48: ["경상남도"], 50: ["제주특별자치도"], 51: ["강원특별자치도", "강원도"], 52: ["전북특별자치도", "전라북도"],
  12: ["전남광주통합특별시", "광주광역시", "전라남도"] };
const SIDO_ORDER = ["11", "41", "28", "26", "27", "30", "31", "36", "12", "51", "43", "44", "52", "47", "48", "50"];
const sidoCd = (nm) => Object.keys(SIDO).find((k) => SIDO[k].includes(nm)) || null;
const KIND = { housing: "실버타운(노인복지주택)", yangro: "양로원(양로시설)", group: "노인공동생활가정" };
const SHORT = { housing: "실버타운", yangro: "양로원", group: "노인공동생활가정" };
const RANK = { housing: 0, yangro: 1, group: 2 };
const SI = [["monthly", "매월 비용"], ["rooms", "1인실·2인실"], ["meals", "식사"], ["cleaning", "청소·세탁"], ["health", "건강 관리"], ["care", "돌봄이 필요해지면"], ["entry", "입주 조건"], ["refund", "보증금 반환"]];
const saleType = (r) => (r.kind !== "housing" ? null : (r.units_sale || r.units_mixed_sale) ? ((r.units_rent || r.units_mixed_rent) ? "분양·임대 혼합" : "분양형") : "임대형");
const day = (d) => (d ? String(d).slice(0, 10).replace(/-/g, ".") : "–");
const site = (u) => { const h = String(u || "").replace(/^https?:\/\//i, "").trim(); return /\.[a-z가-힣]{2,}/i.test(h) ? (/^https?:/i.test(u) ? u : "http://" + h) : null; };
const COLS = "id,kind,sido,sgg,name,addr,tel,capacity,current,staff,units_sale,units_rent,units_mixed_sale,units_mixed_rent,est_date,operator,homepage,price_status,price_deposit,price_source,price_checked_at,src,info";
const crumbs0 = [{ nm: "케어온길", href: "/" }, { nm: "실버타운·양로원", href: "/silver" }];

const ABOUT = {
  housing: "실버타운(노인복지주택)은 만 60세 이상이 입주해 생활하는 주거시설입니다. 식사·청소·건강관리 같은 생활 서비스를 받고, 장기요양등급이 없어도 들어가실 수 있습니다. 다만 돌봄이 많이 필요해지면 퇴소하셔야 할 수 있어, 계약 때 그 조건을 꼭 확인하셔야 합니다.",
  yangro: "양로원(양로시설)은 어르신이 입소해 식사와 일상생활 편의를 받는 시설입니다. 장기요양 서비스를 하는 요양원과는 다릅니다. 소득·나이에 따라 무료·실비·유료로 나뉘니, 입소 조건과 비용은 시설이나 주민센터에 문의하시면 됩니다.",
  group: "노인공동생활가정은 어르신 5~9명이 가정 같은 환경에서 함께 생활하며 식사와 일상생활 편의를 받는 작은 시설입니다. 입소 조건과 비용은 시설이나 주민센터에 문의하시면 됩니다.",
};
const CHECK = `<div class="panel"><h2>계약 전에 꼭 확인할 것</h2><ul class="ck">
  <li>보증금을 <b>언제, 어떤 조건으로</b> 돌려받는지 (퇴소·사망·요양원 입소 때)</li>
  <li>분양형인지 임대형인지, 의무 거주 기간과 중도 해지 위약금</li>
  <li>월 생활비에 <b>식사가 몇 끼</b> 들어가는지, 관리비에 빠진 항목(전기·수도·간병 등)</li>
  <li>몸이 불편해지면 <b>계속 지낼 수 있는지</b>, 방문요양 같은 장기요양 서비스를 받을 수 있는지</li>
  <li>직접 방문해 식사·방·공용 공간을 보고, 계약서는 가족과 함께 읽어 보기</li></ul>
  <p><a href="/silver/guide">🖨 인쇄용 계약 전 체크리스트 (20가지) ›</a></p></div>`;

function priceHtml(r) {
  if (r.kind !== "housing") return `<p>비용은 소득·나이에 따라 무료·실비·유료로 나뉘어 시설마다 다릅니다. 시설이나 주민센터에 문의하시면 됩니다.</p>`;
  if (r.price_status === "공개" && r.price_deposit) return `<p>보증금 <b>${esc(r.price_deposit)}</b> <span class="muted">· ${esc(r.price_source || "")} · ${esc(day(r.price_checked_at))} 확인</span></p><p class="muted">평형·인원(1인·부부)·식사 횟수에 따라 보증금과 월 생활비가 크게 달라집니다. 공개된 자료에서 가장 낮은 금액을 옮긴 것이라 지금 금액과 다를 수 있습니다.</p>`;
  if (r.price_status === "분양형") return `<p>분양형 시설이라 매매·임대 시세로 거래됩니다. 비용은 시설에 문의하시면 됩니다.</p>`;
  return `<p>공개된 가격이 없습니다. 비용은 시설에 문의하시면 됩니다.</p>`;
}
function infoHtml(r) {
  const i = r.info || {}, fac = Array.isArray(i.fac_keys) ? i.fac_keys : [];
  const has = SI.some(([k]) => i[k]);
  if (!has) return "";
  const src = [i.src ? `공개 자료 (${esc(i.src)}${i.at ? ` · ${esc(i.at)} 확인` : ""})` : "", fac.length ? `시설 제공 정보${i.fac_at ? ` · ${esc(i.fac_at)} 확인` : ""}` : ""].filter(Boolean).join(", ");
  return `<div class="panel"><h2>자주 묻는 8가지</h2><div class="tbl"><table class="kv">${SI.map(([k, l]) => `<tr><th>${l}</th><td>${i[k] ? esc(i[k]) + (fac.includes(k) ? ` <span class="badge w">시설 제공</span>` : "") : `<span class="muted">시설 문의</span>`}</td></tr>`).join("")}</table></div>
    <p class="muted">${src}. 지금과 다를 수 있고, 특히 보증금 반환과 퇴소 조건은 계약서로 꼭 확인하시길 권해 드립니다.</p></div>`;
}


// 시설 주변(약 3km) 장기요양기관: 주소를 좌표로 바꾼 뒤 가까운 순으로 (추천 아님)
const CARE = [["visit_care", "방문요양", "요양보호사가 집(실버타운 방)으로 와서 식사·목욕·청소 등을 돕습니다"], ["daycare", "주야간보호", "낮 동안 센터에서 돌봄·프로그램을 받고 저녁에 돌아옵니다"], ["visit_nurse", "방문간호", "간호사가 와서 상처·투약·건강 상태를 살핍니다"], ["home", "요양원", "돌봄이 많이 필요해져 옮기셔야 할 때 알아보시는 시설입니다"]];
const km = (a, b, c, d) => { const R = 6371, x = ((c - a) * Math.PI) / 180, y = ((d - b) * Math.PI) / 180; const h = Math.sin(x / 2) ** 2 + Math.cos((a * Math.PI) / 180) * Math.cos((c * Math.PI) / 180) * Math.sin(y / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };
async function nearCare(addr) {
  const g = await Promise.race([geocode(addr), new Promise((r) => setTimeout(() => r(null), 4000))]).catch(() => null);
  if (!g) return null;
  const d = 0.035, since = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10);
  const rows = await sb(`ltc_insts?select=sym,pttn,name,kind,eval_grade,capacity,lat,lng&kind=in.(visit_care,daycare,visit_nurse,home)&lat=gte.${g.lat - d}&lat=lte.${g.lat + d}&lng=gte.${g.lng - d * 1.25}&lng=lte.${g.lng + d * 1.25}&or=(list_seen.is.null,list_seen.gte.${since})&limit=1000`).catch(() => []);
  const out = {};
  for (const [k] of CARE) out[k] = rows.filter((x) => x.kind === k).map((x) => ({ ...x, km: km(g.lat, g.lng, x.lat, x.lng) })).filter((x) => x.km <= 3).sort((a, b) => a.km - b.km);
  return out;
}
function careHtml(r, cd, near) {
  const kmT = (v) => (v < 1 ? `${Math.round(v * 1000 / 50) * 50}m` : `${v.toFixed(1)}km`);
  const lists = near ? CARE.map(([k, nm, about]) => { const xs = near[k] || [];
    return `<h3 style="margin:14px 0 4px;font-size:1rem">${nm} <span class="muted" style="font-weight:400">· 3km 안 ${num(xs.length)}곳</span></h3><p class="muted" style="margin:0 0 6px">${about}</p>
      ${xs.length ? `<div class="tbl"><table><tr><th>기관</th><th class="n">거리</th>${k === "home" || k === "daycare" ? `<th class="n">정원</th>` : ""}<th class="n">평가</th></tr>
      ${xs.slice(0, k === "visit_care" || k === "daycare" ? 5 : 3).map((x) => `<tr><td><a href="/inst/${x.sym}-${x.pttn}">${esc(x.name)}</a></td><td class="n">${kmT(x.km)}</td>${k === "home" || k === "daycare" ? `<td class="n">${num(x.capacity)}</td>` : ""}<td class="n">${x.eval_grade ? esc(x.eval_grade) : "–"}</td></tr>`).join("")}</table></div>` : ""}
      ${cd ? `<p style="margin:4px 0 0"><a href="/?sido=${cd}&kind=${k}">${nm} 더 찾기 ›</a></p>` : ""}`; }).join("") : "";
  return `<div class="panel" id="care"><h2>입주 후 돌봄이 필요해지면</h2>
  <p>실버타운·양로원에 사시다가 몸이 불편해지시면, <a href="/grade">장기요양등급</a>을 받아 아래 같은 <b>장기요양 서비스</b>를 이용하시는 방법이 있습니다. 등급이 있으면 비용의 대부분을 장기요양보험이 냅니다 (집에서 받는 서비스는 보통 15%만 본인부담).</p>
  <ul class="ck"><li>계약 전에 <b>외부 방문요양·방문간호를 받을 수 있는지</b>, 시설 안에 연계 서비스가 있는지 물어보세요.</li>
    <li>돌봄이 많이 필요해지면 <b>퇴소해야 하는 기준</b>(예: 혼자 식사·거동이 어려울 때)이 계약서에 있는지 확인하세요.</li>
    <li>등급 신청은 국민건강보험공단(1577-1000)에 하시고, 판정까지 보통 한 달쯤 걸립니다.</li></ul>
  ${near ? `<p class="muted" style="margin-top:10px">이 시설 주소에서 가까운 순서입니다 (직선거리, 추천이 아님). 평가는 공단 기관평가 A~E입니다.</p>${lists}` : cd ? `<div class="btns"><a class="btn" href="/?sido=${cd}&kind=visit_care">방문요양 찾기</a><a class="btn" href="/?sido=${cd}&kind=daycare">주야간보호 찾기</a><a class="btn" href="/?sido=${cd}&kind=home">요양원 찾기</a></div>` : ""}</div>`;
}

// 계약 전 체크리스트 (/silver/guide) — 인쇄해서 상담 때 들고 갈 수 있게
async function guidePage(res) {
  const G = [
    ["시설·운영자", [
      "노인복지법에 따라 신고된 <b>노인복지주택</b>인지 (케어온길 목록에 있거나, 시·군·구청 노인복지 담당에 물어보기)",
      "운영한 지 몇 년 됐는지, 지금 <b>빈 세대(공실)</b>가 얼마나 되는지, 운영 회사가 어디인지",
      "분양형(2015년 전 허가)이라면 집주인과 운영 회사가 누구인지, 관리비는 누구에게 내는지"]],
    ["보증금", [
      "보증금을 <b>퇴소 후 며칠 안에</b> 돌려주는지 (\"다음 입주자가 들어오면\" 같은 조건이 붙는지)",
      "<b>전액 돌려주는지</b>, 사는 기간에 따라 일부를 떼는지(감가·공제)",
      "운영 회사가 보증금을 못 돌려줄 때를 대비한 <b>보증보험·전세권·근저당</b> 같은 장치가 있는지, 그 내용이 <b>계약서에 적혀 있는지</b>",
      "보증금을 받을 사람(본인·배우자·자녀)을 계약서에 정해 두는지"]],
    ["해지·위약금", [
      "입주 전에 취소하면 계약금을 돌려받는지",
      "살다가 중간에 나가면 위약금이 얼마인지",
      "<b>사망, 큰 병, 요양원·요양병원 입소</b>로 나갈 때 위약금을 면제하거나 줄여 주는지"]],
    ["매달 비용", [
      "생활비·관리비에 <b>무엇이 들어 있고 무엇이 빠졌는지</b> (식사, 청소, 세탁, 전기·수도, 프로그램)",
      "한 달 <b>의무 식사 횟수</b>와 남은 식사를 돌려주는지",
      "비용을 <b>언제, 얼마나 올릴 수 있는지</b>, 미리 알려 주는지",
      "부부 중 한 분만 남게 되면 비용과 방은 어떻게 되는지"]],
    ["건강이 나빠지면", [
      "어느 정도가 되면 <b>퇴소해야 하는지</b> 기준이 계약서·운영규정에 있는지",
      "외부 <b>방문요양·방문간호</b>(장기요양 서비스)를 방에서 받을 수 있는지",
      "간호사가 언제 있는지, 가까운 병원과 응급 때 연락 방법"]],
    ["계약서와 서명", [
      "상담 때 들은 약속(서비스, 비용, 반환 조건)이 <b>계약서에 그대로 적혀 있는지</b>",
      "계약서와 운영규정 <b>사본을 받았는지</b>, 집에 가져가 가족과 함께 읽어 볼 시간을 주는지",
      "체험 입주(며칠 살아 보기)를 할 수 있는지"]],
  ];
  const body = `<style>.ckl{list-style:none;padding:0;margin:0}.ckl li{display:flex;gap:10px;padding:9px 2px;border-bottom:1px solid var(--line)}.ckl input{width:20px;height:20px;flex:none;margin-top:3px;accent-color:#2f6b4f}
  @media print{header,footer,.crumbs,.btns,.noprint{display:none!important}.panel{break-inside:avoid;border:0}body{background:#fff}}</style>
<h1>실버타운 계약 전 체크리스트</h1>
<p>실버타운(노인복지주택)은 보증금이 수천만 원에서 수억 원에 이르고, 계약 조건이 시설마다 많이 다릅니다. 상담 가실 때 이 목록을 <b>인쇄하거나 휴대폰으로 열어</b> 하나씩 물어보시고, 답을 계약서에서 확인해 보세요.</p>
<div class="btns noprint"><button class="btn pri" type="button" onclick="window.print()">🖨 인쇄하기</button><a class="btn" href="/silver#calc">🧮 총비용 계산기</a><a class="btn" href="/silver">실버타운 찾기</a></div>

<div class="panel"><h2>먼저 알아 두실 것</h2><ul>
  <li>실버타운은 노인복지법에 따른 <b>노인복지주택</b>입니다. 만 60세 이상이 입주하고, 배우자는 60세 미만이어도 함께 살 수 있습니다. 부양하는 19세 미만 자녀·손자녀도 함께 살 수 있습니다.</li>
  <li><b>2015년 7월부터는 임대형만</b> 새로 지을 수 있습니다. 그 전에 허가받은 일부 시설은 분양형이라 개인끼리 사고팔기도 합니다. 정부가 인구감소지역에 분양형을 다시 허용하는 방안을 추진했으나, 법 개정 여부는 따로 확인해 보셔야 합니다.</li>
  <li>2024년 5월부터는 <b>주택연금</b>을 받던 분이 노인복지주택으로 옮겨도 연금을 계속 받을 수 있게 바뀌었습니다. 해당 여부는 한국주택금융공사(1688-8114)에 확인하세요.</li>
  <li>한국소비자원에 접수된 실버타운 관련 민원은 <b>보증금 반환 거부·지연</b>과 <b>과한 위약금·계약금 미반환</b>이 각각 3분의 1씩이었습니다. 조사한 임대형 실버타운 17곳 중 14곳은 입주 전 해지 때 위약금을 면제·감면하는 규정이 없었습니다 (2016년 발표).</li></ul></div>

${G.map(([h, items]) => `<div class="panel"><h2>${h}</h2><ul class="ckl">${items.map((t, i) => `<li><input type="checkbox" aria-label="확인"><span>${t}</span></li>`).join("")}</ul></div>`).join("")}

<div class="panel"><h2>문제가 생기면</h2><ul>
  <li>1372 소비자상담센터 (국번 없이 1372) · 한국소비자원 피해구제 신청</li>
  <li>대한법률구조공단 (국번 없이 132) 무료 법률 상담</li>
  <li>시설이 있는 시·군·구청 노인복지 담당 부서 (노인복지주택 신고·지도 감독)</li></ul>
  <p class="muted">계약서에 서명하시기 전에 위 내용이 글로 적혀 있는지 확인하시는 것이 가장 확실한 보호 방법입니다.</p></div>

<div class="panel noprint"><h2>지역별 실버타운·양로원</h2><p>${SIDO_ORDER.map((c) => `<a href="/silver/area/${c}">${esc(SIDO[c][0].replace(/특별자치시|특별자치도|광역시|특별시|통합특별시/, ""))}</a>`).join(" · ")}</p></div>
<p class="muted">참고: 노인복지법 제32조·제33조의2, 한국소비자원 실버타운 소비자 피해 실태 조사(2016), 한국주택금융공사 주택연금 제도 개선(2024). 일반적인 안내이며 법률 자문이 아닙니다. 구체적인 계약은 전문가와 상의하세요. 케어온길은 시설을 소개·추천·알선하지 않습니다.</p>`;
  const ld2 = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [
    { "@type": "Question", name: "실버타운 보증금은 언제 돌려받나요?", acceptedAnswer: { "@type": "Answer", text: "시설마다 다릅니다. 퇴소 후 며칠 안에 돌려주는지, 다음 입주자가 들어와야 돌려주는지, 거주 기간에 따라 공제하는지를 계약서에서 확인하셔야 합니다." } },
    { "@type": "Question", name: "실버타운은 누가 입주할 수 있나요?", acceptedAnswer: { "@type": "Answer", text: "노인복지주택은 만 60세 이상이 입주할 수 있고, 배우자는 60세 미만이어도 함께 살 수 있습니다." } },
    { "@type": "Question", name: "실버타운 입주 후 사망하거나 요양원에 가면 위약금을 내나요?", acceptedAnswer: { "@type": "Answer", text: "위약금 면제·감면 규정이 없는 시설도 있어, 사망·중병·요양시설 입소로 해지할 때의 조건을 계약 전에 꼭 확인하셔야 합니다." } }] };
  return send(res, 200, page({ title: "실버타운 계약 전 체크리스트 — 보증금 반환·위약금·퇴소 조건 | 케어온길",
    desc: "실버타운(노인복지주택) 계약 전에 확인할 것: 보증금 반환 시기와 보장, 중도 해지·사망 시 위약금, 매달 비용에 포함된 것, 건강이 나빠질 때 퇴소 기준. 인쇄해서 상담 때 쓰세요.",
    canonical: "/silver/guide", crumbs: [...crumbs0, { nm: "계약 전 체크리스트", href: "/silver/guide" }], body, ld2 }));
}

async function areaPage(res, cd) {
  const nms = SIDO[cd];
  const rows = await sb(`silver_facilities?select=${COLS}&sido=in.(${encodeURIComponent(nms.map((x) => `"${x}"`).join(","))})&order=name.asc&limit=1000`);
  rows.sort((a, b) => (RANK[a.kind] ?? 9) - (RANK[b.kind] ?? 9) || a.name.localeCompare(b.name, "ko"));
  const nm = nms[0];
  const cnt = (k) => rows.filter((r) => r.kind === k).length;
  const sec = (k) => { const rs = rows.filter((r) => r.kind === k); if (!rs.length) return "";
    return `<div class="panel"><h2>${KIND[k]} ${num(rs.length)}곳</h2><div class="tbl"><table><tr><th>시설</th><th>지역</th><th class="n">${k === "housing" ? "세대" : "정원"}</th>${k === "housing" ? "<th>비용 정보</th>" : ""}</tr>
      ${rs.map((r) => `<tr><td><a href="/silver/${r.id}">${esc(r.name)}</a>${saleType(r) && saleType(r) !== "임대형" ? ` <span class="muted">(${saleType(r)})</span>` : ""}</td><td>${esc(r.sgg || "")}</td><td class="n">${num(r.capacity)}</td>${k === "housing" ? `<td>${r.price_status === "공개" && r.price_deposit ? `보증금 ${esc(r.price_deposit)}` : r.info?.monthly ? "월 비용 공개" : `<span class="muted">문의</span>`}</td>` : ""}</tr>`).join("")}</table></div>
      <p class="muted">${ABOUT[k]}</p></div>`; };
  const others = SIDO_ORDER.filter((c) => c !== cd).map((c) => `<a href="/silver/area/${c}">${esc(SIDO[c][0].replace(/특별자치시|특별자치도|광역시|특별시|통합특별시/, ""))}</a>`).join(" · ");
  const body = `<h1>${esc(nm)} 실버타운·양로원 ${num(rows.length)}곳</h1>
    <p>${esc(nm)}의 실버타운(노인복지주택) ${num(cnt("housing"))}곳, 양로원 ${num(cnt("yangro"))}곳, 노인공동생활가정 ${num(cnt("group"))}곳입니다. 시설 이름을 누르시면 규모·비용·입주 조건을 보실 수 있습니다.</p>
    <div class="btns"><a class="btn pri" href="/silver?sido=${cd}">찾기·비교하기</a><a class="btn" href="/silver#calc">🧮 총비용 계산기</a><a class="btn" href="/?sido=${cd}">요양원·주야간보호 찾기</a></div>
    ${["housing", "yangro", "group"].map(sec).join("")}
    ${CHECK}
    <div class="panel"><h2>다른 시·도</h2><p>${others}</p></div>
    <p class="muted">자료: 보건복지부 노인복지시설 현황(2025년 말 기준)과 공개 자료. 지금과 다를 수 있으니 시설에 확인해 보세요. 케어온길은 시설을 소개·추천·알선하지 않습니다.</p>`;
  return send(res, 200, page({ title: `${nm} 실버타운·양로원 ${rows.length}곳 — 보증금·비용·입주 조건 | 케어온길`,
    desc: `${nm} 실버타운(노인복지주택) ${cnt("housing")}곳, 양로원 ${cnt("yangro")}곳, 노인공동생활가정 ${cnt("group")}곳의 규모·보증금·월 비용·입주 조건을 한눈에 비교해 보세요.`,
    canonical: `/silver/area/${cd}`, crumbs: [...crumbs0, { nm, href: `/silver/area/${cd}` }], body }));
}

async function facPage(res, id) {
  const [r] = await sb(`silver_facilities?select=${COLS}&id=eq.${id}&limit=1`);
  if (!r) return send(res, 404, page({ title: "찾을 수 없는 시설입니다 | 케어온길", desc: "시설 정보를 찾지 못했습니다.", canonical: "/silver", robots: "noindex", crumbs: crumbs0,
    body: `<div class="panel"><h1>시설을 찾지 못했습니다</h1><div class="btns"><a class="btn pri" href="/silver">실버타운·양로원 찾기</a></div></div>` }));
  const cd = sidoCd(r.sido), st = saleType(r), home = site(r.homepage), unit = r.kind === "housing" ? "세대" : "명";
  const nearP = r.addr ? nearCare(r.addr) : Promise.resolve(null);
  const peers = cd ? (await sb(`silver_facilities?select=id,kind,name,sgg,capacity&sido=in.(${encodeURIComponent(SIDO[cd].map((x) => `"${x}"`).join(","))})&kind=eq.${r.kind}&id=neq.${r.id}&order=name.asc&limit=300`).catch(() => [])) : [];
  const near = peers.filter((p) => p.sgg && p.sgg === r.sgg), far = peers.filter((p) => !(p.sgg && p.sgg === r.sgg));
  const list = [...near, ...far].slice(0, 12);
  const care = await nearP;
  const place = [r.sido, r.sgg].filter(Boolean).join(" ");
  const ml = r.addr ? `https://map.kakao.com/?q=${encodeURIComponent(r.addr)}` : null;
  const body = `<h1>${esc(r.name)}</h1>
<p><span class="badge">${KIND[r.kind] || "노인주거복지시설"}</span>${st ? ` <span class="badge w">${st}</span>` : ""} <span class="muted">${esc(place)}</span></p>
<div class="stats">
  <div class="stat"><b>${num(r.capacity)}</b><span>${r.kind === "housing" ? "전체 세대" : "정원"}</span></div>
  <div class="stat"><b>${num(r.current)}</b><span>${r.kind === "housing" ? "입주 세대" : "현원"}</span></div>
  <div class="stat"><b>${num(r.staff)}</b><span>종사자</span></div>
  <div class="stat"><b>${esc(String(r.est_date || "–").slice(0, 4))}</b><span>설치 연도</span></div>
</div>
<div class="btns">${r.tel ? `<a class="btn pri" href="tel:${esc(r.tel)}">📞 ${esc(r.tel)}</a>` : ""}${ml ? `<a class="btn" href="${ml}" target="_blank" rel="noopener">🗺 지도</a>` : ""}${home ? `<a class="btn" href="${esc(home)}" target="_blank" rel="noopener nofollow">홈페이지</a>` : ""}<a class="btn" href="/silver?sido=${cd || ""}&q=${encodeURIComponent(r.name)}">다른 곳과 비교하기</a></div>
<div class="panel"><h2>비용</h2>${priceHtml(r)}${r.kind === "housing" ? `<p><a href="/silver#calc">🧮 견적을 받으셨다면 총비용 계산기로 한 달·몇 년 비용을 계산해 보세요 ›</a></p>` : ""}</div>
${infoHtml(r)}
<div class="panel"><h2>시설 정보</h2><div class="tbl"><table class="kv">
  <tr><th>주소</th><td>${esc(r.addr || "–")}</td></tr>
  <tr><th>전화</th><td>${r.tel ? `<a href="tel:${esc(r.tel)}">${esc(r.tel)}</a>` : "–"}</td></tr>
  <tr><th>${r.kind === "housing" ? "세대 수" : "정원"}</th><td>${num(r.capacity)}${unit} <span class="muted">(${r.kind === "housing" ? "입주" : "현원"} ${num(r.current)}${unit})</span></td></tr>
  ${r.kind === "housing" && (r.units_sale || r.units_rent || r.units_mixed_sale || r.units_mixed_rent) ? `<tr><th>분양·임대</th><td>${[["분양", r.units_sale], ["임대", r.units_rent], ["혼합(분양)", r.units_mixed_sale], ["혼합(임대)", r.units_mixed_rent]].filter(([, v]) => v).map(([k, v]) => `${k} ${num(v)}세대`).join(" · ")}</td></tr>` : ""}
  <tr><th>종사자</th><td>${num(r.staff)}명</td></tr>
  <tr><th>설치일</th><td>${esc(day(r.est_date))}</td></tr>
  <tr><th>운영 주체</th><td>${esc(r.operator || "–")}</td></tr></table></div>
  <p class="muted">${ABOUT[r.kind] || ""}</p></div>
${CHECK}
${careHtml(r, cd, care)}
${list.length ? `<div class="panel"><h2>${esc(r.sido)}의 다른 ${SHORT[r.kind]}</h2><div class="tbl"><table><tr><th>시설</th><th>지역</th><th class="n">${r.kind === "housing" ? "세대" : "정원"}</th></tr>
  ${list.map((p) => `<tr><td><a href="/silver/${p.id}">${esc(p.name)}</a></td><td>${esc(p.sgg || "")}</td><td class="n">${num(p.capacity)}</td></tr>`).join("")}</table></div>
  ${cd ? `<p><a href="/silver/area/${cd}">${esc(r.sido)} 실버타운·양로원 모두 보기 ›</a></p>` : ""}</div>` : ""}
<p class="muted">자료: ${esc(r.src || "보건복지부 노인복지시설 현황")} (2025년 말 기준)${r.info?.src ? `, 공개 자료(${esc(r.info.src)})` : ""}. 지금과 다를 수 있으니 시설에 확인해 보세요. 케어온길은 시설을 소개·추천·알선하지 않습니다.
  <br><a href="/silver?sido=${cd || ""}&q=${encodeURIComponent(r.name)}">이 시설 운영자이신가요? 정보 등록·수정하기 ›</a></p>`;
  const ld2 = { "@context": "https://schema.org", "@type": "LocalBusiness", name: r.name, url: `${SITE}/silver/${r.id}`,
    ...(r.tel ? { telephone: r.tel } : {}), ...(r.addr ? { address: { "@type": "PostalAddress", streetAddress: r.addr, addressRegion: r.sido, addressCountry: "KR" } } : {}) };
  const costTxt = r.kind === "housing" ? (r.price_status === "공개" && r.price_deposit ? `보증금 ${r.price_deposit}` : r.info?.monthly ? `월 비용 ${String(r.info.monthly).slice(0, 40)}` : "비용 문의") : "입소 조건·비용";
  return send(res, 200, page({ title: `${r.name} (${place} ${SHORT[r.kind] || ""}) — 보증금·비용·입주 조건 | 케어온길`,
    desc: `${place} ${r.name} — ${KIND[r.kind] || ""}, ${r.kind === "housing" ? "세대" : "정원"} ${num(r.capacity)}${unit}, ${costTxt}. 계약 전 확인할 것과 같은 지역 시설 비교.`,
    canonical: `/silver/${r.id}`, crumbs: [...crumbs0, ...(cd ? [{ nm: `${r.sido}`, href: `/silver/area/${cd}` }] : []), { nm: r.name, href: `/silver/${r.id}` }], body, ld2 }));
}

export default async function handler(req, res) {
  const q = req.query || {};
  try {
    if (q.guide) return await guidePage(res);
    if (/^\d{1,7}$/.test(String(q.id || ""))) return await facPage(res, q.id);
    if (SIDO[String(q.sido || "")]) return await areaPage(res, String(q.sido));
    res.setHeader("Location", "/silver"); return res.status(302).end();
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).send("일시적인 오류입니다. 잠시 뒤 다시 열어 주세요.");
  }
}
