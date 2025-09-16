// Load portfolio from localStorage
const portfolio = JSON.parse(localStorage.getItem("portfolio")) || {};
const balance = parseFloat(localStorage.getItem("balance")) || 1000;

const assets = {
  1: { name: "Luxury Villa", price: 100 },
  2: { name: "Modern Family House", price: 50 },
  3: { name: "Cozy Apartment", price: 25 }
};

// Render summary
function renderHomePortfolio() {
  const div = document.getElementById("home-portfolio");
  if (!div) return;

  div.innerHTML = `<p><strong>Balance:</strong> ${balance.toFixed(2)} credits</p>`;

  if (Object.keys(portfolio).length === 0) {
    div.innerHTML += "<p>No shares owned yet.</p>";
    return;
  }

  for (let id in portfolio) {
    div.innerHTML += `
      <p>${assets[id].name}: ${portfolio[id]} shares</p>
    `;
  }
}

renderHomePortfolio();
