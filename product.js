const statusElement = document.querySelector("#product-status");
const detailElement = document.querySelector("#product-detail");
let loadedProduct = null;

async function loadProduct() {
  const productId = new URLSearchParams(window.location.search).get("id");
  if (!productId) {
    statusElement.textContent = "No record was selected. Return to the inventory and choose a record.";
    return;
  }
  try {
    const { data, error } = await window.supabaseClient
      .from("inventory_items")
      .select("id, title, artist, description, price, quantity, condition, format, image_url")
      .eq("id", productId)
      .single();
    if (error) throw error;
    loadedProduct = data;

    document.title = `${data.title} | Wendell Wax Records`;
    document.querySelector("#product-title").textContent = data.title || "Untitled record";
    document.querySelector("#product-artist").textContent = data.artist || "";
    document.querySelector("#product-price").textContent = data.price === null || data.price === "" ? "Price unavailable" : `$${Number(data.price).toFixed(2)}`;
    document.querySelector("#product-condition").textContent = data.condition || "Not specified";
    document.querySelector("#product-format").textContent = data.format || "Not specified";
    document.querySelector("#product-stock").textContent = Number(data.quantity) > 0 ? `${data.quantity} in stock` : "Currently unavailable";
    document.querySelector("#product-description").textContent = data.description || "No description has been added for this record.";
    const image = document.querySelector("#product-image");
    if (data.image_url) {
      image.src = data.image_url;
      image.alt = `Cover art for ${data.title} by ${data.artist}`;
    } else {
      image.hidden = true;
      image.parentElement.classList.add("product-detail-art-empty");
      image.parentElement.textContent = "Wendell Wax Records";
    }
    statusElement.hidden = true;
    detailElement.hidden = false;
    const addButton = document.querySelector("#product-add-to-cart");
    const quantityInput = document.querySelector("#product-quantity");
    const stock = Number(data.quantity) || 0;
    quantityInput.max = String(Math.max(1, stock));
    addButton.disabled = stock < 1 || data.price === null || data.is_available_online === false;
    addButton.textContent = stock > 0 ? "Add to cart" : "Currently unavailable";
    addButton.addEventListener("click", () => {
      const quantity = Math.min(stock, Math.max(1, Number(quantityInput.value) || 1));
      quantityInput.value = String(quantity);
      window.WendellCart.add({
        id: loadedProduct.id,
        title: loadedProduct.title,
        artist: loadedProduct.artist,
        price: loadedProduct.price,
        imageUrl: loadedProduct.image_url,
        maxQuantity: stock,
        quantity
      });
    });
  } catch (error) {
    console.error("Could not load product details:", error);
    statusElement.textContent = "This record could not be found. It may have been removed from the inventory.";
  }
}

loadProduct();
