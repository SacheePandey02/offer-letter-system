function login() {
  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;

  fetch("/hr-login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password })
  })
    .then(res => {
      if (!res.ok) {
        return res.json().then(err => {
          throw new Error(err.message);
        });
      }
      return res.json();
    })
    .then(data => {
      window.location.href = "/hr-dashboard.html";
    })
    .catch(err => {
      document.getElementById("msg").innerText = err.message || "Login failed ❌";
    });
}
