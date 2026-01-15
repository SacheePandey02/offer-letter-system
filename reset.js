const bcrypt = require("bcryptjs");

bcrypt.hash("admin123", 10).then(hash => {
  console.log("$$2a$10$9Txe0oYz2RzGn0uvFxgZ5.8NLTqAlK6RmSU48X5hG7sM5g5xV0u0S");
  console.log(hash);
});
