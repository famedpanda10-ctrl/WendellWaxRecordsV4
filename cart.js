const list = document.querySelector("#cart-page-list");
const subtotal = document.querySelector("#cart-page-subtotal");
const checkoutForm = document.querySelector("#cart-checkout-form");
const checkoutButton = document.querySelector("#cart-checkout-button");
const checkoutStatus = document.querySelector("#cart-checkout-status");

function renderCartPage() {
  const items = window.WendellCart.getItems();
  list.replaceChildren();
  if (!items.length) {
    list.innerHTML = '<div class="cart-page-empty"><p>Your cart is empty.</p><a class="cart-checkout-link" href="inventory.html">Browse inventory</a></div>';
  } else {
    items.forEach(item => {
      const row = document.createElement("article");
      row.className = "cart-page-item";
      row.innerHTML = `
        ${item.imageUrl ? `<img src="${String(item.imageUrl).replace(/"/g, "&quot;")}" alt="">` : '<div class="cart-page-item-placeholder"></div>'}
        <div class="cart-page-item-copy">
          <strong>${String(item.title).replace(/[&<>"']/g, "")}</strong>
          <span>${String(item.artist).replace(/[&<>"']/g, "")}</span>
          <span>$${item.price.toFixed(2)} each</span>
        </div>
        <div class="cart-page-item-actions">
          <label>Qty
            <input type="number" min="1" max="${item.maxQuantity}" value="${item.quantity}" data-cart-page-quantity="${item.id}">
          </label>
          <strong>$${(item.price * item.quantity).toFixed(2)}</strong>
          <button type="button" data-cart-page-remove="${item.id}">Remove</button>
        </div>`;
      list.append(row);
    });
  }
  subtotal.textContent = `$${window.WendellCart.subtotal().toFixed(2)}`;
  checkoutButton.disabled = items.length === 0;
}

list.addEventListener("change", event => {
  const input = event.target.closest("[data-cart-page-quantity]");
  if (input) window.WendellCart.setQuantity(input.dataset.cartPageQuantity, Number(input.value));
});
list.addEventListener("click", event => {
  const remove = event.target.closest("[data-cart-page-remove]");
  if (remove) window.WendellCart.remove(remove.dataset.cartPageRemove);
});
window.addEventListener("wendell-cart-updated", renderCartPage);

async function getCheckoutError(error) {
  if (error?.context && typeof error.context.clone === "function") {
    try {
      const response = error.context.clone();
      const body = await response.json();
      if (body?.error) return body.error;
    } catch {}
  }
  if (typeof error?.message === "string" && error.message !== "Edge Function returned a non-2xx status code") {
    return error.message;
  }
  return "";
}

checkoutForm.addEventListener("submit", async event => {
  event.preventDefault();
  const items = window.WendellCart.getItems();
  if (!items.length) return;
  checkoutButton.disabled = true;
  checkoutStatus.textContent = "Starting secure checkout…";
  try {
    const { data, error } = await window.supabaseClient.functions.invoke("create-checkout-session", {
      body: {
        email: document.querySelector("#cart-email").value.trim(),
        items: items.map(item => ({ id: item.id, quantity: item.quantity }))
      }
    });
    if (error) {
      const message = await getCheckoutError(error);
      throw new Error(message || "The checkout service returned an error.");
    }
    if (!data?.url) throw new Error("Checkout did not return a redirect URL.");
    window.location.assign(data.url);
  } catch (error) {
    console.error("Could not start checkout:", error);
    checkoutStatus.textContent = error.message || "Checkout could not be started. Please try again.";
    checkoutButton.disabled = false;
  }
});

renderCartPage();
