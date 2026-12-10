// 행정안전부 「대한민국 공공서비스(혜택) 정보」(보조금24) — 노인·돌봄·장기요양 관련만 골라 저장
//  serviceList(목록) · supportConditions(지원 조건: 나이·소득 등)  — 공공데이터포털 키 DATA_GO_KR_KEY 그대로 사용
import { sb, sbAll } from "./db.js";

const KEY = process.env.DATA_GO_KR_KEY ?? "";
const BASE = "https://api.odcloud.kr/api/gov24/v3";
const scrub = (t) => (KEY ? String(t).split(KEY).join("***").split(encodeURIComponent(KEY)).join("***") : String(t));
export const PER = 1000;

export async function gcall(path, page, perPage = PER) {
  const u = new URL(`${BASE}/${path}`);
  u.searchParams.set("page", page); u.searchParams.set("perPage", perPage); u.searchParams.set("returnType", "JSON");
  u.searchParams.set("serviceKey", KEY);
  const r = await fetch(u, { signal: AbortSignal.timeout(25000) });
  const t = await r.text();
  let j; try { j = JSON.parse(t); } catch { return { http: r.status, err: scrub(t).slice(0, 300), data: [], total: 0 }; }
  return { http: r.status, total: Number(j.totalCount ?? j.matchCount ?? 0), data: Array.isArray(j.data) ? j.data : [], err: j.data ? "" : scrub(JSON.stringify(j)).slice(0, 300) };
}

// 가족(어르신)용 / 운영자용 판별
const SENIOR = /노인|어르신|장기요양|치매|요양|돌봄|독거|경로|고령|65세|기초연금|보청기|틀니|임플란트|노인맞춤|응급안전|방문건강|간병|재가|실버|효도|장수|안부/;
const OPERATOR = /장기요양기관|노인복지시설|노인요양시설|요양시설|재가노인|요양보호사|사회복지시설|사회복지법인|주야간보호|방문요양|사회복지종사자|시설 종사자|기능보강/;
const NOT_SENIOR = /아동|영유아|청소년|임신|출산|산모|신생아|어린이집|학생|대학생|청년(?!.*노인)|군인|병사/;

const pick = (o, ...ks) => { for (const k of ks) if (o[k] != null && String(o[k]).trim() !== "") return String(o[k]).trim(); return ""; };

export function tagOf(r) {
  const txt = [r.서비스명, r.서비스목적요약, r.지원대상, r.선정기준, r.지원내용, r.서비스분야].join(" ");
  const tags = [];
  if (OPERATOR.test(txt)) tags.push("op");
  if (SENIOR.test(txt) && !(NOT_SENIOR.test(r.서비스명 || "") && !/노인|어르신/.test(r.서비스명 || ""))) tags.push("senior");
  if (/치매/.test(txt)) tags.push("dementia");
  if (/장기요양/.test(txt)) tags.push("ltc");
  if (/퇴원|병원.{0,6}연계|방문진료|재택의료/.test(txt)) tags.push("discharge");
  if (/독거|홀로|혼자/.test(txt)) tags.push("alone");
  if (/돌봄|요양|간병|방문/.test(txt)) tags.push("care");
  if (/의료비|진료비|검진|보청기|틀니|임플란트|안경|수술/.test(txt)) tags.push("medical");
  if (/주거|집수리|주택|난방|에너지/.test(txt)) tags.push("housing");
  if (/급식|도시락|식사|반찬/.test(txt)) tags.push("meal");
  if (/일자리|취업|사회활동/.test(txt)) tags.push("job");
  return tags;
}

// 소관기관명 → 시도·시군구 코드 (중앙부처·공공기관은 전국 = null)
export function regionOf(org, match) {
  const t = String(org || "").trim().split(/\s+/);
  if (!match || !/(특별시|광역시|특별자치시|특별자치도|도)$/.test(t[0] || "")) return { sido_cd: null, sgg_cd: null };
  const m = match(t[0], t.slice(1).join(" "));
  return { sido_cd: m.sido_cd, sgg_cd: t.length > 1 ? m.sgg_cd : null };
}

export function rowOf(r, match) {
  return {
    ...regionOf(pick(r, "소관기관명"), match),
    id: pick(r, "서비스ID"), name: pick(r, "서비스명"), summary: pick(r, "서비스목적요약"),
    org: pick(r, "소관기관명"), org_code: pick(r, "소관기관코드"), org_type: pick(r, "소관기관유형"),
    dept: pick(r, "부서명"), field: pick(r, "서비스분야"), user_type: pick(r, "사용자구분"), support_type: pick(r, "지원유형"),
    target: pick(r, "지원대상"), criteria: pick(r, "선정기준"), content: pick(r, "지원내용"), how: pick(r, "신청방법"),
    deadline: pick(r, "신청기한"), url: pick(r, "상세조회URL"), phone: pick(r, "전화문의"), recv: pick(r, "접수기관"),
    views: Number(pick(r, "조회수") || 0), src_updated: pick(r, "수정일시"), tags: tagOf(r), updated_at: new Date().toISOString(),
  };
}

// 목록 한 쪽 → 관련된 것만 저장
export async function saveListPage(page, match) {
  const g = await gcall("serviceList", page);
  if (g.err) return { page, 오류: g.err, http: g.http };
  const rows = g.data.map((r) => rowOf(r, match)).filter((x) => x.id && x.tags.some((t) => t === "senior" || t === "op"));
  for (let i = 0; i < rows.length; i += 300) await sb("gov_benefits?on_conflict=id", { method: "POST", body: rows.slice(i, i + 300), prefer: "resolution=merge-duplicates,return=minimal" });
  return { page, 받은: g.data.length, 저장: rows.length, 전체: g.total, 쪽수: Math.ceil(g.total / PER), 항목예: Object.keys(g.data[0] || {}) };
}

// 지원 조건 한 쪽 → 저장해 둔 서비스만 조건(cond) 붙이기
export async function saveCondPage(page, ids) {
  const g = await gcall("supportConditions", page);
  if (g.err) return { page, 오류: g.err, http: g.http };
  const rows = g.data.filter((c) => ids.has(String(c.서비스ID))).map((c) => {
    const { 서비스ID, 서비스명, ...rest } = c;
    const cond = Object.fromEntries(Object.entries(rest).filter(([, v]) => v != null && v !== "" && v !== "N"));
    return { id: String(서비스ID), cond };
  });
  for (const r of rows) await sb(`gov_benefits?id=eq.${encodeURIComponent(r.id)}`, { method: "PATCH", body: { cond: r.cond }, prefer: "return=minimal" });
  return { page, 받은: g.data.length, 조건저장: rows.length, 전체: g.total, 쪽수: Math.ceil(g.total / PER), 항목예: Object.keys(g.data[0] || {}).slice(0, 40) };
}

export const allIds = async () => new Set((await sbAll("gov_benefits?select=id")).map((r) => r.id));
