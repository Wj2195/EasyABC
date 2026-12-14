import { createClient } from "npm:@supabase/supabase-js@2";
import { verifySignature, paymentMatches } from "./verify.mjs";
Deno.serve(async (req: Request) => {
  if (req.method !== 'POST') return new Response('Method not allowed', {status:405});
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!secret) return new Response('Not configured', {status:503});
  const raw = await req.text();
  if (!await verifySignature(raw, req.headers.get('stripe-signature') || '', secret)) return new Response('Invalid signature', {status:400});
  try {
    const event = JSON.parse(raw);
    const types = ['checkout.session.completed','checkout.session.async_payment_succeeded','checkout.session.async_payment_failed','checkout.session.expired'];
    if (!types.includes(event.type)) return new Response('Ignored');
    const session = event.data.object;
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const {data:order,error} = await admin.from('orders').select('id,amount,status,provider_ref').eq('id',session.metadata?.order_id || '').maybeSingle();
    if (error) throw error;
    if (!order || !paymentMatches(session, order)) return new Response('Order mismatch', {status:409});
    if (order.status === 'paid') return new Response('OK');
    const paid = ['checkout.session.completed','checkout.session.async_payment_succeeded'].includes(event.type) && session.payment_status === 'paid';
    const failed = event.type === 'checkout.session.async_payment_failed';
    const expired = event.type === 'checkout.session.expired';
    if (paid || failed || expired) {
      let update = admin.from('orders').update(paid ? {status:'paid', paid_at:new Date().toISOString()} : {status:failed ? 'failed' : 'cancelled'}).eq('id',order.id).eq('provider_ref',session.id);
      update = paid ? update.neq('status','paid') : update.eq('status','pending');
      const {error:updateError} = await update;
      if (updateError) throw updateError;
    }
    return new Response('OK');
  } catch (error) {
    console.error('Stripe webhook processing failed', error);
    return new Response('Processing failed', {status:500});
  }
});
