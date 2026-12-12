// 케어온길 의견함 — 사이트 불편·오류·제안·비즈 문의·보고서 만족도 저장, 급한 것(결제·보고서 문의, 낮은 별점 포함)은 운영자 카톡(나에게 보내기)으로 알림
// 저장: site_feedback 표. 카톡에는 요약과 내용 앞부분만 보내고 연락처는 보내지 않음.
import { createHash } from "node:crypto";
import { sb, SB_KEY } from "./db.js";
import * as kakao from "./kakao.js";

const URGENT_RE = /결제|카드|환불|취소|입금|보고서.{0,6}(안|못|오류|없)|발행.{0,4}(안|못)|오류|에러|안\s*(열|돼|되|나와|보여)|먹통|고장|멈춰|개인정보|유출|해킹|잘못\s*(청구|결제)/;
export const SRC_NM = { chat: "AI 상담", form: "의견 보내기", pay: "결제 문의", report: "보고서 문의", biz: "비즈 문의", rate: "보고서 만족도" };
export const isUrgent = (t) => URGENT_RE.test(String(t || ""));
export const whoOf = (ip) => createHash("sha256").update("FB|" + ip + "|" + SB_KEY.slice(-16)).digest("hex").slice(0, 32);

// 하루 같은 사람(IP 해시) 5건까지
export async function canSave(who) {
  const since = new Date(Date.now() - 864e5).toISOString();
  const r = await sb(`site_feedback?select=id&who=eq.${who}&created_at=gte.${since}&limit=6`).catch(() => []);
  return r.length < 5;
}

export async function saveFeedback({ source, page, body, summary, urgent, contact, who }) {
  const row = {
    source: source || "form", page: String(page || "").slice(0, 200), urgent: !!urgent,
    summary: String(summary || "").slice(0, 120) || null, body: String(body || "").slice(0, 1000),
    contact: contact ? String(contact).slice(0, 100) : null, who: who || null,
  };
  if (!row.body.trim()) return null;
  const [saved] = await sb("site_feedback", { method: "POST", body: row, prefer: "return=representation" });
  if (row.urgent) {
    const biz = ["pay", "report", "rate", "biz"].includes(source);
    const txt = `[케어온길${biz ? " 비즈" : ""} ${source === "rate" ? "낮은 만족도" : biz ? "문의" : "급한 의견"}]\n${row.summary || row.body.slice(0, 60)}\n\n"${row.body.slice(0, 200)}${row.body.length > 200 ? "…" : ""}"\n\n화면: ${row.page || "-"} · ${SRC_NM[source] || "의견 보내기"}${row.contact ? " · 연락처 남김" : ""}`;
    await kakao.memo(txt, "https://www.careongil.kr/admin", "의견함 열기").catch(() => {});
  }
  return saved;
}
