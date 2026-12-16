(() => {
  const { $, api } = CRM;
  const q = new URLSearchParams(location.hash.slice(1));
  $("go").addEventListener("click", async () => {
    try {
      await api("unsubscribe", { c: q.get("c"), t: q.get("t") });
      $("msg").textContent = "Done. You will not receive further emails.";
      $("go").hidden = true;
    } catch (e) { $("msg").textContent = e.message; }
  });
})();
