let balance = parseFloat(localStorage.getItem("balance")) || 1000;

function renderBalance() {
  document.getElementById("balance").textContent = `${balance.toFixed(2)} credits`;
}

function topUp() {
  const amount = parseFloat(document.getElementById("amount").value);
  if (amount > 0) {
    balance += amount;
    localStorage.setItem("balance", balance);
    renderBalance();
    alert(`Successfully added ${amount} credits!`);
  }
}

function withdraw() {
  const amount = parseFloat(document.getElementById("withdrawAmount").value);
  if (amount > 0 && amount <= balance) {
    balance -= amount;
    localStorage.setItem("balance", balance);
    renderBalance();
    alert(`Successfully withdrew ${amount} credits!`);
  } else {
    alert("Invalid withdraw amount.");
  }
}

renderBalance();
