export async function verifySignature(raw, header, secret, now = Date.now()) {
  const parts = header.split(',').map(p => p.split('='));
  const timestamp = parts.find(p => p[0] === 't')?.[1];
  const signatures = parts.filter(p => p[0] === 'v1').map(p => p[1]);
  if (!timestamp || !/^\d+$/.test(timestamp) || Math.abs(now / 1000 - Number(timestamp)) > 300) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  const bytes = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${raw}`));
  const expected = Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,'0')).join('');
  return signatures.some(sig => {
    if (!/^[a-f0-9]{64}$/.test(sig)) return false;
    let diff = 0;
    for (let i = 0; i < 64; i++) diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  });
}
export function paymentMatches(session, order) {
  return session.id === order.provider_ref && session.metadata?.order_id === order.id &&
    session.client_reference_id === order.id && session.currency === 'myr' &&
    session.amount_total === Math.round(Number(order.amount) * 100) && session.mode === 'payment';
}
