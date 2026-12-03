// Applies the website name + logo chosen in Admin > Website Settings to every public page.
(function () {
  fetch('api/site_settings.php', { credentials: 'same-origin', cache: 'no-store' })
    .then(r => r.json()).then(s => {
      const name = s.site_name || 'KhetBook';
      document.querySelectorAll('.navbar-name, .sidebar-name').forEach(el => { el.textContent = name; });
      document.querySelectorAll('.navbar-logo, .sidebar-logo').forEach(el => {
        if (s.site_logo) {
          el.innerHTML = '';
          const img = document.createElement('img');
          img.src = s.site_logo; img.alt = name;
          img.style.cssText = 'width:100%;height:100%;object-fit:contain;border-radius:inherit';
          el.appendChild(img);
        }
      });
      // Replace the brand word in title and footer text
      document.title = document.title.replace(/KhetBook/g, name);
      document.querySelectorAll('.footer-bottom strong, footer strong').forEach(el => {
        if (el.textContent.trim() === 'KhetBook') el.textContent = name;
      });
    }).catch(() => {});
})();
