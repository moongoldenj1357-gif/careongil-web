// 케어온길 요양병원 페이지 (검색엔진용, 서버에서 HTML을 바로 만들어 보냄)
//  /hosp            → /api/hosp            요양원과 요양병원의 차이 + 시·도별 요양병원 수
//  /hosp/{hid}      → /api/hosp?id={hid}    병원 한 곳 (hid = 심평원 암호화 기호에서 끝의 '=' 를 뺀 것)
//  자료: ltc_hosps (건강보험심사평가원 병원정보서비스·의료기관별상세정보서비스·병원평가정보서비스). CDN 하루 캐시.
import { sb, sbAll } from "../lib/db.js";
import { esc, num, jo, page, send, regionNames } from "./area.js";

export const config = { maxDuration: 20 };
const SITE = "https://www.careongil.kr";
const hospId = (yk) => String(yk || "").replace(/=+$/, "");
const site = (u) => { const h = String(u || "").replace(/^https?:\/\//i, "").trim(); return /\.[a-z가-힣]{2,}/i.test(h) ? (/^https?:/i.test(u) ? u : "http://" + h) : null; };
const day = (d) => (d ? String(d).slice(0, 10).replace(/-/g, ".") : "–");
const hm = (t) => { const s = String(t || "").replace(/\D/g, ""); return s.length === 4 ? `${s.slice(0, 2)}:${s.slice(2)}` : null; };
const isG = (g) => /^[1-5]$/.test(g || "");
const gTag = (g) => (isG(g) ? `<span class="hg h${g}">${g}등급</span>` : g ? esc(g) : "–");
// 2024년(2주기 6차) 요양병원 입원급여 적정성 평가 등급 기준 (심평원 안내문)
const G_RULE = { 1: "종합점수 85점 이상", 2: "78점 이상 ~ 85점 미만", 3: "71점 이상 ~ 78점 미만", 4: "64점 이상 ~ 71점 미만", 5: "64점 미만" };
const CSS2 = `<style>.hg{display:inline-block;padding:1px 8px;border-radius:6px;font-weight:700;background:#eef0f3;color:#46505a}.hg.h1{background:#2f6b4f;color:#fff}.hg.h2{background:#d8eadf;color:#245a40}.hg.h4{background:#f6e7d6;color:#8a5520}.hg.h5{background:#f5dcd7;color:#a33b2b}
.cmp2{display:grid;grid-template-columns:1fr 1fr;gap:10px}.cmp2>div{background:#fff;border:1px solid var(--line);border-radius:12px;padding:12px 14px}.cmp2 h3{margin:0 0 6px;font-size:1.02rem}.cmp2 ul{margin:0;padding-left:18px}@media(max-width:640px){.cmp2{grid-template-columns:1fr}}</style>`;

const STALE_DAYS = 21;
const gone = (res) => send(res, 404, page({ title: "찾을 수 없는 요양병원입니다 | 케어온길", desc: "요양병원 정보를 찾지 못했습니다.", canonical: "/hosp", robots: "noindex",
  crumbs: [{ nm: "케어온길", href: "/" }, { nm: "요양병원", href: "/hosp" }],
  body: `<div class="panel"><h1>요양병원을 찾지 못했습니다</h1><p>주소가 잘못되었거나 심사평가원 목록에서 빠진 병원일 수 있습니다.</p><div class="btns"><a class="btn pri" href="/?kind=hosp">요양병원 찾기</a></div></div>` }));

// 요양원과 요양병원 차이 (두 페이지에서 함께 씀)
const DIFF = `<div class="cmp2">
  <div><h3>🏥 요양병원</h3><ul>
    <li>의료법에 따른 <b>병원</b>입니다. 의사·간호사가 근무하며 치료와 재활을 합니다.</li>
    <li><b>건강보험</b>이 적용됩니다. 장기요양등급이 없어도 입원할 수 있습니다.</li>
    <li>만성질환, 수술 뒤 회복, 치매·뇌졸중 등으로 <b>의료 처치가 계속 필요한 분</b>께 맞습니다.</li>
    <li>간병비·상급병실료 등은 따로 들 수 있어 입원 전에 꼭 물어보셔야 합니다.</li>
    <li>심사평가원이 <b>적정성 평가(1~5등급, 숫자가 작을수록 우수)</b>를 공개합니다.</li></ul></div>
  <div><h3>🏡 요양원</h3><ul>
    <li>노인복지법에 따른 <b>생활 시설</b>입니다. 요양보호사가 24시간 돌보고, 촉탁의가 정기적으로 방문합니다.</li>
    <li><b>장기요양보험</b>이 적용되어 장기요양등급(주로 1·2등급)이 있어야 입소할 수 있습니다.</li>
    <li>치료보다 <b>일상생활 돌봄</b>이 필요한 분께 맞습니다.</li>
    <li>급여비용의 20%와 식재료비 등 비급여를 냅니다.</li>
    <li>건강보험공단이 <b>기관평가(A~E)</b>를 공개합니다.</li></ul></div></div>`;

async function indexPage(res) {
  const [regs, rows] = await Promise.all([regionNames(), sbAll(`ltc_hosps?select=sido_cd,eval_grade&order=ykiho.asc`, 10000)]);
  const by = new Map();
  for (const r of rows) { const x = by.get(r.sido_cd) || { n: 0, g12: 0 }; x.n++; if (r.eval_grade === "1" || r.eval_grade === "2") x.g12++; by.set(r.sido_cd, x); }
  const tr = regs.filter((s) => by.get(s.cd)).map((s) => { const x = by.get(s.cd); return `<tr><td><a href="/?sido=${s.cd}&kind=hosp">${esc(s.nm)}</a></td><td class="n">${num(x.n)}곳</td><td class="n">${num(x.g12)}곳</td></tr>`; }).join("");
  const body = `${CSS2}<h1>요양병원과 요양원, 무엇이 다른가요?</h1>
    <p>부모님 돌봄을 알아보시면 가장 먼저 헷갈리는 것이 요양병원과 요양원입니다. 이름은 비슷하지만 법도, 보험도, 하는 일도 다릅니다.</p>
    ${DIFF}
    <div class="panel"><h2>어느 쪽이 맞을지 고르는 법</h2><ul class="ck">
      <li>매일 의사 진료나 주사·산소·욕창 처치 같은 <b>의료 처치</b>가 필요하시면 → 요양병원</li>
      <li>병세는 안정되었지만 <b>식사·목욕·화장실 등 일상 도움</b>이 필요하시면 → 요양원 (장기요양등급 필요)</li>
      <li>등급이 아직 없으시면 → 먼저 <a href="/grade">장기요양등급 신청</a>을 하시고, 그동안 의료 처치가 필요하면 요양병원을 알아보시는 분이 많습니다.</li></ul>
      <p class="muted">최종 판단은 담당 의사, 병원 사회복지사, 국민건강보험공단(1577-1000) 상담과 함께 하시길 권해 드립니다.</p></div>
    <div class="panel"><h2>시·도별 요양병원</h2><p class="muted" style="margin:0 0 8px">시·도를 누르시면 지역·거리순으로 찾고 병상·의사 수·적정성 평가를 비교해 보실 수 있습니다.</p>
      <div class="tbl"><table><tr><th>시·도</th><th class="n">요양병원</th><th class="n">적정성 1·2등급</th></tr>${tr}</table></div></div>
    <div class="btns"><a class="btn pri" href="/?kind=hosp">🏥 요양병원 찾기</a><a class="btn" href="/">요양원·주야간보호 찾기</a></div>
    <p class="muted">자료: 건강보험심사평가원 병원정보서비스·병원평가정보서비스(공공데이터포털). 케어온길은 병원을 소개·추천·알선하지 않습니다.</p>`;
  const ld2 = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [
    { "@type": "Question", name: "요양병원과 요양원의 차이는 무엇인가요?", acceptedAnswer: { "@type": "Answer", text: "요양병원은 의료법에 따른 병원으로 의사·간호사가 치료하며 건강보험이 적용됩니다. 요양원은 노인복지법에 따른 생활 시설로 요양보호사가 일상생활을 돌보며 장기요양보험이 적용되어 장기요양등급이 있어야 입소할 수 있습니다." } },
    { "@type": "Question", name: "요양병원은 장기요양등급이 있어야 하나요?", acceptedAnswer: { "@type": "Answer", text: "아니요. 요양병원은 건강보험이 적용되는 병원이라 장기요양등급이 없어도 입원할 수 있습니다." } }] };
  return send(res, 200, page({ title: "요양병원과 요양원 차이 · 전국 요양병원 찾기 | 케어온길", desc: "요양병원(건강보험, 의료 처치)과 요양원(장기요양보험, 일상 돌봄)의 차이와 고르는 법. 전국 요양병원 1,200여 곳의 병상·의사 수·심사평가원 적정성 평가 등급을 지역별로 비교해 보세요.",
    canonical: "/hosp", crumbs: [{ nm: "케어온길", href: "/" }, { nm: "요양병원", href: "/hosp" }], body, ld2 }));
}

export default async function handler(req, res) {
  const id = String(req.query?.id || "").trim();
  try {
    if (!id) return await indexPage(res);
    if (!/^[A-Za-z0-9+/_-]{10,200}$/.test(id)) return gone(res);
    const cand = [id, id + "=", id + "=="].map((x) => `"${x}"`).join(",");
    const [r] = await sb(`ltc_hosps?select=*&ykiho=in.(${encodeURIComponent(cand)})&limit=1`);
    if (!r) return gone(res);
    const [[reg], peers] = await Promise.all([
      sb(`sgg_names?select=sido_nm,sgg_nm&sido_cd=eq.${r.sido_cd}&sgg_cd=eq.${r.sgg_cd}&limit=1`).catch(() => [{}]),
      r.sido_cd && r.sgg_cd ? sb(`ltc_hosps?select=ykiho,name,beds,dr_cnt,eval_grade&sido_cd=eq.${r.sido_cd}&sgg_cd=eq.${r.sgg_cd}&order=name.asc&limit=200`).catch(() => []) : [],
    ]);
    const sidoNm = reg?.sido_nm || r.hira_sido || "", sggNm = reg?.sgg_nm && reg.sgg_nm !== sidoNm ? reg.sgg_nm : "";
    const place = [sidoNm, sggNm].filter(Boolean).join(" ");
    const stale = r.list_seen && (Date.now() - new Date(r.list_seen).getTime()) / 864e5 > STALE_DAYS;
    const b = r.beds || {}, st = r.staff || {}, raw = r.raw || {}, tm = raw.진료 && typeof raw.진료 === "object" && !raw.진료.err ? raw.진료 : {};
    const cnt = (pre) => ["GdrCnt", "IntnCnt", "ResdntCnt", "SdrCnt"].reduce((s, k) => s + (Number(st[pre + k]) || 0), 0);
    const med = cnt("mdept"), sdr = Number(st.mdeptSdrCnt) || 0, orient = cnt("cmdc"), dent = cnt("dety");
    const g = r.eval_grade, home = site(r.homepage);

    // 같은 시·군·구 요양병원과 비교
    const others = peers.filter((p) => p.ykiho !== r.ykiho);
    const bedsOf = (p) => Number(p.beds?.허가) || null;
    const avgBeds = peers.length ? Math.round(peers.map(bedsOf).filter(Boolean).reduce((s, x, _, a) => s + x / a.length, 0)) : null;
    const g12 = peers.filter((p) => p.eval_grade === "1" || p.eval_grade === "2").length;

    const hours = [["월~금", tm.trmtMonStart, tm.trmtMonEnd], ["토요일", tm.trmtSatStart, tm.trmtSatEnd], ["일요일", tm.trmtSunStart, tm.trmtSunEnd]]
      .map(([d, s, e]) => (hm(s) && hm(e) ? `<tr><th>${d}</th><td>${hm(s)} ~ ${hm(e)}</td></tr>` : "")).join("");
    const trn = Array.isArray(raw.교통) ? raw.교통.filter((t) => t.trafNm || t.arivPlc) : [];
    const depts = Array.isArray(r.depts) ? r.depts : [];

    const body = `${CSS2}
<h1>${esc(r.name)}</h1>
<p><span class="badge">요양병원</span> ${raw.시설?.orgTyCdNm ? `<span class="badge w">${esc(raw.시설.orgTyCdNm)}</span> ` : ""}${place ? `<span class="muted">${esc(place)}</span>` : ""}</p>
${stale ? `<div class="panel signal">이 병원은 최근 심사평가원 목록에서 보이지 않습니다. 폐업하거나 이름이 바뀌었을 수 있으니 전화로 확인해 주세요.</div>` : ""}
<div class="stats">
  <div class="stat"><b>${num(b.허가)}</b><span>허가 병상</span></div>
  <div class="stat"><b>${num(r.dr_cnt)}</b><span>의사 (전문의 ${num(sdr)})</span></div>
  <div class="stat"><b>${isG(g) ? `${g}등급` : g ? esc(g) : "–"}</b><span>적정성 평가</span></div>
  <div class="stat"><b>${num(depts.length)}</b><span>진료과목</span></div>
</div>
<div class="btns">${r.tel ? `<a class="btn pri" href="tel:${esc(r.tel)}">📞 ${esc(r.tel)}</a>` : ""}${r.lat && r.lng ? `<a class="btn" href="https://map.kakao.com/link/map/${encodeURIComponent(r.name)},${r.lat},${r.lng}" target="_blank" rel="noopener">🗺 지도</a>` : ""}${home ? `<a class="btn" href="${esc(home)}" target="_blank" rel="noopener nofollow">홈페이지</a>` : ""}<a class="btn" href="/?sido=${r.sido_cd}${r.sgg_cd ? `&sgg=${r.sgg_cd}` : ""}&kind=hosp">${esc(sggNm || sidoNm || "이 지역")} 요양병원 비교</a></div>

<div class="panel"><h2>적정성 평가</h2>
  ${isG(g) ? `<p>건강보험심사평가원의 요양병원 입원급여 적정성 평가에서 <b>${gTag(g)}</b>을 받았습니다 (${G_RULE[g]}). 1~5등급 중 숫자가 작을수록 우수합니다.</p>`
    : g ? `<p>이 병원은 최근 평가에서 <b>${esc(g)}</b>입니다. 휴업 등으로 평가 요건을 채우지 못한 경우입니다.</p>`
    : `<p>공개된 평가 결과가 없습니다. 새로 문을 연 병원이거나 평가 대상 기간에 운영하지 않은 경우일 수 있습니다.</p>`}
  <p class="muted">의사·간호사 1인당 환자 수 같은 인력(구조) 지표와 욕창·일상생활 기능 같은 진료 지표를 함께 평가합니다. 등급은 고르실 때 참고로 보시고, 직접 방문해 보시길 권해 드립니다.</p>
  ${others.length ? `<p class="muted">${esc(sggNm || sidoNm)} 요양병원 ${num(peers.length)}곳 중 1·2등급은 ${num(g12)}곳입니다.</p>` : ""}</div>

<div class="panel"><h2>병상과 인력</h2><div class="tbl"><table class="kv">
  <tr><th>허가 병상</th><td>${num(b.허가)}${avgBeds ? ` <span class="muted">(${esc(sggNm || sidoNm)} 평균 ${num(avgBeds)})</span>` : ""}</td></tr>
  ${b.일반 != null ? `<tr><th>일반 입원실</th><td>${num(b.일반)}병상</td></tr>` : ""}
  ${b.상급 ? `<tr><th>상급 병실(1~3인실 등)</th><td>${num(b.상급)}병상 <span class="muted">· 상급병실료가 따로 듭니다</span></td></tr>` : ""}
  ${b.격리 ? `<tr><th>격리 병실</th><td>${num(b.격리)}병상</td></tr>` : ""}
  ${b.정신과 ? `<tr><th>정신과 병상</th><td>${num(b.정신과)}병상</td></tr>` : ""}
  <tr><th>의사</th><td>의과 ${num(med)}명 (전문의 ${num(sdr)})${orient ? ` · 한의사 ${num(orient)}명` : ""}${dent ? ` · 치과의사 ${num(dent)}명` : ""}</td></tr>
  <tr><th>개설일</th><td>${day(r.est_date)}</td></tr></table></div>
  <p class="muted">간호사 수와 간호등급은 병원에 직접 물어보시면 됩니다. 의사·간호 인력은 적정성 평가에 함께 반영됩니다.</p></div>

${depts.length ? `<div class="panel"><h2>진료과목</h2><p>${depts.map((d) => `${esc(d.과)}${d.전문의 ? ` <span class="muted">(전문의 ${d.전문의})</span>` : ""}`).join(" · ")}</p></div>` : ""}

${hours || tm.parkQty != null || trn.length ? `<div class="panel"><h2>진료 시간 · 찾아가는 길</h2>
  ${hours ? `<div class="tbl"><table class="kv">${hours}${tm.lunchWeek ? `<tr><th>점심시간</th><td>${esc(tm.lunchWeek)}</td></tr>` : ""}</table></div>` : ""}
  ${tm.parkQty != null ? `<p>주차 ${num(tm.parkQty)}대${tm.parkXpnsYn === "Y" ? " (유료)" : tm.parkXpnsYn === "N" ? " (무료)" : ""}</p>` : ""}
  ${trn.length ? `<ul>${trn.slice(0, 5).map((t) => `<li>${esc(t.trafNm || "")} ${esc(t.arivPlc || "")}${t.dist ? ` · ${esc(t.dist)}` : ""}${t.dir ? ` <span class="muted">(${esc(t.dir)})</span>` : ""}</li>`).join("")}</ul>` : ""}
  <p class="muted">외래 진료 시간이며, 입원 환자 면회 시간은 병원마다 달라 따로 물어보셔야 합니다.</p></div>` : ""}

<div class="panel"><h2>전화로 물어볼 것</h2><ul class="ck">
  <li>한 달 비용: 건강보험 본인부담금, <b>간병비</b>(공동 간병인지 1:1인지), 식대, 상급병실료</li>
  <li>간호사 수와 간호등급, 야간에 의사·간호사가 몇 명 있는지</li>
  <li>재활 치료(물리·작업치료) 횟수와 치매 환자 돌봄 방식</li>
  <li>면회 시간과 방법, 응급 시 옮겨 가는 협력 병원</li></ul></div>

<div class="panel"><h2>요양원과는 무엇이 다른가요?</h2>${DIFF}<p><a href="/hosp">자세히 보기 ›</a></p></div>

${others.length ? `<div class="panel"><h2>${esc(sggNm || sidoNm)}의 다른 요양병원</h2><div class="tbl"><table><tr><th>병원</th><th class="n">병상</th><th class="n">의사</th><th class="n">평가</th></tr>
  ${others.slice(0, 15).map((p) => `<tr><td><a href="/hosp/${encodeURIComponent(hospId(p.ykiho))}">${esc(p.name)}</a></td><td class="n">${num(bedsOf(p))}</td><td class="n">${num(p.dr_cnt)}</td><td class="n">${gTag(p.eval_grade)}</td></tr>`).join("")}</table></div>
  ${others.length > 15 ? `<p><a href="/?sido=${r.sido_cd}&sgg=${r.sgg_cd}&kind=hosp">${num(others.length)}곳 모두 보기 ›</a></p>` : ""}</div>` : ""}

<p class="muted">자료: 건강보험심사평가원 병원정보서비스·의료기관별상세정보서비스·병원평가정보서비스(공공데이터포털), ${day(r.detail_at)} 확인. 실제와 다를 수 있으니 병원에 확인해 보세요. 케어온길은 병원을 소개·추천·알선하지 않습니다.</p>`;

    const ld2 = { "@context": "https://schema.org", "@type": "Hospital", name: r.name, url: `${SITE}/hosp/${encodeURIComponent(hospId(r.ykiho))}`,
      ...(r.tel ? { telephone: r.tel } : {}), ...(r.addr ? { address: { "@type": "PostalAddress", streetAddress: r.addr, addressCountry: "KR" } } : {}),
      ...(r.lat && r.lng ? { geo: { "@type": "GeoCoordinates", latitude: r.lat, longitude: r.lng } } : {}),
      ...(depts.length ? { medicalSpecialty: depts.map((d) => d.과).slice(0, 10) } : {}) };
    const desc = `${place} ${r.name} — 허가 병상 ${num(b.허가)}개, 의사 ${num(r.dr_cnt)}명, 심사평가원 적정성 평가 ${isG(g) ? `${g}등급` : "결과 없음"}. 진료과목·진료시간·주차와 같은 지역 요양병원 비교.`;
    return send(res, 200, page({ title: `${r.name} (${place} 요양병원) — 병상·의사·적정성 평가 | 케어온길`, desc,
      canonical: `/hosp/${encodeURIComponent(hospId(r.ykiho))}`, robots: stale ? "noindex" : undefined,
      crumbs: [{ nm: "케어온길", href: "/" }, { nm: "요양병원", href: "/hosp" }, ...(place ? [{ nm: `${place} 요양병원`, href: `/?sido=${r.sido_cd}${r.sgg_cd ? `&sgg=${r.sgg_cd}` : ""}&kind=hosp` }] : []), { nm: r.name, href: `/hosp/${encodeURIComponent(hospId(r.ykiho))}` }],
      body, ld2 }));
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).send("일시적인 오류입니다. 잠시 뒤 다시 열어 주세요.");
  }
}
