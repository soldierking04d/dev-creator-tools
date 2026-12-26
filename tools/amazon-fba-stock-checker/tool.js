(function () {
  'use strict';
  const SAMPLES = {
    us: {
      note: 'Simulated snapshot across 7 days (1 restock jump of +180 units filtered out).',
      rows: [
        { seller: 'ApexHome US', type: 'FBA', price: '$34.99', stock: 142, vel: '18.4 / day', filter: 'Skipped +180 restock' },
        { seller: 'PeakSupply Co', type: 'FBA', price: '$35.40', stock: 67, vel: '9.2 / day', filter: 'Clean' },
        { seller: 'DirectMart LLC', type: 'FBM', price: '$36.90', stock: 290, vel: '4.1 / day', filter: 'Clean' },
        { seller: 'NorthGear', type: 'FBA', price: '$37.25', stock: 11, vel: '6.5 / day', filter: 'Low-stock alert' }
      ]
    },
    jp: {
      note: 'Simulated amazon.co.jp AOD offers in JPY (comma-safe parser verified by unit tests).',
      rows: [
        { seller: 'Kanto Living JP', type: 'FBA', price: '¥3,980', stock: 88, vel: '11.6 / day', filter: 'Clean' },
        { seller: 'Sakura Select', type: 'FBA', price: '¥4,050', stock: 14, vel: '5.3 / day', filter: 'Low-stock alert' },
        { seller: 'Osaka Direct', type: 'FBM', price: '¥4,120', stock: 120, vel: '2.0 / day', filter: 'Skipped +100 restock' }
      ]
    },
    de: {
      note: 'Simulated amazon.de AOD offers in EUR (comma-decimal prices parsed cleanly).',
      rows: [
        { seller: 'RheinStore GmbH', type: 'FBA', price: '€29,90', stock: 54, vel: '7.8 / day', filter: 'Clean' },
        { seller: 'NordHandel EU', type: 'FBA', price: '€30,50', stock: 19, vel: '4.4 / day', filter: 'Low-stock alert' }
      ]
    }
  };

  function render() {
    const sel = document.getElementById('market-pick');
    const tbody = document.getElementById('preview-rows');
    const sum = document.getElementById('preview-summary');
    if (!sel || !tbody || !sum) return;
    const data = SAMPLES[sel.value] || SAMPLES.us;
    tbody.innerHTML = data.rows.map((r) => {
      const cls = r.type === 'FBA' ? 'sr-badge-fba' : 'sr-badge-fbm';
      return '<tr><td><strong>' + r.seller + '</strong></td>' +
        '<td><span class="' + cls + '">' + r.type + '</span></td>' +
        '<td>' + r.price + '</td>' +
        '<td><strong>' + r.stock + '</strong></td>' +
        '<td class="sr-vel">' + r.vel + '</td>' +
        '<td>' + r.filter + '</td></tr>';
    }).join('');
    const totalStock = data.rows.reduce((acc, r) => acc + r.stock, 0);
    sum.textContent = data.rows.length + ' active offers · ' + totalStock + ' tracked units in stock · ' + data.note;
  }

  document.addEventListener('DOMContentLoaded', () => {
    const sel = document.getElementById('market-pick');
    if (sel) sel.addEventListener('change', render);
    render();
  });
})();
