// 리포트 견본 (실제 리포트와 같은 계산으로 그때그때 만듦 → 견본과 실물이 항상 같음)
//  /report?sample=basic | detail | eval  → report.html이 이 API를 부름
//  지역 견본: 경기도 고양시 일산동구 · 요양원. 평가 진단 견본: 서울 양천구 30인 이상 요양원 1곳(이름 가림).
//  주문·개인정보 없음. CDN 하루 캐시.
import { buildReport } from "../lib/report.js";
export const config = { maxDuration: 60 };
const SAMPLE = { sido_cd: "41", sgg_cd: "285", kind: "home" };
const EVAL_SAMPLE = { inst: { sym: "11147000473", kind: "home" }, mask: "양천구 ○○요양원 (견본·이름 가림)" };
export default async function handler(req, res) {
  const q = req.query?.p;
  const p = ["detail", "eval", "evalpro"].includes(q) ? q : "basic";
  try {
    const R = p === "eval" || p === "evalpro"
      ? await buildReport({ no: "견본", product: p, inputs: { inst: EVAL_SAMPLE.inst }, mask: EVAL_SAMPLE.mask })
      : await buildReport({ no: "견본", product: p, ...SAMPLE, inputs: {} });
    res.setHeader("Cache-Control", "public, s-maxage=86400, stale-while-revalidate=604800");
    return res.status(200).json({ ...R, sample: true });
  } catch (e) {
    res.setHeader("Cache-Control", "no-store");
    return res.status(500).json({ 오류: "견본을 만들지 못했습니다. 잠시 후 다시 시도해 주세요." });
  }
}
