// ================= IMPORTS =================

require("dotenv").config(); 
const express = require("express");
const mysql = require("mysql2");
const nodemailer = require("nodemailer");
const { v4: uuidv4 } = require("uuid");

// ================= APP SETUP =================
const app = express();
app.use(express.json());
app.use(express.static("public"));

// ================= EMAIL CONFIG =================
const transporter = nodemailer.createTransport({
  service: "gmail",
 auth: {
  user: process.env.EMAIL_USER,
  pass: process.env.EMAIL_PASS
}

});  

// ================= DATABASE CONFIG =================
const db = mysql.createConnection({
host: process.env.DB_HOST,
user: process.env.DB_USER,
password: process.env.DB_PASSWORD,
database: process.env.DB_NAME

});

// ================= DB CONNECT =================
db.connect((err) => {
  if (err) {
    console.log("Database connection failed ❌", err);
  } else {
    console.log("Database connected successfully ✅");
  }
});

// ================= TEST API =================
app.get("/", (req, res) => {
  res.send("HR Offer Letter System Running 🚀");
});

// ================= CREATE OFFER =================
app.post("/create-offer", (req, res) => {
  const { name, email, position, salary } = req.body;
  const token = uuidv4();

  const sql = `
    INSERT INTO offers (candidate_name, email, position, salary, token)
    VALUES (?, ?, ?, ?, ?)
  `;

  db.query(sql, [name, email, position, salary, token], (err) => {
    if (err) {
      console.error("DB Insert Error:", err);
      return res.status(500).json({ error: "DB Error" });
    }

    const acceptLink = `http://localhost:3000/accept/${token}`;
    const rejectLink = `http://localhost:3000/reject/${token}`;

    const mailOptions = {
      from: "sacheepandey02@gmail.com",
      to: email,
      cc: "sacheepandey02@gmail.com",
      subject: "Offer Letter – Automobile Division",
      html: `
        <div style="font-family: Arial, sans-serif; line-height: 1.6;">
          <h2 style="text-align:center;">OFFER LETTER</h2>

          <p>Date: ${new Date().toLocaleDateString()}</p>

          <p>Dear <b>${name}</b>,</p>

          <p>
            We are pleased to offer you the position of 
            <b>${position}</b> with our Automobile Division.
          </p>

          <p>
            Your monthly stipend/salary will be <b>₹${salary}</b>.
          </p>

          <p>
            This offer is subject to company policies and successful
            completion of verification formalities.
          </p>

          <p>Please confirm your acceptance:</p>

          <p>
            <a href="${acceptLink}" style="color:green;">Accept Offer</a> |
            <a href="${rejectLink}" style="color:red;">Reject Offer</a>
          </p>

          <p>We look forward to working with you.</p>

          <p>
            Warm Regards,<br>
            <b>HR Department</b><br>
            Automobile Division
          </p>
        </div>
      `
    };

    transporter.sendMail(mailOptions, (error) => {
      if (error) {
        console.error("Email Error:", error);
        return res.status(500).json({ error: "Email failed" });
      }

      res.json({ message: "Offer sent successfully ✅" });
    });
  });
});

// ================= ACCEPT OFFER =================
app.get("/accept/:token", (req, res) => {
  const token = req.params.token;

  db.query(
    "UPDATE offers SET status='ACCEPTED' WHERE token=?",
    [token],
    () => {
      res.send("Offer Accepted Successfully ✅");
    }
  );
});

// ================= REJECT OFFER =================
app.get("/reject/:token", (req, res) => {
  const token = req.params.token;

  db.query(
    "UPDATE offers SET status='REJECTED' WHERE token=?",
    [token],
    () => {
      res.send("Offer Rejected ❌");
    }
  );
});

// ================= OFFER STATUS =================
app.get("/offer-status/:email", (req, res) => {
  const email = req.params.email;

  db.query(
    "SELECT candidate_name, position, status FROM offers WHERE email=?",
    [email],
    (err, result) => {
      if (err) {
        console.error("DB Fetch Error:", err);
        return res.status(500).json({ error: "DB Error" });
      }

      if (result.length === 0) {
        return res.json({ message: "No offer found" });
      }

      res.json(result[0]);
    }
  );
});

// ================= HR DASHBOARD =================
app.get("/hr-dashboard", (req, res) => {
  const sql = `
    SELECT 
      candidate_name,
      email,
      position,
      salary,
      status,
      token,
      created_at
    FROM offers
    ORDER BY created_at DESC
  `;

  db.query(sql, (err, results) => {
    if (err) {
      console.error("Dashboard Error:", err);
      return res.status(500).json({ error: "DB Error" });
    }

    res.json(results);
  });
});
// ================= OFFER LETTER VIEW =================
app.get("/offer-letter/:token", (req, res) => {
  const token = req.params.token;

  db.query(
    "SELECT * FROM offers WHERE token=?",
    [token],
    (err, result) => {
      if (err || result.length === 0) {
        return res.send("Offer not found");
      }

      const offer = result[0];

      res.send(`
        <h2>Offer Letter</h2>
        <p><b>Name:</b> ${offer.candidate_name}</p>
        <p><b>Email:</b> ${offer.email}</p>
        <p><b>Position:</b> ${offer.position}</p>
        <p><b>Salary:</b> ₹${offer.salary}</p>
        <p><b>Status:</b> ${offer.status}</p>
        <br>
        <p>Issued by HR Department</p>
      `);
    }
  );
});


// ================= HR LOGIN =================
 app.post("/hr-login", (req, res) => {
  const { email, password } = req.body;

  db.query(
    "SELECT * FROM hr_users WHERE email=? AND password=?",
    [email, password],
    (err, result) => {
      if (err) return res.status(500).json({ error: "DB Error" });

      if (result.length === 0) {
        return res.status(401).json({ message: "Invalid Credentials" });
      }

      res.json({ message: "Login successful" });
    }
  );
});

// ================= START SERVER =================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
