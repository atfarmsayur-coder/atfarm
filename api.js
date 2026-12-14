(() => {
  const API_URL = window.AT_FARM_API_URL || '';
  window.atFarmCall = async function(method, ...args) {
    if (!API_URL || API_URL.includes('GANTI-DENGAN')) {
      throw new Error('API belum dikonfigurasi. Isi URL Cloudflare Worker pada config.js.');
    }
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ method, args })
    });
    const payload = await response.json();
    if (!response.ok || !payload || payload.ok !== true) {
      throw new Error((payload && payload.error) || 'Permintaan ke server gagal.');
    }
    return payload.data;
  };
})();