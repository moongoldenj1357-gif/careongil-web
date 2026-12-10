// 공공 돌봄 지원(보조금24 중 노인·돌봄·장기요양 관련) 찾기
//  GET /api/benefit?sido=11&sgg=680&tag=senior|op&q=검색어&stat=1
//   - 전국(중앙부처·공공기관) + 해당 시도 전체 + 해당 시군구 것을 함께 돌려줌
import { sb, sbAll } from "../lib/db.js";
import { limited } from "../lib/ratelimit.js";

const COLS = "id,name,summary,org,city,org_type,field,support_type,target,criteria,content,how,deadline,url,phone,recv,views,tags,cond,sido_cd,sgg_cd,src_updated";
const ok = (s, re) => s == null || re.test(String(s));

export default async function handler(req, res) {
  const q = req.query || {};
  if (await limited(req, res, "benefit", 120)) return;
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  try {
    if (q.stat === "1") {
      const all = await sbAll("gov_benefits?select=sido_cd,sgg_cd,tags,cond");
      const by = { 전체: all.length, 전국: 0, 시도만: 0, 시군구: 0, 조건있음: 0, 태그: {} };
      for (const r of all) {
        if (!r.sido_cd) by.전국++; else if (r.sido_cd === "00") by.지역미상 = (by.지역미상 || 0) + 1; else if (!r.sgg_cd) by.시도만++; else by.시군구++;
        if (r.cond && Object.keys(r.cond).length) by.조건있음++;
        for (const t of r.tags || []) by.태그[t] = (by.태그[t] || 0) + 1;
      }
      return res.status(200).json(by);
    }
    const sido = ok(q.sido, /^\d{2}$/) ? q.sido : null, sgg = ok(q.sgg, /^\d{3}$/) ? q.sgg : null;
    const tag = /^(senior|op|dementia|ltc|discharge|alone|care|medical|housing|meal|job)$/.test(q.tag || "") ? q.tag : "senior";
    const where = [`tags=cs.{${tag}}`];
    const area = ["sido_cd.is.null"];
    if (sido) area.push(`and(sido_cd.eq.${sido},sgg_cd.is.null,city.is.null)`);
    if (sido && sgg) {
      area.push(`and(sido_cd.eq.${sido},sgg_cd.eq.${sgg})`);
      const nm = (await sb(`sgg_names?select=sgg_nm&sido_cd=eq.${sido}&sgg_cd=eq.${sgg}&limit=1`))[0]?.sgg_nm || "";
      const city = nm.includes(" ") ? nm.split(" ")[0] : "";               // "청주시 상당구" → 청주시 전체 사업도 함께
      if (city) area.push(`and(sido_cd.eq.${sido},city.eq.${encodeURIComponent(city)})`);
    }
    const kw = String(q.q || "").replace(/[^\p{L}\p{N} ]/gu, "").trim().slice(0, 20);
    const k = encodeURIComponent(kw);
    if (kw) where.push(`and=(or(${area.join(",")}),or(name.ilike.*${k}*,target.ilike.*${k}*,content.ilike.*${k}*))`);
    else where.push(`or=(${area.join(",")})`);
    const rows = await sb(`gov_benefits?select=${COLS}&${where.join("&")}&order=views.desc&limit=400`);
    return res.status(200).json({ n: rows.length, rows });
  } catch (e) {
    return res.status(500).json({ 오류: "지원 정보를 불러오지 못했습니다" });
  }
}
