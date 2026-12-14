import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders = {
    "Access-Control-Allow-Origin": "https://wj2195.github.io",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Content-Type": "application/json",
};
const BILL_LIFETIME_MS = 60 * 60 * 1000;
Deno.serve(async (req) => {
    if (req.method === "OPTIONS") {
        return new Response("ok", {
            headers: corsHeaders,
        });
    }
    if (req.method !== "POST") {
        return new Response(JSON.stringify({
            error: "Method not allowed",
        }), {
            status: 405,
            headers: corsHeaders,
        });
    }
    try {
        const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
        const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
        const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
        const stripeSecret = Deno.env.get("STRIPE_SECRET_KEY");
        if (!stripeSecret) throw new Error("Stripe is not configured yet.");
        const siteUrl = Deno.env.get("SITE_URL") ||
            "https://wj2195.github.io/EasyABC/";
        const authHeader = req.headers.get("Authorization") || "";
        // Verify customer's Supabase session.
        // This can be anonymous or email-authenticated.
        const userClient = createClient(supabaseUrl, anonKey, {
            global: {
                headers: {
                    Authorization: authHeader,
                },
            },
        });
        const { data: authData, error: authError, } = await userClient.auth.getUser();
        if (authError ||
            !authData.user) {
            return new Response(JSON.stringify({
                error: "Customer session not found.",
            }), {
                status: 401,
                headers: corsHeaders,
            });
        }
        const body = await req.json();
        // --------------------------------
        // CUSTOMER EMAIL
        // --------------------------------
        const customerEmail = String(body.customer_email ||
            authData.user.email ||
            "")
            .trim()
            .toLowerCase();
        if (!customerEmail ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
            return new Response(JSON.stringify({
                error: "A valid email address is required.",
            }), {
                status: 400,
                headers: corsHeaders,
            });
        }
        // --------------------------------
        // CART
        // --------------------------------
        const incomingItems = Array.isArray(body.items)
            ? body.items
            : [];
        if (!incomingItems.length) {
            return new Response(JSON.stringify({
                error: "Cart is empty.",
            }), {
                status: 400,
                headers: corsHeaders,
            });
        }
        const items = incomingItems
            .map((item: any) => ({
            product_id: Number(item.product_id),
            quantity: 1,
        }))
            .filter((item: any) => Number.isFinite(item.product_id));
        const productIds = [
            ...new Set(items.map((item: any) => item.product_id)),
        ];
        if (items.length !== incomingItems.length || productIds.length !== items.length || items.length > 50 || productIds.some(id => !Number.isSafeInteger(id) || id <= 0)) {
          return new Response(JSON.stringify({error:"Invalid cart."}), {status:400, headers:corsHeaders});
        }
        const admin = createClient(supabaseUrl, serviceKey);
        // --------------------------------
        // LOAD REAL PRODUCT PRICES
        // --------------------------------
        // Never trust prices sent
        // from the customer's browser.
        const { data: dbProducts, error: productError, } = await admin
            .from("products")
            .select("id,name,price,active")
            .in("id", productIds)
            .eq("active", true);
        if (productError) {
            throw productError;
        }
        if (!dbProducts ||
            dbProducts.length !==
                productIds.length) {
            return new Response(JSON.stringify({
                error: "One or more products are unavailable.",
            }), {
                status: 400,
                headers: corsHeaders,
            });
        }
        // --------------------------------
        // CALCULATE EXACT AMOUNT
        // --------------------------------
        let amount = 0;
        const orderItems = items.map((item: any) => {
            const product = dbProducts.find((p: any) => Number(p.id) ===
                item.product_id);
            if (!product) {
                throw new Error("Product lookup failed.");
            }
            const unitPrice = Number(product.price);
            const lineTotal = Math.round(unitPrice *
                item.quantity *
                100) / 100;
            amount +=
                lineTotal;
            return {
                product_id: product.id,
                product_name: product.name,
                unit_price: unitPrice,
                quantity: item.quantity,
                line_total: lineTotal,
            };
        });
        amount =
            Math.round(amount * 100) / 100;
        if (amount < 1) {
            return new Response(JSON.stringify({
                error: "Minimum checkout amount is RM1.00.",
            }), {
                status: 400,
                headers: corsHeaders,
            });
        }
        // --------------------------------
        // One consistent deadline for Supabase, Stripe and the customer.
        const expiresAt = new Date(Date.now() + BILL_LIFETIME_MS);
        // CREATE ORDER
        // --------------------------------
        const orderNo = `ORD-${Date.now()}-${crypto
            .randomUUID()
            .slice(0, 6)
            .toUpperCase()}`;
        const { data: order, error: orderError, } = await admin
            .from("orders")
            .insert({
            user_id: authData.user.id,
            order_no: orderNo,
            amount,
            expires_at: expiresAt.toISOString(),
            status: "pending",
            customer_name: String(body.customer_name ||
                "").slice(0, 100),
            customer_phone: String(body.customer_phone ||
                "").slice(0, 50),
            // NEW
            customer_email: customerEmail,
            note: String(body.note || "").slice(0, 250),
        })
            .select("id,order_no,amount")
            .single();
        if (orderError) {
            throw orderError;
        }
        // --------------------------------
        // SAVE PURCHASED ITEMS
        // --------------------------------
        const { error: itemError, } = await admin
            .from("order_items")
            .insert(orderItems.map((item: any) => ({
            ...item,
            order_id: order.id,
        })));
        if (itemError) {
            throw itemError;
        }
        // --------------------------------
        // Stripe Checkout uses prices read from the database above.
        const form = new URLSearchParams({
          mode: "payment",
          customer_email: customerEmail,
          client_reference_id: order.id,
          "metadata[order_id]": order.id,
          success_url: `${siteUrl}${siteUrl.includes("?") ? "&" : "?"}payment_return=success&order_id=${order.id}`,
          cancel_url: `${siteUrl}${siteUrl.includes("?") ? "&" : "?"}payment_return=cancelled&order_id=${order.id}`,
          expires_at: String(Math.floor(expiresAt.getTime() / 1000)),
        });
        orderItems.forEach((item, i) => {
          form.set(`line_items[${i}][price_data][currency]`, "myr");
          form.set(`line_items[${i}][price_data][product_data][name]`, item.product_name);
          form.set(`line_items[${i}][price_data][unit_amount]`, String(Math.round(item.unit_price * 100)));
          form.set(`line_items[${i}][quantity]`, String(item.quantity));
        });
        const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
          method: "POST",
          headers: { Authorization: `Bearer ${stripeSecret}`, "Content-Type": "application/x-www-form-urlencoded", "Idempotency-Key": order.id },
          body: form.toString(),
        });
        const checkout = await response.json();
        if (!response.ok || !checkout.id || !checkout.url) {
          await admin.from("orders").update({status: "failed"}).eq("id", order.id);
          throw new Error("Stripe could not create checkout. Please try again later.");
        }
        const {error: refError} = await admin.from("orders").update({provider_ref: checkout.id}).eq("id", order.id);
        if (refError) throw refError;
        return new Response(JSON.stringify({order_id:order.id, order_no:order.order_no, amount:Number(order.amount),
          expires_at:new Date(checkout.expires_at * 1000).toISOString(), payment_url:checkout.url}), {headers:corsHeaders});
    } catch (error) {
        console.error("Stripe checkout setup failed", error);
        return new Response(JSON.stringify({error:"Payment setup failed. Please try again or contact EasyABC."}), {status:500, headers:corsHeaders});
    }
});
