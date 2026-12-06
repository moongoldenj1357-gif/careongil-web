// 케어온길 의견 보내기 (/feedback 화면의 양식이 호출)
//  POST /api/feedback { text, page, contact? }  → 의견함 저장, 급한 내용이면 운영자 카톡 알림
import { SB_URL, SB_KEY } from "../lib/db.js";
import { saveFeedback, isUrgent, whoOf, canSave } from "../lib/feedback.js";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ 오류: "잘못된 요청입니다" });
  if (!SB_URL || !SB_KEY) return res.status(500).json({ 오류: "서버 설정을 확인하고 있습니다" });
  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  const text = String(b?.text || "").trim();
  if (text.length < 5) return res.status(400).json({ 오류: "의견을 5글자 이상 적어 주세요" });
  if (b?.hp) return res.status(200).json({ ok: true }); // 자동 입력 방지칸
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "").split(",")[0].trim();
  const who = whoOf(ip);
  try {
    if (!(await canSave(who))) return res.status(429).json({ 오류: "오늘은 의견을 충분히 받았습니다. 급한 일은 이메일(moongoldenj@naver.com)로 보내 주세요." });
    const urgent = isUrgent(text);
    await saveFeedback({ source: "form", page: b?.page, body: text, summary: text.split(/\n/)[0].slice(0, 60), urgent, contact: b?.contact, who });
    return res.status(200).json({ ok: true, urgent });
  } catch (e) {
    return res.status(500).json({ 오류: "저장하지 못했습니다. 잠시 뒤 다시 시도해 주세요." });
  }
}
