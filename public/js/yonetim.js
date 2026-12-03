//silinsin mi? sorusu
document.addEventListener("submit", (e) => {
  const mesaj = e.target.dataset.onayla;
  if (mesaj && !window.confirm(mesaj)) e.preventDefault();
});
document.addEventListener("change", (e) => {
  if (e.target.matches("[data-otomatik]")) e.target.form.requestSubmit();
});