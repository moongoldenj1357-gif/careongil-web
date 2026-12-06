// 케어온길 방문자 수 세기 — 개인정보 없이 숫자만
// 관리자 코드를 기억해 둔 기기는 세지 않고, 화면 아래에 '관리자' 링크만 보여 줌
(function () {
  var adm = false;
  try { adm = !!localStorage.getItem("cog_admin"); } catch (e) {}
  if (adm) {
    var f = document.querySelector("footer");
    if (f && !document.getElementById("cogAdm")) {
      var p = document.createElement("p"); p.id = "cogAdm"; p.style.cssText = "margin:8px 0 0;font-size:.85rem";
      p.innerHTML = '<a href="/admin" style="font-weight:700">⚙️ 관리자 현황판</a>'; f.appendChild(p);
    }
    return;
  }
  var d = JSON.stringify({ p: location.pathname, r: document.referrer || "" });
  try {
    if (navigator.sendBeacon) navigator.sendBeacon("/api/hit", new Blob([d], { type: "text/plain" }));
    else fetch("/api/hit", { method: "POST", body: d, keepalive: true });
  } catch (e) {}
})();
