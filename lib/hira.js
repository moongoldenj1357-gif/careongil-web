// 건강보험심사평가원(HIRA) API — 요양병원 (공공데이터포털 키 DATA_GO_KR_KEY 그대로 사용)
//  병원정보서비스(기본 목록), 의료기관별상세정보서비스(병상·진료과목·간호등급 등), 병원평가정보서비스(적정성 평가)
const KEY = process.env.DATA_GO_KR_KEY ?? "";
const BASE = "https://apis.data.go.kr/B551182";
const scrub = (t) => (KEY ? String(t).split(KEY).join("***").split(encodeURIComponent(KEY)).join("***") : String(t));

// 응답 원문 → { code, msg, total, items }
export function parseH(t) {
  t = String(t || "");
  if (t.trim().startsWith("{")) {
    const j = JSON.parse(t), h = j?.response?.header || {}, b = j?.response?.body || {};
    let it = b.items?.item ?? b.items ?? [];
    if (!Array.isArray(it)) it = it && typeof it === "object" ? [it] : [];
    return { code: String(h.resultCode ?? ""), msg: h.resultMsg ?? "", total: Number(b.totalCount ?? it.length), items: it };
  }
  const items = [...t.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, x]) => Object.fromEntries([...x.matchAll(/<(\w+)>([\s\S]*?)<\/\1>/g)].map(([, k, v]) => [k, v.replace(/&amp;/g, "&").trim()])));
  return { code: t.match(/<resultCode>([^<]*)/)?.[1] ?? t.match(/<returnReasonCode>([^<]*)/)?.[1] ?? "", msg: t.match(/<resultMsg>([^<]*)/)?.[1] ?? t.match(/<returnAuthMsg>([^<]*)/)?.[1] ?? t.match(/<errMsg>([^<]*)/)?.[1] ?? "",
    total: Number(t.match(/<totalCount>(\d+)/)?.[1] ?? items.length), items };
}
export async function hcall(path, params) {
  const u = new URL(`${BASE}/${path}`);
  u.searchParams.set("serviceKey", KEY);
  for (const [k, v] of Object.entries(params)) if (v != null && v !== "") u.searchParams.set(k, String(v));
  const r = await fetch(u, { signal: AbortSignal.timeout(20000) });
  const t = await r.text();
  try { return { http: r.status, ...parseH(t) }; } catch { return { http: r.status, code: "?", msg: scrub(t).slice(0, 200), total: 0, items: [] }; }
}

// 확인용: 각 API를 한 번씩 불러 실제 응답 항목 이름을 봄 (키는 결과에 나오지 않음)
export async function probe() {
  const out = {};
  const one = async (name, path, params) => {
    try { const r = await hcall(path, { numOfRows: 3, pageNo: 1, _type: "json", ...params }); out[name] = { 주소: path, http: r.http, 결과코드: r.code, 메시지: r.msg, 총건수: r.total, 첫항목: r.items[0] ?? null, 항목수: r.items.length }; return r; }
    catch (e) { out[name] = { 주소: path, 오류: scrub(e.message).slice(0, 200) }; return null; }
  };
  let b = await one("기본목록v2", "hospInfoServicev2/getHospBasisList", { clCd: 28 });
  if (!b?.items?.length) b = await one("기본목록v1", "hospInfoService1/getHospBasisList1", { clCd: 28 });
  const yk = b?.items?.[0]?.ykiho;
  if (!yk) return out;
  for (const v of ["2.8", "2.7"]) {
    const ops = ["getEqpInfo", "getDgsbjtInfo", "getNursigGrdInfo", "getDtlInfo", "getSpclDiagInfo", "getTrnsprtInfo"];
    let any = false;
    for (const op of ops) { const r = await one(`상세_${op}${v}`, `MadmDtlInfoService${v}/${op}${v}`, { ykiho: yk }); if (r && r.http === 200 && r.code === "00") any = true; }
    if (any) break;
  }
  for (const p of ["hospAsmInfoService1/getHospAsmInfo1", "hospAsmInfoService/getHospAsmInfo"]) {
    const r = await one(`평가_${p.split("/")[1]}`, p, { ykiho: yk });
    if (r && r.code === "00") break;
  }
  return out;
}

// ───────── 요양병원 수집 ─────────
const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const ymd = (s) => { const d = String(s ?? "").replace(/\D/g, ""); return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : null; };
async function ok(path, params) {
  const r = await hcall(path, { _type: "json", ...params });
  if (r.code !== "00") throw new Error(`${path.split("/")[1]}: ${r.code} ${String(r.msg).slice(0, 80)}`);
  return r;
}
// 심평원 시·도 이름(경남·서울…) → 케어온길 시·도 코드 (광주·전남은 통합 12, 강원 51, 전북 52)
const SIDO_BY_NM = { 서울: "11", 부산: "26", 대구: "27", 인천: "28", 광주: "12", 대전: "30", 울산: "31", 세종: "36", 경기: "41", 강원: "51", 충북: "43", 충남: "44", 전북: "52", 전남: "12", 경북: "47", 경남: "48", 제주: "50" };
const key = (s) => String(s || "").replace(/\s/g, "").replace(/시(?=.+구$)/, "");   // "창원시 의창구" → "창원의창구"
// sgg_names 행 목록으로 맞추개 만들기
export function regionMatcher(names) {
  const by = new Map();
  for (const n of names) { if (!by.has(n.sido_cd)) by.set(n.sido_cd, []); if (n.sgg_cd) by.get(n.sido_cd).push(n); }
  return (sidoNm, sggNm) => {
    const nm = String(sidoNm || "").replace(/\s/g, "");
    const sd = SIDO_BY_NM[nm.slice(0, 2)] ?? Object.entries(SIDO_BY_NM).find(([k]) => nm.startsWith(k))?.[1];
    if (!sd) return { sido_cd: null, sgg_cd: null };
    const list = by.get(sd) || [], k = key(sggNm), city = nm.slice(0, 2);
    let hit = list.find((x) => key(x.sgg_nm) === k)
      || list.find((x) => key(x.sgg_nm) === key(city + sggNm))                         // 통합시·도 안의 "광주 동구" 같은 이름
      || list.find((x) => key(x.sgg_nm).endsWith(k) && key(x.sgg_nm).includes(city))
      || (list.length === 1 ? list[0] : null);                                         // 세종처럼 하나뿐인 곳
    return { sido_cd: sd, sgg_cd: hit ? hit.sgg_cd : null };
  };
}
// 기본 목록 한 쪽 (요양병원 = 종별 28)
export async function hospListPage(page, rows = 300) {
  const r = await ok("hospInfoServicev2/getHospBasisList", { clCd: 28, pageNo: page, numOfRows: rows });
  return { total: r.total, items: r.items };
}
export function hospBasisRow(o, match, today) {
  const { sido_cd, sgg_cd } = match(o.sidoCdNm, o.sgguCdNm);
  const cnt = Object.fromEntries(Object.entries(o).filter(([k]) => /Cnt$/.test(k)).map(([k, v]) => [k, num(v) ?? 0]));
  return {
    ykiho: String(o.ykiho), name: o.yadmNm, cl_cd: String(o.clCd ?? ""), cl_nm: o.clCdNm ?? null,
    sido_cd, sgg_cd, hira_sido: o.sidoCdNm ?? null, hira_sgg: o.sgguCdNm ?? null,
    emd: o.emdongNm ?? null, post_no: o.postNo != null ? String(o.postNo) : null, addr: o.addr ?? null, tel: o.telno ?? null, homepage: o.hospUrl || null,
    est_date: ymd(o.estbDd), dr_cnt: num(o.drTotCnt), staff: cnt,
    lat: num(o.YPos), lng: num(o.XPos), list_seen: today, updated_at: new Date().toISOString(),
  };
}
// 상세: 시설(병상) · 진료과목 · 진료시간·주차 · 교통 · 간호등급 · 적정성 평가 (병원당 6번)
export async function hospDetail(yk) {
  const soft = (p, extra = {}) => ok(p, { ykiho: yk, numOfRows: 100, pageNo: 1, ...extra }).then((r) => r.items).catch((e) => ({ err: e.message }));
  const [eqp, dg, dtl, trn, ng, asm] = await Promise.all([
    soft("MadmDtlInfoService2.8/getEqpInfo2.8"), soft("MadmDtlInfoService2.8/getDgsbjtInfo2.8"), soft("MadmDtlInfoService2.8/getDtlInfo2.8"),
    soft("MadmDtlInfoService2.8/getTrnsprtInfo2.8"), soft("MadmDtlInfoService2.8/getNursigGrdInfo2.8"), soft("hospAsmInfoService1/getHospAsmInfo1"),
  ]);
  if (eqp.err && dg.err && dtl.err) throw new Error(eqp.err);            // 세 가지 다 실패면 다음에 다시
  const e = Array.isArray(eqp) ? eqp[0] || {} : {};
  const psy = ["psydeptClsGnlSbdCnt", "psydeptClsHigSbdCnt", "psydeptOpenGnlSbdCnt", "psydeptOpenHigSbdCnt"].reduce((s, k) => s + (num(e[k]) ?? 0), 0);
  const beds = Array.isArray(eqp) ? { 허가: num(e.permSbdCnt), 일반: num(e.stdSickbdCnt), 상급: num(e.hghrSickbdCnt), 격리: num(e.isnrSbdCnt), 정신과: psy || null, 운영형태: e.orgTyCdNm ?? null } : null;
  const depts = Array.isArray(dg) ? dg.map((x) => ({ 과: x.dgsbjtCdNm, 전문의: num(x.dgsbjtPrSdrCnt) ?? 0 })).filter((x) => x.과) : null;
  const a = Array.isArray(asm) ? asm[0] || {} : null;
  const ev = a ? Object.fromEntries(Object.entries(a).filter(([k]) => /^asmGrd/.test(k))) : null;
  return {
    beds, depts,
    eval: ev, eval_grade: ev?.asmGrd10 != null ? String(ev.asmGrd10) : null,   // asmGrd10 = 요양병원 입원급여 적정성 (확인 중)
    raw: { 시설: Array.isArray(eqp) ? e : eqp, 진료: Array.isArray(dtl) ? dtl[0] || null : dtl, 교통: trn, 간호등급: ng },
    detail_at: new Date().toISOString(), eval_at: Array.isArray(asm) ? new Date().toISOString() : null,
  };
}
