// Load properties from localStorage (populated by admin dashboard).
// Fallback to defaults if nothing is stored yet.
const defaultAssets = {
  1: { name: "Luxury Villa", price: 100, dividend: 5, image: "img/property1.jpg", desc: "A premium villa." },
  2: { name: "Modern Family House", price: 50, dividend: 2, image: "img/property2.jpg", desc: "Spacious family home." },
  3: { name: "Cozy Apartment", price: 25, dividend: 1, image: "img/property3.jpg", desc: "Comfortable city apartment." }
};

let assets = JSON.parse(localStorage.getItem("assets")) || defaultAssets;

async function renderHomeProperties() {
  const container = document.getElementById("home-properties");
  if (!container) return;
  container.innerHTML = "";

  // Try loading from API
  try {
    if (window.apiService) {
      const res = await apiService.getProperties({ limit: 6, sortBy: 'createdAt', sortOrder: 'desc' });
      if (res?.success && Array.isArray(res.data?.properties || res.properties)) {
        const list = res.data?.properties || res.properties;
        if (list.length) {
          container.innerHTML = '';
          list.forEach((p) => {
            const img = p.images?.[0]?.url || p.images?.[0] || 'img/property1.jpg';
            const id = p._id || p.id;
            const card = document.createElement('div');
            card.className = 'property-card';
            card.innerHTML = `
              <img src="${img}" alt="${p.title || p.name}">
              <h3>${p.title || p.name}</h3>
              <p>${p.description?.slice(0,100) || p.desc || ''}</p>
              <div class="price">$${(p.price || p.financials?.sharePrice || 0)} per share</div>
              <a href="property-detail.html?id=${id}" class="btn">View Details</a>
            `;
            container.appendChild(card);
          });
          return;
        }
      }
    }
  } catch (e) {
    // Fallback to local assets
  }

  // Render each property card
  Object.keys(assets).forEach(id => {
    const p = assets[id];
    const card = document.createElement("div");
    card.className = "property-card";
    card.innerHTML = `
      <img src="${p.image || 'img/default.jpg'}" alt="${p.name}">
      <h3>${p.name}</h3>
      <p>${p.desc || "Beautiful property available for fractional ownership."}</p>
      <div class="price">${p.price} credits/share</div>
      <a href="property-detail.html?id=${id}" class="btn">View Details</a>
    `;
    container.appendChild(card);
  });
}

renderHomeProperties();
