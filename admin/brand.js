// Loads website name + logo (set in Admin > Website Settings) into the admin sidebar.
(function () {
  fetch('../api/site_settings.php', { credentials: 'same-origin' })
    .then(r => r.json()).then(s => {
      const el = document.getElementById('admin-brand');
      const name = s.site_name || 'KhetBook';
      if (el) {
        el.textContent = '';
        if (s.site_logo) {
          const img = document.createElement('img');
          img.src = '../' + s.site_logo; img.alt = name;
          img.style.cssText = 'height:26px;width:26px;object-fit:contain;border-radius:4px;margin-right:8px;vertical-align:middle';
          el.appendChild(img);
        } else el.appendChild(document.createTextNode('🌾 '));
        el.appendChild(document.createTextNode(name + ' Admin'));
      }
      document.title = document.title.replace(/KhetBook/g, name);
    }).catch(() => {});
})();
