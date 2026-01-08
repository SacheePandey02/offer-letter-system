// ================= CREATE OFFER =================
function createOffer() {
  const name = document.getElementById("name").value;
  const email = document.getElementById("email").value;
  const position = document.getElementById("position").value;
  const salary = Number(document.getElementById("salary").value);

  const data = { name, email, position, salary };

  fetch("/create-offer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data)
  })
    .then(res => res.json())
    .then(result => {
      document.getElementById("msg").innerText = result.message || "Offer sent";
    })
    .catch(err => {
      console.error(err);
      document.getElementById("msg").innerText = "Something went wrong ❌";
    });
}

// ================= HR DASHBOARD =================
fetch("/hr-dashboard")
  .then(res => res.json())
  .then(data => {
    const tableBody = document.querySelector("#offerTable tbody");
    tableBody.innerHTML = ""; // clear old rows

    data.forEach(offer => {
      const row = document.createElement("tr");

      row.innerHTML = `
        <td>${offer.candidate_name}</td>
        <td>${offer.email}</td>
        <td>${offer.position}</td>
        <td>₹${offer.salary}</td>
       <td>
  <span class="status ${offer.status || "PENDING"}">
    ${offer.status || "PENDING"}
  </span>
</td>

        <td>
          <a href="/offer-letter/${offer.token}" target="_blank">
            View
          </a>
        </td>
      `;

      tableBody.appendChild(row);
    });
  })
  .catch(err => {
    console.error("Dashboard Error:", err);
  });
