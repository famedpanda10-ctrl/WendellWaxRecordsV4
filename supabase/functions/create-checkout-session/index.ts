import Stripe from "npm:stripe@17.7.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("SITE_URL") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const STRIPE_SECRET_KEY = Deno.env.get("STRIPE_SECRET_KEY")!;
    const SITE_URL = Deno.env.get("SITE_URL")!;
    if (!SUPABASE_URL || !SERVICE_ROLE_KEY || !STRIPE_SECRET_KEY || !SITE_URL) {
      throw new Error("Server configuration is incomplete.");
    }

    const body = await req.json();
    const email = String(body.email ?? "").trim().toLowerCase();
    const items = Array.isArray(body.items) ? body.items : [];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "A valid email is required." }, 400);
    if (!items.length || items.length > 30) return json({ error: "Cart must contain between 1 and 30 items." }, 400);

    const quantities = new Map<string, number>();
    for (const entry of items) {
      const id = String(entry.id ?? "");
      const quantity = Number(entry.quantity);
      if (!/^[0-9a-f-]{36}$/i.test(id) || !Number.isInteger(quantity) || quantity < 1 || quantity > 20) {
        return json({ error: "Cart contains an invalid item or quantity." }, 400);
      }
      quantities.set(id, (quantities.get(id) ?? 0) + quantity);
    }

    const db = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);
    const stripe = new Stripe(STRIPE_SECRET_KEY);
    const ids = [...quantities.keys()];
    const { data: products, error: productError } = await db
      .from("inventory_items")
      .select("id,title,artist,price,quantity,is_available_online")
      .in("id", ids);
    if (productError) throw productError;
    if (!products || products.length !== ids.length) return json({ error: "One or more cart items are no longer available." }, 409);

    const orderLines = [];
    let subtotal = 0;
    for (const product of products) {
      const quantity = quantities.get(product.id)!;
      const unitCents = Math.round(Number(product.price) * 100);
      if (product.is_available_online === false || !Number.isFinite(unitCents) || unitCents < 50) {
        return json({ error: `${product.title} is not available for online checkout.` }, 409);
      }
      if (Number(product.quantity) < quantity) return json({ error: `Not enough stock for ${product.title}.` }, 409);
      subtotal += unitCents * quantity;
      orderLines.push({
        inventory_item_id: product.id,
        item_title: product.title,
        item_artist: product.artist ?? "",
        unit_price_cents: unitCents,
        quantity,
        line_total_cents: unitCents * quantity,
      });
    }

    const { data: { user } } = await db.auth.getUser(
      req.headers.get("Authorization")?.replace(/^Bearer\s+/i, "") ?? "",
    ).catch(() => ({ data: { user: null } }));

    const { data: order, error: orderError } = await db.from("store_orders").insert({
      user_id: user?.id ?? null,
      customer_email: email,
      subtotal_cents: subtotal,
      shipping_cents: 0,
      total_cents: subtotal,
    }).select("id").single();
    if (orderError) throw orderError;

    const { error: linesError } = await db.from("store_order_items").insert(
      orderLines.map(line => ({ ...line, order_id: order.id })),
    );
    if (linesError) {
      await db.from("store_orders").delete().eq("id", order.id);
      throw linesError;
    }

    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        customer_email: email,
        billing_address_collection: "auto",
        shipping_address_collection: { allowed_countries: ["US"] },
        line_items: orderLines.map(line => ({
          quantity: line.quantity,
          price_data: {
            currency: "usd",
            unit_amount: line.unit_price_cents,
            product_data: {
              name: line.item_title,
              description: line.item_artist || undefined,
            },
          },
        })),
        metadata: { order_id: order.id },
        success_url: `${SITE_URL}/checkout-success.html?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${SITE_URL}/cart.html?checkout=cancelled`,
      });
      const { error: updateError } = await db.from("store_orders")
        .update({ stripe_checkout_session_id: session.id, updated_at: new Date().toISOString() })
        .eq("id", order.id);
      if (updateError) throw updateError;
      return json({ url: session.url });
    } catch (error) {
      await db.from("store_orders").delete().eq("id", order.id);
      throw error;
    }
  } catch (error) {
    console.error("Checkout session error:", error);
    return json({ error: "Unable to start checkout. Please try again." }, 500);
  }
});

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}
