// 케어온길 의견 보내기 · 비즈 문의 · 보고서 만족도
//  POST /api/feedback { text, page, contact?, kind?, t?, rating? }
//   kind: (없음)=의견 보내기 화면 | pay=결제 문의 | report=보고서 문의 | biz=그 밖의 비즈 문의 | rate=보고서 만족도(rating 1~5)
//   t: 신청 열쇠(있으면 서버가 신청번호를 찾아 붙임. 고객 연락처는 붙이지 않음)
//  → 의견함(site_feedback) 저장. 결제·보고서 문의, 별 2개 이하, 급한 내용은 운영자 카톡 알림
import { sb, SB_URL, SB_KEY } from "../lib/db.js";
import { saveFeedback, isUrgent, whoOf, canSave } from "../lib/feedback.js";
import { PRODUCTS } from "../lib/report.js";

const KIND = { pay: "결제 문의", report: "보고서 문의", biz: "비즈 문의", rate: "보고서 만족도" };

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ 오류: "잘못된 요청입니다" });
  if (!SB_URL || !SB_KEY) return res.status(500).json({ 오류: "서버 설정을 확인하고 있습니다" });
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  if (b?.hp) return res.status(200).json({ ok: true }); // 자동 입력 방지칸
  const kind = KIND[b?.kind] ? b.kind : null;
  const text = String(b?.text || "").trim();
  const rating = kind === "rate" ? Math.round(+b?.rating) : null;
  if (kind === "rate") { if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ 오류: "별점을 골라 주세요" }); }
  else if (text.length < 5) return res.status(400).json({ 오류: "의견을 5글자 이상 적어 주세요" });
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  const who = whoOf(ip);
  try {
    if (!(await canSave(who))) return res.status(429).json({ 오류: "오늘은 의견을 충분히 받았습니다. 급한 일은 031-818-6336 또는 이메일(moongoldenj@naver.com)로 연락 주세요." });
    // 신청 열쇠 → 신청번호·상품 (화면 주소의 t)
    let tag = "";
    const t = String(b?.t || "");
    if (/^[A-Za-z0-9_-]{20,64}$/.test(t)) {
      const [o] = await sb(`report_orders?select=no,product,status&token=eq.${t}`).catch(() => []);
      if (o) tag = `[${o.no} · ${PRODUCTS[o.product]?.nm || o.product}${o.status === "requested" ? " · 결제 전" : o.status === "done" ? " · 발행됨" : ""}] `;
    }
    let body = text, urgent;
    if (kind === "rate") {
      body = `만족도 ${"★".repeat(rating)}${"☆".repeat(5 - rating)} (${rating}/5)${text ? "\n" + text : ""}`;
      urgent = rating <= 2 || isUrgent(text);
    } else urgent = kind === "pay" || kind === "report" || isUrgent(text);
    const head = kind === "rate" ? `만족도 ${rating}/5${text ? " · " + text.split(/\n/)[0].slice(0, 40) : ""}` : `${kind ? KIND[kind] + ": " : ""}${text.split(/\n/)[0].slice(0, 60)}`;
    await saveFeedback({ source: kind || "form", page: b?.page, body, summary: (tag + head).slice(0, 120), urgent, contact: b?.contact, who });
    return res.status(200).json({ ok: true, urgent, contact: !!String(b?.contact || "").trim() });
  } catch (e) {
    return res.status(500).json({ 오류: "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요." });
  }
}
