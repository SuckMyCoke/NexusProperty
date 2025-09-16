// js/property-detail.js

// Get property ID from URL
const urlParams = new URLSearchParams(window.location.search);
const id = urlParams.get("id");

async function loadAndRender() {
  const container = document.getElementById('property-detail');
  try {
    if (!id) throw new Error('Missing property id');
    const res = await apiService.getProperty(id);
    const p = res?.data;
    if (!res?.success || !p) throw new Error('Property not found');
    const title = p.title || 'Property';
    const price = `$${(p.price || 0).toLocaleString()}`;
    const size = p.features?.squareFeet ? `${p.features.squareFeet} sqft` : '';
    const rooms = (p.features?.bedrooms || p.features?.bathrooms) ?
      `${p.features?.bedrooms || 0} Bedrooms • ${p.features?.bathrooms || 0} Bathrooms` : '';
    const img = (Array.isArray(p.images) && p.images[0]) ? p.images[0] : 'img/property1.jpg';
    const desc = p.description || '';

    container.innerHTML = `
      <img src="${img}" alt="${title}">
      <h1>${title}</h1>
      <p><strong>Price:</strong> ${price}</p>
      ${size ? `<p><strong>Size:</strong> ${size}</p>` : ''}
      ${rooms ? `<p><strong>Rooms:</strong> ${rooms}</p>` : ''}
      <p>${desc}</p>
      <a href="trading.html" class="btn">Trade</a>
      <a href="property.html" class="btn secondary">Back to Listings</a>
    `;
  } catch (err) {
    container.innerHTML = `
      <h2>${err?.message || 'Property not found'}</h2>
      <a href="property.html" class="btn secondary">Back to Listings</a>
    `;
  }
}

loadAndRender();
