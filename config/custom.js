// Latar siang (06:00-18:00) / malam otomatis. Gambar disematkan di custom.css.
(function () {
  function s() { var h = new Date().getHours(); document.documentElement.classList.toggle('day', h >= 6 && h < 18); }
  s(); setInterval(s, 600000);
})();
