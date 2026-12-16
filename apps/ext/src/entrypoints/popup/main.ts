import type { PageVerdict, TrustState } from '../../types';

const STATE_COLORS: Record<TrustState, string> = {
  'verified-trusted': '#059669',
  'verified-untrusted': '#d97706',
  unsigned: '#6b7280',
  invalid: '#dc2626',
  tampered: '#dc2626',
};

const STATE_LABELS: Record<TrustState, string> = {
  'verified-trusted': 'Verified',
  'verified-untrusted': 'Signed, signer not recognised',
  unsigned: 'No provenance found',
  invalid: 'Provenance invalid',
  tampered: 'Changed after signing',
};

function render(verdict: PageVerdict | null) {
  const root = document.getElementById('root')!;
  if (!verdict) {
    root.innerHTML = '<p class="empty">Nothing checked on this page.</p>';
    return;
  }

  const badgeColor = STATE_COLORS[verdict.state];
  const label = STATE_LABELS[verdict.state];

  let html = `
    <div class="state" style="background: ${badgeColor}22; border: 1px solid ${badgeColor}44">
      <div class="badge" style="background: ${badgeColor}">
        ${verdict.state === 'verified-trusted' ? '✓' : verdict.state === 'unsigned' ? '?' : '!'}
      </div>
      <span>${label}</span>
    </div>
  `;

  if (verdict.pending > 0) {
    html += `<p class="pending">Checking ${verdict.pending} more item(s)…</p>`;
  }

  if (verdict.items.length > 0) {
    html += '<div style="margin-top: 8px">';
    for (const item of verdict.items.slice(0, 20)) {
      const dot = STATE_COLORS[item.state];
      const name = new URL(item.url).pathname.split('/').pop() || item.url;
      const meta: string[] = [];
      if (item.signer) meta.push(escHtml(item.signer));
      if (item.editCount && item.editCount > 0) meta.push(`${item.editCount} edit(s)`);
      const metaHtml = meta.length > 0 ? ` <span class="item-meta">· ${meta.join(' · ')}</span>` : '';
      html += `<div class="item"><span class="item-state" style="background:${dot}"></span>${escHtml(name)}${metaHtml}</div>`;
    }
    if (verdict.items.length > 20) {
      html += `<p class="empty">${verdict.items.length - 20} more…</p>`;
    }
    html += '</div>';
  }

  root.innerHTML = html;
}

function escHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

chrome.runtime.sendMessage({ type: 'get-verdict' }, (verdict: PageVerdict | null) => {
  render(verdict);
});
