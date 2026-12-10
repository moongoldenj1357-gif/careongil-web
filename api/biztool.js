// 케어온길 비즈 · 복지용구사업소 창업 입지 참고 (무료, 검색엔진용 서버 렌더 페이지)
//  /biz/tool          → /api/biztool            시·도별 복지용구사업소 수와 고령 인구 대비 밀도
//  /biz/tool/{sido}   → /api/biztool?sido=41    시·군·구별 비교 (사업소 수·65세 이상 1만 명당·재가기관 수·최근 3년 신규)
//  /biz/tool/compare?r=41-285,41-650 → /api/biztool?cmp=1&r=…  후보 지역 2~3곳 나란히 비교 (무료, 검색 노출 안 함)
//  자료: ltc_insts(공단 장기요양기관, kind=tool·재가 종류), pop_sgg(행안부 주민등록 인구). 하루 캐시.
//  /biz(상품·결제 화면)는 건드리지 않음.
import { sb } from "../lib/db.js";
import { esc, num, page, send, regionNames } from "./area.js";

export const config = { maxDuration: 60 };
const HOME = ["visit_care", "daycare", "visit_bath", "visit_nurse", "short"];
async function all(path, max = 40000) {
  const out = [];
  for (let off = 0; off < max; off += 1000) { const d = await sb(`${path}&limit=1000&offset=${off}`); out.push(...d); if (d.length < 1000) break; }
  return out;
}
const per = (a, b, k = 1e4) => (a != null && b ? Math.round((a / b) * k * 10) / 10 : null);
const crumbs0 = [{ nm: "케어온길 비즈", href: "/biz" }, { nm: "복지용구사업소 창업 참고", href: "/biz/tool" }];
async function latestPop(sido) {
  const [l] = await sb(`pop_sgg?select=ym&order=ym.desc&limit=1`).catch(() => []);
  if (!l) return { ym: null, rows: [] };
  const rows = await all(`pop_sgg?select=sido_cd,sgg_cd,p65,p80_89,p90&ym=eq.${l.ym}${sido ? `&sido_cd=eq.${sido}` : ""}&order=sido_cd.asc,sgg_cd.asc`, 5000).catch(() => []);
  return { ym: l.ym, rows };
}
const ymTxt = (ym) => (ym ? `${String(ym).slice(0, 4)}년 ${+String(ym).replace(/\D/g, "").slice(4, 6)}월` : "최근");

const GUIDE = `<div class="panel"><h2>복지용구사업소, 이렇게 운영됩니다</h2><ul>
  <li><b>시·군·구청에서 장기요양기관(복지용구 제공)으로 지정</b>을 받아야 장기요양보험으로 팔거나 빌려줄 수 있습니다. 지정 신청 처리기간은 30일입니다.</li>
  <li>매출은 등급 어르신 1인당 <b>연 160만 원 한도</b> 안에서 생깁니다. 어르신은 15%(감경 9%·6%, 기초수급 0%)만 내고 나머지는 공단에 청구합니다. 품목별 값은 보건복지부 고시로 정해집니다.</li>
  <li>전동침대·휠체어처럼 <b>의료기기</b>인 품목이 많아 의료기기 판매업·임대업 신고가 함께 필요한 경우가 많고, 대여 품목을 돌려받으면 세척·소독해야 합니다. (정확한 기준은 관할 시·군·구와 보건소에 확인 필요)</li>
  <li>방문요양·주야간보호 이용자가 주요 고객이라, 지역의 <b>재가기관 수</b>가 수요를 가늠하는 단서가 됩니다. 요양원 입소자는 복지용구 급여를 쓸 수 없습니다.</li>
  <li class="signal">본인부담금을 깎아 주거나 금품을 주고 이용자를 소개받는 것은 법으로 금지되어 있습니다. 수급자는 사업소를 스스로 고를 수 있습니다.</li></ul></div>
<div class="panel" id="frc"><h2>복지용구·방문요양 프랜차이즈 비교 (가맹점 수·창업비·정보공개서 핵심)</h2><p>가맹점 수·창업비·정보공개서 핵심을 운영사가 함께 만드는 상권 분석 서비스 <b>좋은목</b>에서 비교해 보실 수 있습니다. 가맹은 지정 요건이 아니니, 직접 지정받을 때와 비용·조건을 꼭 함께 따져 보세요.</p><div class="btns"><a class="btn" href="https://www.goodmok.co.kr/?frc=1&amp;q=%EB%B3%B5%EC%A7%80%EC%9A%A9%EA%B5%AC" target="_blank" rel="noopener">복지용구 프랜차이즈 비교 →</a><a class="btn" href="https://www.goodmok.co.kr/?frc=1&amp;q=%EB%B0%A9%EB%AC%B8%EC%9A%94%EC%96%91" target="_blank" rel="noopener">방문요양 프랜차이즈 비교 →</a></div></div>`;
const FAQ = `<div class="panel" id="faq"><h2>복지용구사업소 창업, 자주 묻는 질문</h2><details><summary>프랜차이즈(가맹)를 해야 복지용구사업소 지정을 받을 수 있나요?</summary><p>아닙니다. 지정은 법령이 정한 시설·인력 기준을 갖추고 시·군·구에 신청해 받는 것이며, 특정 브랜드 가맹은 지정 요건이 아닙니다. 가맹은 브랜드·물류·교육 등을 묶어서 사는 선택지이므로, 가맹을 고민 중이라면 실제 계약서의 비용과 조건을 직접 지정받을 때와 비교해 보세요. 복지용구 프랜차이즈별 가맹점 수와 창업비는 이 화면의 「프랜차이즈 비교」에서 보실 수 있습니다.</p></details><details><summary>복지용구사업소는 몇 평이 필요한가요?</summary><p>보건복지부 사업안내 기준으로 진열·체험 공간 23.1㎡(약 7평) 이상과 사무실, 보관 공간이 필요합니다. 돌려받은 대여 품목을 직접 세정·소독·수선하려면 56.2㎡ 이상이 더 필요하지만, 전문업체에 위탁하면 그 공간 대신 위탁 관련 서류를 냅니다. 면적은 공용 복도 등을 뺀 전용면적으로 보는 경우가 많으니, 계약 전에 건축물대장으로 용도와 면적을 확인하세요.</p></details><details><summary>시설장 자격증이 필요한가요? 인력은 몇 명인가요?</summary><p>시설장(관리책임자) 1명과 사무원이 기준입니다. 복지용구사업소 시설장에게 별도 국가자격증을 요구하지는 않지만, 결격사유·범죄경력 조회 등은 거칩니다. 방문요양 등 다른 재가기관의 시설장·관리책임자와 겸직하는 것은 제한되며, 종사자는 운영자와 근로계약을 맺어야 합니다.</p></details><details><summary>창업 절차는 어떻게 되나요? 얼마나 걸리나요?</summary><p>① 세무서 사업자등록 → ② 보건소에 의료기기 판매(임대)업 신고 → ③ 시·군·구에 재가노인복지시설 설치신고와 장기요양기관 지정신청 → ④ 지정심사위원회 심사(서류와 대면평가) → ⑤ 지정서 수령 후 공단 등록과 급여 제공 순서입니다. 지정 신청 처리기간은 30일이며, 서류 보완에 걸리는 기간은 따로입니다.</p></details><details><summary>복지용구사업소 매출은 어떻게 생기나요?</summary><p>장기요양등급 어르신 1인당 연 160만 원 한도 안에서 복지용구를 사거나 빌리면, 어르신이 15%(감경 9%·6%, 기초생활수급자 0%)를 내고 나머지는 공단에 청구합니다. 품목별 가격은 보건복지부 고시로 정해집니다. 방문요양·주야간보호 이용자가 주요 고객이고, 요양원 입소자는 복지용구 급여를 이용할 수 없습니다.</p></details><details><summary>방문요양센터와 같은 사무실을 써도 되나요?</summary><p>복지용구사업소 사무실은 방문요양 등 다른 재가급여 사무실과 함께 쓸 수 없고, 구획이 분리된 별도 공간이어야 합니다. 어느 정도의 칸막이·구획을 인정하는지는 지자체마다 다를 수 있으니 관할 시·군·구에 먼저 확인하세요.</p></details><details><summary>어느 지역이 창업하기 좋은가요?</summary><p>케어온길은 특정 지역이나 기관을 추천하지 않습니다. 다만 위 표에서 65세 이상 1만 명당 사업소 수, 재가기관 수, 최근 3년 신규 지정을 시·군·구별로 비교해 보실 수 있습니다. 복지용구는 배송형이라 경쟁 범위가 시·군·구 경계를 넘으므로, 후보지 주변 이웃 지역까지 함께 보세요.</p></details><p class="muted">근거: 노인장기요양보험법·시행규칙, 노인복지법 시행규칙 [별표 9], 보건복지부 「2026년 노인보건복지 사업안내」. 세부 기준과 서류는 지자체마다 다를 수 있으니 접수 전에 관할 시·군·구에 확인하세요.</p></div>`;
const FAQ_LD = {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [{"@type": "Question", "name": "프랜차이즈(가맹)를 해야 복지용구사업소 지정을 받을 수 있나요?", "acceptedAnswer": {"@type": "Answer", "text": "아닙니다. 지정은 법령이 정한 시설·인력 기준을 갖추고 시·군·구에 신청해 받는 것이며, 특정 브랜드 가맹은 지정 요건이 아닙니다. 가맹은 브랜드·물류·교육 등을 묶어서 사는 선택지이므로, 가맹을 고민 중이라면 실제 계약서의 비용과 조건을 직접 지정받을 때와 비교해 보세요. 복지용구 프랜차이즈별 가맹점 수와 창업비는 이 화면의 「프랜차이즈 비교」에서 보실 수 있습니다."}}, {"@type": "Question", "name": "복지용구사업소는 몇 평이 필요한가요?", "acceptedAnswer": {"@type": "Answer", "text": "보건복지부 사업안내 기준으로 진열·체험 공간 23.1㎡(약 7평) 이상과 사무실, 보관 공간이 필요합니다. 돌려받은 대여 품목을 직접 세정·소독·수선하려면 56.2㎡ 이상이 더 필요하지만, 전문업체에 위탁하면 그 공간 대신 위탁 관련 서류를 냅니다. 면적은 공용 복도 등을 뺀 전용면적으로 보는 경우가 많으니, 계약 전에 건축물대장으로 용도와 면적을 확인하세요."}}, {"@type": "Question", "name": "시설장 자격증이 필요한가요? 인력은 몇 명인가요?", "acceptedAnswer": {"@type": "Answer", "text": "시설장(관리책임자) 1명과 사무원이 기준입니다. 복지용구사업소 시설장에게 별도 국가자격증을 요구하지는 않지만, 결격사유·범죄경력 조회 등은 거칩니다. 방문요양 등 다른 재가기관의 시설장·관리책임자와 겸직하는 것은 제한되며, 종사자는 운영자와 근로계약을 맺어야 합니다."}}, {"@type": "Question", "name": "창업 절차는 어떻게 되나요? 얼마나 걸리나요?", "acceptedAnswer": {"@type": "Answer", "text": "① 세무서 사업자등록 → ② 보건소에 의료기기 판매(임대)업 신고 → ③ 시·군·구에 재가노인복지시설 설치신고와 장기요양기관 지정신청 → ④ 지정심사위원회 심사(서류와 대면평가) → ⑤ 지정서 수령 후 공단 등록과 급여 제공 순서입니다. 지정 신청 처리기간은 30일이며, 서류 보완에 걸리는 기간은 따로입니다."}}, {"@type": "Question", "name": "복지용구사업소 매출은 어떻게 생기나요?", "acceptedAnswer": {"@type": "Answer", "text": "장기요양등급 어르신 1인당 연 160만 원 한도 안에서 복지용구를 사거나 빌리면, 어르신이 15%(감경 9%·6%, 기초생활수급자 0%)를 내고 나머지는 공단에 청구합니다. 품목별 가격은 보건복지부 고시로 정해집니다. 방문요양·주야간보호 이용자가 주요 고객이고, 요양원 입소자는 복지용구 급여를 이용할 수 없습니다."}}, {"@type": "Question", "name": "방문요양센터와 같은 사무실을 써도 되나요?", "acceptedAnswer": {"@type": "Answer", "text": "복지용구사업소 사무실은 방문요양 등 다른 재가급여 사무실과 함께 쓸 수 없고, 구획이 분리된 별도 공간이어야 합니다. 어느 정도의 칸막이·구획을 인정하는지는 지자체마다 다를 수 있으니 관할 시·군·구에 먼저 확인하세요."}}, {"@type": "Question", "name": "어느 지역이 창업하기 좋은가요?", "acceptedAnswer": {"@type": "Answer", "text": "케어온길은 특정 지역이나 기관을 추천하지 않습니다. 다만 위 표에서 65세 이상 1만 명당 사업소 수, 재가기관 수, 최근 3년 신규 지정을 시·군·구별로 비교해 보실 수 있습니다. 복지용구는 배송형이라 경쟁 범위가 시·군·구 경계를 넘으므로, 후보지 주변 이웃 지역까지 함께 보세요."}}]};
const NOTE = (ym) => `<p class="muted">자료: 국민건강보험공단 장기요양기관 정보(공공데이터포털), 행정안전부 주민등록 인구(${ymTxt(ym)} 말). '65세 이상 1만 명당 사업소'가 낮으면 고령 인구에 비해 사업소가 적고, 높으면 이미 많다는 뜻입니다. 사업소가 적은 곳이 꼭 유리한 것은 아니며(수요·이동 거리·온라인 판매 등), 판단 근거가 아닌 참고 지표입니다. 케어온길은 특정 지역이나 기관을 추천하지 않습니다.</p>`;

async function nationPage(res) {
  const [regs, tools, pop] = await Promise.all([regionNames(), all(`ltc_insts?select=sido_cd&kind=eq.tool&order=sym.asc,pttn.asc`, 10000), latestPop(null)]);
  const tc = tools.reduce((m, r) => ((m[r.sido_cd] = (m[r.sido_cd] || 0) + 1), m), {});
  const valid = new Set(regs.flatMap((s) => s.sggs.map((g) => `${s.cd}-${g.cd}`)));
  const p65 = {};
  for (const p of pop.rows) if (valid.has(`${p.sido_cd}-${p.sgg_cd}`)) p65[p.sido_cd] = (p65[p.sido_cd] || 0) + (p.p65 || 0);
  const totT = Object.values(tc).reduce((a, b) => a + b, 0), tot65 = Object.values(p65).reduce((a, b) => a + b, 0);
  const rows = regs.map((s) => ({ s, n: tc[s.cd] || 0, p: p65[s.cd] || null, d: per(tc[s.cd] || 0, p65[s.cd]) })).filter((x) => x.n || x.p).sort((a, b) => (a.d ?? 99) - (b.d ?? 99));
  const body = `<h1>복지용구사업소 창업, 지역별 경쟁 한눈에 보기</h1>
    <p>전국 장기요양 복지용구사업소는 <b>${num(totT)}곳</b>, 65세 이상 1만 명당 <b>${per(totT, tot65) ?? "–"}곳</b>입니다. 시·도를 누르시면 시·군·구별로 사업소 수, 고령 인구, 재가기관 수를 비교해 보실 수 있습니다.</p>
    <div class="panel"><h2>시·도별 (65세 이상 1만 명당 사업소 적은 순)</h2><div class="tbl"><table><tr><th>시·도</th><th class="n">사업소</th><th class="n">65세 이상</th><th class="n">1만 명당</th></tr>
      ${rows.map((x) => `<tr><td><a href="/biz/tool/${x.s.cd}">${esc(x.s.nm)}</a></td><td class="n">${num(x.n)}</td><td class="n">${num(x.p)}</td><td class="n">${x.d ?? "–"}</td></tr>`).join("")}</table></div></div>
    ${GUIDE}
    ${FAQ}
    <div class="btns"><a class="btn pri" href="/biz/tool/compare">⚖️ 후보 지역 2~3곳 비교하기</a><a class="btn" href="/biz/tool/map">🗺️ 영구임대 단지 주변 사업소 지도</a><a class="btn" href="/biz">케어온길 비즈 (요양원·주야간보호 지역 분석)</a><a class="btn" href="/tool">복지용구 이용 안내 (보호자용)</a></div>
    ${NOTE(pop.ym)}`;
  return send(res, 200, page({ title: "복지용구사업소 창업 지역 분석 — 시·도별 사업소 수·고령 인구 대비 밀도 | 케어온길 비즈",
    desc: `전국 복지용구사업소 ${num(totT)}곳을 시·도·시·군·구별로 65세 이상 인구 대비 밀도, 재가기관 수, 최근 3년 신규 지정과 함께 비교합니다. 복지용구사업소 창업 입지 검토용 무료 참고 자료.`,
    canonical: "/biz/tool", crumbs: crumbs0, body, ld2: FAQ_LD }));
}

// LH 건설임대(국민·영구) 호수 — 저소득 고령층이 많이 사는 곳을 가늠하는 참고값 (SH·지방공사 임대는 빠짐)
const rentals = (sido) => sb(`lh_rental?select=sgg_cd,city,sgg_nm,natl,perm,total&sido_cd=eq.${sido}`).catch(() => []);
const lowRent = (r) => (r ? r.perm || 0 : 0);              // 영구임대 (기초수급·저소득 어르신 비중이 높은 유형)
const natRent = (r) => (r ? r.natl || 0 : 0);              // 국민임대 (참고)
const RENT_NOTE = `<details class="rentwhy"><summary>💡 영구임대 숫자는 왜 넣었나요?</summary>
<p>복지용구는 장기요양등급 어르신이 1년 160만 원 한도 안에서 사거나 빌려 쓰는데, <b>기초생활수급자는 본인부담 0%, 저소득 감경 대상은 6~9%</b>만 냅니다. 그래서 수급자·저소득 어르신이 많은 곳은 전동침대·휠체어 대여 같은 복지용구 이용이 많을 수 있습니다.</p>
<p><b>영구임대 아파트</b>는 기초생활수급자와 저소득 어르신이 많이 사는 공공임대 유형이라, 영구임대 호수는 이런 이용자가 모여 사는 곳을 가늠하는 단서가 됩니다. 한 단지에 모여 있어 배송·회수 동선을 짜기에도 유리합니다.</p>
<p><b>국민임대</b>는 입주 소득 기준이 더 넓고 신도시에 많이 지어져 젊은 가구 비중이 높으므로, 어르신 수요 신호로는 약해 참고로만 보여 드립니다.</p>
<p class="muted">한계: LH 건설임대만 들어 있습니다(2026년 6월 기준). 서울주택도시공사(SH)·지방 도시공사 임대와 매입임대는 빠져 있어, 특히 서울은 실제보다 적게 보입니다. 시·군·구 단위 숫자라 동네별 차이는 알 수 없고, 실제 수급자 수도 아닙니다. 참고 신호로만 봐 주세요.</p></details>`;

async function sidoPage(res, sido) {
  const regs = await regionNames(), S0 = regs.find((s) => s.cd === sido);
  if (!S0) { res.setHeader("Location", "/biz/tool"); return res.status(302).end(); }
  const S = { ...S0, sggs: S0.sggs.filter((g) => !g.old) };   // 옛 시 코드는 아래 '시 전체' 줄로 합침
  const [tools, homes, pop] = await Promise.all([
    all(`ltc_insts?select=sgg_cd,designated&kind=eq.tool&sido_cd=eq.${sido}&order=sym.asc,pttn.asc`, 5000),
    all(`ltc_insts?select=sgg_cd,kind&kind=in.(${HOME.join(",")})&sido_cd=eq.${sido}&order=sym.asc,pttn.asc`, 20000),
    latestPop(sido)]);
  const rent = await rentals(sido);
  const since = new Date(Date.now() - 3 * 365.25 * 864e5).toISOString().slice(0, 10);
  const rows = S.sggs.map((g) => {
    const t = tools.filter((r) => r.sgg_cd === g.cd), h = homes.filter((r) => r.sgg_cd === g.cd), p = pop.rows.find((x) => x.sgg_cd === g.cd);
    const p65 = p?.p65 ?? null, p80 = p ? (p.p80_89 || 0) + (p.p90 || 0) : null;
    return { g, n: t.length, new3: t.filter((r) => r.designated && r.designated >= since).length, home: h.length, vc: h.filter((r) => r.kind === "visit_care").length, dc: h.filter((r) => r.kind === "daycare").length, p65, p80, d: per(t.length, p65), hp: t.length ? Math.round((h.length / t.length) * 10) / 10 : null,
      lr: rent.some((r) => r.sgg_cd === g.cd) ? lowRent(rent.find((r) => r.sgg_cd === g.cd)) : null };
  }).filter((x) => x.n || x.home);
  // 구가 새로 나뉜 시(예: 화성시)는 공단 자료에 옛 시 코드로 남은 기관이 있음 → 그 시를 '전체(구 미분류 포함)' 한 줄로 합쳐 보여 주고, 신호 계산에는 합친 줄만 씀
  const codes = new Set(S.sggs.map((g) => g.cd));
  const orphan = [...new Set([...tools, ...homes].map((r) => r.sgg_cd).filter((c) => c && !codes.has(c)))];
  const merged = [], note = [], usedCity = new Set();
  for (const o of orphan) {
    const cand = S.sggs.filter((g) => g.cd.slice(0, 2) === o.slice(0, 2) && g.cd !== o && /\s/.test(g.nm));
    const city = Object.entries(cand.reduce((m, g) => ((m[g.nm.split(" ")[0]] = (m[g.nm.split(" ")[0]] || 0) + 1), m), {})).sort((a, b) => b[1] - a[1])[0]?.[0];
    const kids = city ? cand.filter((g) => g.nm.startsWith(city + " ")) : [];
    const on = tools.filter((r) => r.sgg_cd === o).length;
    if (kids.length < 2) { if (on) note.push(`지역 코드 ${o}로 등록된 사업소 ${on}곳은 시·군·구를 알 수 없어 표에서 뺐습니다`); continue; }
    const kc = new Set([o, ...kids.map((g) => g.cd)]);
    const t = tools.filter((r) => kc.has(r.sgg_cd)), h = homes.filter((r) => kc.has(r.sgg_cd));
    const ps = pop.rows.filter((x) => kc.has(x.sgg_cd)), p65 = ps.reduce((a, x) => a + (x.p65 || 0), 0) || null;
    rows.forEach((x) => { if (kc.has(x.g.cd)) x.part = true; });
    merged.push({ g: { cd: kids[0].cd, nm: `${city} 전체 (구 미분류 포함)` }, n: t.length, new3: t.filter((r) => r.designated && r.designated >= since).length, home: h.length, p65, d: per(t.length, p65), hp: t.length ? Math.round((h.length / t.length) * 10) / 10 : null, city: true,
      lr: rent.filter((r) => kc.has(r.sgg_cd) || r.city === city).reduce((a, r) => a + lowRent(r), 0) || null });
    usedCity.add(city);
    note.push(`${esc(city)}는 구가 새로 나뉘었지만 공단 자료에 아직 옛 '${esc(city)}' 코드로 등록된 곳이 있어(사업소 ${on}곳), 구별 숫자는 실제보다 적게 보일 수 있습니다. ${esc(city)}는 '전체' 줄로 보시길 권해 드립니다`);
  }
  rows.push(...merged);
  const inSido = (r) => r.sgg_cd && (codes.has(r.sgg_cd) || orphan.includes(r.sgg_cd));
  const T = { n: tools.filter(inSido).length, home: homes.filter(inSido).length, p65: pop.rows.filter((x) => codes.has(x.sgg_cd)).reduce((a, x) => a + (x.p65 || 0), 0), new3: tools.filter((r) => inSido(r) && r.designated && r.designated >= since).length };
  const avgD = per(T.n, T.p65), avgHp = T.n ? Math.round((T.home / T.n) * 10) / 10 : null;
  const big = rows.filter((x) => !x.part && (x.p65 || 0) >= 10000 && x.d != null);
  const k3 = Math.min(3, Math.floor(big.length / 2));
  const low = [...big].sort((a, b) => a.d - b.d).slice(0, k3), high = [...big].sort((a, b) => b.d - a.d).slice(0, k3);
  rows.sort((a, b) => (a.d ?? 999) - (b.d ?? 999));
  const nm = (x) => esc(x.g.nm);
  const body = `<h1>${esc(S.nm)} 복지용구사업소 창업 참고 — 시·군·구별 비교</h1>
    <div class="stats">
      <div class="stat"><b>${num(T.n)}곳</b><span>복지용구사업소</span></div>
      <div class="stat"><b>${avgD ?? "–"}곳</b><span>65세 이상 1만 명당</span></div>
      <div class="stat"><b>${num(T.home)}곳</b><span>재가기관 (방문요양·주야간보호 등)</span></div>
      <div class="stat"><b>${num(T.new3)}곳</b><span>최근 3년 새로 지정된 사업소</span></div></div>
    ${low.length ? `<div class="panel"><h2>참고 신호</h2><p>65세 이상 인구 1만 명 이상인 시·군·구 가운데, 고령 인구에 비해 사업소가 <b>적은 곳</b>은 ${low.map((x) => `${nm(x)}(${x.d}곳)`).join(", ")}, <b>많은 곳</b>은 ${high.map((x) => `${nm(x)}(${x.d}곳)`).join(", ")}입니다. 시·도 평균은 ${avgD}곳입니다.</p>
      <p class="muted">사업소가 적은 곳은 경쟁이 덜할 수 있지만, 이웃 시·군·구 사업소가 배송·대여로 이미 맡고 있을 수 있습니다. '재가기관 ÷ 사업소'가 높을수록 사업소 하나가 맡을 수 있는 재가 이용자가 많다는 뜻으로 볼 수 있습니다 (시·도 평균 ${avgHp ?? "–"}).</p></div>` : ""}
    <div class="panel"><h2>시·군·구별 (65세 이상 1만 명당 사업소 적은 순)</h2><div class="tbl"><table>
      <tr><th>시·군·구</th><th class="n">사업소</th><th class="n">신규(3년)</th><th class="n">65세 이상</th><th class="n">1만 명당</th><th class="n">재가기관</th><th class="n">재가÷사업소</th><th class="n">영구임대<br><small>LH 호수</small></th></tr>
      ${rows.map((x) => `<tr${x.city ? ' style="background:#fbf3e6"' : ""}><td>${nm(x)}${x.part ? " <span class=\"muted\">※</span>" : ""} ${x.city ? "" : `<a class="muted" href="/tool/${sido}/${x.g.cd}" title="사업소 목록">목록</a>`}</td><td class="n">${num(x.n)}</td><td class="n">${num(x.new3)}</td><td class="n">${num(x.p65)}</td><td class="n">${x.d ?? "–"}</td><td class="n">${num(x.home)}</td><td class="n">${x.hp ?? "–"}</td><td class="n">${x.lr == null ? "–" : num(x.lr)}</td></tr>`).join("")}
      <tr><th>${esc(S.nm)} 전체</th><th class="n">${num(T.n)}</th><th class="n">${num(T.new3)}</th><th class="n">${num(T.p65)}</th><th class="n">${avgD ?? "–"}</th><th class="n">${num(T.home)}</th><th class="n">${avgHp ?? "–"}</th><th class="n">${num(rent.filter((r) => !r.sgg_nm).reduce((a, r) => a + lowRent(r), 0) || null)}</th></tr></table></div>
      ${note.length ? `<p class="signal">※ ${note.join(". ")}.</p>` : ""}
      ${RENT_NOTE}<p class="muted">${(() => { const left = rent.filter((r) => r.sgg_nm && !r.sgg_cd && !usedCity.has(r.city) && lowRent(r)); return left.length ? `영구임대: LH 자료의 지역 이름이 지금 시·군·구와 맞지 않아(구 개편 등) 표에 넣지 못한 곳 — ${left.map((r) => `${esc(r.sgg_nm)} ${num(lowRent(r))}호`).join(", ")}.` : ""; })()}</p>
      <p class="muted">재가기관 = 방문요양·주야간보호·방문목욕·방문간호·단기보호 기관 수. '목록'을 누르시면 그 지역 복지용구사업소의 이름·주소·전화를 보실 수 있습니다.</p></div>
    ${GUIDE}
    <div class="panel"><h2>다른 시·도</h2><p>${regs.filter((s) => s.cd !== sido).map((s) => `<a href="/biz/tool/${s.cd}">${esc(s.nm)}</a>`).join(" · ")}</p></div>
    <div class="btns"><a class="btn pri" href="/biz/tool/compare?r=${rows.filter((x) => !x.city && x.n != null && x.g.cd).slice(0, 2).map((x) => `${sido}-${x.g.cd}`).join(",")}">⚖️ 후보 지역 2~3곳 비교하기</a><a class="btn" href="/biz/tool/map?sido=${sido}">🗺️ 영구임대 단지 주변 사업소 지도</a><a class="btn" href="/biz?sido=${sido}">${esc(S.nm)} 요양원·주야간보호 지역 요약</a><a class="btn" href="/biz/tool">전국 비교</a></div>
    ${NOTE(pop.ym)}`;
  return send(res, 200, page({ title: `${S.nm} 복지용구사업소 창업 지역 분석 — 시·군·구별 사업소 수·고령 인구 대비 | 케어온길 비즈`,
    desc: `${S.nm} 복지용구사업소 ${num(T.n)}곳의 시·군·구별 분포. 65세 이상 1만 명당 사업소 수, 재가기관 수, 최근 3년 신규 지정을 비교한 창업 입지 참고 자료.`,
    canonical: `/biz/tool/${sido}`, crumbs: [...crumbs0, { nm: S.nm, href: `/biz/tool/${sido}` }], body }));
}

// ───────── 후보 지역 2~3곳 비교 ─────────
const KNM = { visit_care: "방문요양", daycare: "주야간보호", visit_bath: "방문목욕", visit_nurse: "방문간호", short: "단기보호" };
async function regionData(regs, sido, sgg) {
  const S0 = regs.find((s) => s.cd === sido), S = S0 && { ...S0, sggs: S0.sggs.filter((g) => !g.old) }, G = S?.sggs.find((g) => g.cd === sgg);
  if (!S || !G) return null;
  const since = new Date(Date.now() - 3 * 365.25 * 864e5).toISOString().slice(0, 10), old5 = new Date(Date.now() - 5 * 365.25 * 864e5).toISOString().slice(0, 10);
  const [tools, homes, pop, sidoTools, rent] = await Promise.all([
    all(`ltc_insts?select=designated&kind=eq.tool&sido_cd=eq.${sido}&sgg_cd=eq.${sgg}&order=sym.asc,pttn.asc`, 3000),
    all(`ltc_insts?select=kind,capacity,now_m,now_f&kind=in.(${HOME.join(",")})&sido_cd=eq.${sido}&sgg_cd=eq.${sgg}&order=sym.asc,pttn.asc`, 5000),
    latestPop(sido), sb(`ltc_insts?select=sgg_cd&kind=eq.tool&sido_cd=eq.${sido}&limit=5000`).catch(() => []), rentals(sido)]);
  const p = pop.rows.find((x) => x.sgg_cd === sgg) || {};
  const sido65 = pop.rows.filter((x) => S.sggs.some((g) => g.cd === x.sgg_cd)).reduce((a, x) => a + (x.p65 || 0), 0);
  const byK = Object.fromEntries(HOME.map((k) => [k, homes.filter((h) => h.kind === k).length]));
  const dc = homes.filter((h) => h.kind === "daycare");
  const dcNow = dc.reduce((a, h) => a + (h.now_m || 0) + (h.now_f || 0), 0), dcCap = dc.reduce((a, h) => a + (h.capacity || 0), 0);
  const orphan = sidoTools.some((r) => r.sgg_cd && !S.sggs.some((g) => g.cd === r.sgg_cd)) && /\s/.test(G.nm)
    && sidoTools.some((r) => r.sgg_cd && r.sgg_cd.slice(0, 2) === sgg.slice(0, 2) && !S.sggs.some((g) => g.cd === r.sgg_cd));
  const n = tools.length, p65 = p.p65 ?? null, p80 = p.p65 != null ? (p.p80_89 || 0) + (p.p90 || 0) : null;
  return { sido, sgg, nm: `${S.nm} ${G.nm}`, short: G.nm, n, new3: tools.filter((r) => r.designated && r.designated >= since).length,
    old5: tools.filter((r) => r.designated && r.designated < old5).length, p65, p80, d: per(n, p65), sidoD: per(sidoTools.length, sido65),
    home: homes.length, byK, hp: n ? Math.round((homes.length / n) * 10) / 10 : null, dcNow, dcCap, perNow: n ? Math.round((dcNow / n) * 10) / 10 : null, orphan, ym: pop.ym,
    lr: rent.some((r) => r.sgg_cd === sgg) ? lowRent(rent.find((r) => r.sgg_cd === sgg)) : null,
    nr: rent.some((r) => r.sgg_cd === sgg) ? natRent(rent.find((r) => r.sgg_cd === sgg)) : null,
    lrCity: !rent.some((r) => r.sgg_cd === sgg) && /\s/.test(G.nm) ? rent.find((r) => r.city === G.nm.split(" ")[0]) || null : null };
}
async function comparePage(res, q) {
  const regs = await regionNames();
  const picks = String(q.r || "").split(",").map((x) => x.trim()).filter((x) => /^\d{2}-\d{3}$/.test(x)).slice(0, 3);
  const data = (await Promise.all(picks.map((x) => regionData(regs, ...x.split("-"))))).filter(Boolean);
  const opts = (sel) => `<option value="">시·군·구 선택</option>` + regs.map((s) => `<optgroup label="${esc(s.nm)}">${s.sggs.filter((g) => !g.old).map((g) => `<option value="${s.cd}-${g.cd}"${sel === `${s.cd}-${g.cd}` ? " selected" : ""}>${esc(s.nm.replace(/특별자치시|특별자치도|광역시|특별시|통합특별시/, ""))} ${esc(g.nm)}</option>`).join("")}</optgroup>`).join("");
  const form = `<form class="panel noprint" method="get" action="/biz/tool/compare" onsubmit="var v=[...this.querySelectorAll('select')].map(s=>s.value).filter(Boolean);location.href='/biz/tool/compare?r='+v.join(',');return false">
    <h2 style="margin-top:0">비교할 지역 고르기 (2~3곳)</h2>
    <div style="display:grid;gap:8px">${[0, 1, 2].map((i) => `<select style="padding:9px;border:1px solid var(--line);border-radius:8px;font-size:1rem">${opts(picks[i])}</select>`).join("")}</div>
    <p style="margin:10px 0 0"><button class="btn pri" type="submit">비교하기</button></p></form>`;
  let body;
  if (data.length < 2) {
    body = `<h1>복지용구사업소 후보 지역 비교</h1><p>창업을 생각하시는 시·군·구를 2~3곳 고르시면 사업소 수, 고령 인구 대비 밀도, 주요 고객인 재가기관 규모를 나란히 비교해 드립니다. 무료입니다.</p>${form}${GUIDE}${NOTE(null)}`;
  } else {
    const best = (f, low) => { const v = data.map(f).filter((x) => x != null); if (v.length < 2) return () => ""; const t = low ? Math.min(...v) : Math.max(...v); return (x) => (x === t ? ' style="background:#e8f3ec;font-weight:800"' : ""); };
    const row = (label, f, fmt, hl, sub = "") => { const h = hl ? best(f, hl === "low") : () => ""; return `<tr><th>${label}${sub ? `<small style="display:block;font-weight:400;color:var(--sub)">${sub}</small>` : ""}</th>${data.map((x) => `<td class="n"${h(f(x))}>${fmt(f(x), x)}</td>`).join("")}</tr>`; };
    const N = (v) => (v == null ? "–" : num(v)), D = (v) => (v == null ? "–" : String(v));
    const table = `<div class="tbl"><table><tr><th></th>${data.map((x) => `<th class="n">${esc(x.nm)}</th>`).join("")}</tr>
      <tr><td colspan="${data.length + 1}" style="background:var(--main-soft,#eef5f0);font-weight:800">경쟁 (복지용구사업소)</td></tr>
      ${row("사업소 수", (x) => x.n, N, "low")}
      ${row("65세 이상 1만 명당 사업소", (x) => x.d, (v, x) => `${D(v)}곳 <small class="muted">(시·도 ${D(x.sidoD)})</small>`, "low", "낮을수록 고령 인구에 비해 사업소가 적음")}
      ${row("최근 3년 새로 지정", (x) => x.new3, N, null, "새 사업소가 계속 들어오는지")}
      ${row("5년 넘게 운영 중", (x) => x.old5, N, null, "자리 잡은 기존 사업소")}
      <tr><td colspan="${data.length + 1}" style="background:var(--main-soft,#eef5f0);font-weight:800">수요 (고령 인구·재가 이용자)</td></tr>
      ${row("65세 이상 인구", (x) => x.p65, N, "high")}
      ${row("80세 이상 인구", (x) => x.p80, N, "high")}
      ${row("재가기관 수", (x) => x.home, N, "high", "방문요양·주야간보호·방문목욕·방문간호·단기보호")}
      ${HOME.map((k) => row(`　${KNM[k]}`, (x) => x.byK[k], N, null)).join("")}
      ${row("주야간보호 이용자 (현원)", (x) => x.dcNow, (v, x) => `${N(v)}명 <small class="muted">/ 정원 ${N(x.dcCap)}</small>`, "high")}
      ${row("영구임대", (x) => x.lr, (v, x) => (v == null ? (x.lrCity ? `<small class="muted">${esc(x.lrCity.city)} 전체 ${N(lowRent(x.lrCity))}</small>` : "–") : `${N(v)}호`), "high", "LH · 기초수급·저소득 어르신이 많이 사는 공공임대 (아래 설명 참고)")}
      ${row("국민임대 (참고)", (x) => x.nr, (v, x) => (v == null ? (x.lrCity ? `<small class="muted">${esc(x.lrCity.city)} 전체 ${N(natRent(x.lrCity))}</small>` : "–") : `${N(v)}호`), null, "젊은 가구 비중이 높아 어르신 수요 신호로는 약함")}
      <tr><td colspan="${data.length + 1}" style="background:var(--main-soft,#eef5f0);font-weight:800">사업소 하나가 맡을 수 있는 규모</td></tr>
      ${row("재가기관 ÷ 사업소", (x) => x.hp, D, "high", "높을수록 사업소 하나당 연계할 재가기관이 많음")}
      ${row("주야간 이용자 ÷ 사업소", (x) => x.perNow, D, "high")}
      </table></div>`;
    const lines = data.map((x) => {
      const dTxt = x.d == null ? "" : x.sidoD && x.d < x.sidoD * 0.8 ? "고령 인구에 비해 사업소가 시·도 평균보다 <b>적은 편</b>" : x.sidoD && x.d > x.sidoD * 1.2 ? "고령 인구에 비해 사업소가 시·도 평균보다 <b>많은 편</b>" : "사업소 밀도가 시·도 평균과 <b>비슷한 편</b>";
      return `<li><b>${esc(x.nm)}</b>: ${dTxt}이고, 최근 3년 새 사업소 ${num(x.new3)}곳 · 재가기관 ${num(x.home)}곳입니다.${x.orphan ? ' <span class="muted">(구가 새로 나뉜 지역이라 옛 시 코드로 등록된 사업소가 빠져 있을 수 있습니다)</span>' : ""} <a href="/tool/${x.sido}/${x.sgg}">사업소 목록 ›</a></li>`;
    }).join("");
    body = `<style>@media print{header,footer,.crumbs,.noprint,.btns{display:none!important}}</style>
      <h1>복지용구사업소 후보 지역 비교 — ${data.map((x) => esc(x.short)).join(" · ")}</h1>
      <div class="panel"><h2>한눈에</h2><ul>${lines}</ul>
        <p class="muted">초록 칸은 해당 줄에서 가장 유리해 보이는 값(경쟁은 적을수록, 수요는 많을수록)입니다. 참고 표시일 뿐 판단 근거가 아닙니다.</p></div>
      <div class="panel"><h2>비교표</h2>${table}</div>
      <div class="btns noprint"><button class="btn pri" type="button" onclick="window.print()">🖨 인쇄·PDF 저장</button><button class="btn" type="button" onclick="navigator.clipboard&&navigator.clipboard.writeText(location.href).then(()=>this.textContent='✓ 링크를 복사했습니다')">🔗 이 비교 링크 복사</button></div>
      ${form}
      <div class="panel"><h2>숫자만으로는 알 수 없는 것</h2><ul class="ck">
        <li>이웃 시·군·구 사업소가 배송·대여로 이미 맡고 있는지 (복지용구는 지역을 넘어 배송하는 경우가 많습니다)</li>
        <li>사무실·창고 임대료와 대여 품목 세척·소독 공간</li>
        <li>지역 방문요양·주야간보호 기관, 병원 사회복지팀과의 관계 (단, 금품 제공·본인부담 할인으로 이용자를 소개받는 것은 금지)</li>
        <li>관할 시·군·구의 지정 절차와 의료기기 판매·임대업 신고 기준</li></ul></div>
      ${RENT_NOTE}
      ${GUIDE}${NOTE(data[0].ym)}`;
  }
  return send(res, 200, page({ title: `복지용구사업소 후보 지역 비교${data.length >= 2 ? ` — ${data.map((x) => x.short).join(" · ")}` : ""} | 케어온길 비즈`,
    desc: "복지용구사업소 창업 후보 시·군·구 2~3곳의 사업소 수, 고령 인구 대비 밀도, 재가기관 규모를 나란히 비교합니다. 무료.",
    canonical: "/biz/tool/compare", robots: data.length ? "noindex" : undefined, crumbs: [...crumbs0, { nm: "후보 지역 비교", href: "/biz/tool/compare" }], body }));
}

export default async function handler(req, res) {
  const sido = String(req.query?.sido || "");
  try { if (req.query?.cmp) return await comparePage(res, req.query); return /^\d{2}$/.test(sido) ? await sidoPage(res, sido) : await nationPage(res); }
  catch (e) { res.setHeader("Cache-Control", "no-store"); return res.status(500).send("일시적인 오류입니다. 잠시 뒤 다시 열어 주세요."); }
}
