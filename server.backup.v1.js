require("dotenv").config();
const express = require("express");
const mysql = require("mysql2/promise");
const nodemailer = require("nodemailer");
const session = require("express-session");
const { v4: uuidv4 } = require("uuid");
const bcrypt = require("bcryptjs");
const path = require("path");
const multer = require("multer");
const csv = require("csv-parser");
const fs = require("fs");

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, "public")));

// ================= SESSION =================
app.use(
  session({
    secret: "hr-secret-key",
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax" },
  })
);

// ================= DATABASE =================
const db = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

(async () => {
  try {
    await db.query("SELECT 1");
    console.log("✅ Database connected successfully");
  } catch (err) {
    console.error("❌ Database connection failed:", err.message);
    process.exit(1);
  }
})();

// ================= EMAIL =================
const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

transporter.verify((err) => {
  if (err) console.log("❌ Mail server error:", err);
  else console.log("✅ Mail server ready");
});


// ================= AUTH =================
function isHR(req, res, next) {
  if (req.session.hrLoggedIn) next();
  else res.status(401).json({ message: "Unauthorized" });
}

// ================= FILE UPLOAD =================
const upload = multer({ dest: "uploads/" });

// ================= ROUTES =================
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "public/login.html")));

app.post("/hr-login", async (req, res) => {
  const { email, password } = req.body;
  const [rows] = await db.execute("SELECT * FROM hr_users WHERE email=?", [email]);

  if (!rows.length) return res.status(401).json({ message: "Invalid email" });
  const ok = await bcrypt.compare(password, rows[0].password);
  if (!ok) return res.status(401).json({ message: "Invalid password" });

  req.session.hrLoggedIn = true;
  res.json({ message: "Login success" });
});

app.get("/logout", (req, res) => {
  req.session.destroy(() => res.redirect("/login.html"));
});

// ================= CREATE OFFER (SINGLE + BULK) =================
app.post("/create-offer", isHR, upload.single("file"), async (req, res) => {
  try {

    /* ================= BULK CSV ================= */
    if (req.file) {
      const rows = [];

      fs.createReadStream(req.file.path)
        .pipe(csv())
        .on("data", (row) => {
          console.log("📄 CSV ROW:", row);
          rows.push(row);
        })
        .on("end", async () => {
          fs.unlinkSync(req.file.path);

          for (const c of rows) {

            if (!c.email || !c.name) {
              console.log("❌ Missing email/name:", c);
              continue;
            }

            const token = uuidv4();
            const acceptLink = `${process.env.HOST_URL}/accept-offer?token=${token}`;
            const rejectLink = `${process.env.HOST_URL}/reject-offer?token=${token}`;

            console.log("📧 Sending BULK mail to:", c.email);

            await transporter.sendMail({
              from: `"HR Team" <${process.env.EMAIL_USER}>`,
              to: c.email.trim(),
              subject: "Offer Letter",
              html: `
                <h2>Offer Letter</h2>
                <p><b>Name:</b> ${c.name}</p>
                <p><b>Position:</b> ${c.position}</p>
                <p><b>Salary:</b> ₹${c.salary}</p>
                <a href="${acceptLink}">Accept</a> |
                <a href="${rejectLink}">Reject</a>
              `,
            });

            await db.execute(
              `INSERT INTO offers 
              (candidate_name,email,position,salary,token,status)
              VALUES (?,?,?,?,?,'PENDING')`,
              [c.name, c.email, c.position, c.salary, token]
            );
          }

          return res.json({ message: "Bulk offers sent successfully ✅" });
        });

      return;
    }

    /* ================= SINGLE OFFER ================= */
    const { name, email, position, salary } = req.body;

    console.log("📩 SINGLE OFFER DATA:", req.body);

    if (!email || !name) {
      return res.status(400).json({ message: "Name or Email missing" });
    }

    const token = uuidv4();
    const acceptLink = `${process.env.HOST_URL}/accept-offer?token=${token}`;
    const rejectLink = `${process.env.HOST_URL}/reject-offer?token=${token}`;

    console.log("📧 Sending SINGLE mail to:", email);

    await transporter.sendMail({
      from: `"HR Team" <${process.env.EMAIL_USER}>`,
      to: email.trim(),
      subject: "Offer Letter",
      html: `
        <h2>Offer Letter</h2>
        <p><b>Name:</b> ${name}</p>
        <p><b>Position:</b> ${position}</p>
        <p><b>Salary:</b> ₹${salary}</p>
        <a href="${acceptLink}">Accept</a> |
        <a href="${rejectLink}">Reject</a>
      `,
    });

    await db.execute(
      `INSERT INTO offers 
      (candidate_name,email,position,salary,token,status)
      VALUES (?,?,?,?,?,'PENDING')`,
      [name, email, position, salary, token]
    );

    res.json({ message: "Offer sent successfully ✅" });

  } catch (err) {
    console.error("❌ OFFER ERROR:", err);
    res.status(500).json({ message: "Mail failed" });
  }
});

// ================= ACCEPT / REJECT =================
app.get("/accept-offer", async (req, res) => {
  const [r] = await db.execute(
    "UPDATE offers SET status='ACCEPTED', token=NULL WHERE token=?",
    [req.query.token]
  );
  res.send(r.affectedRows ? "Offer Accepted ✅" : "Invalid link ❌");
});

app.get("/reject-offer", async (req, res) => {
  const [r] = await db.execute(
    "UPDATE offers SET status='REJECTED', token=NULL WHERE token=?",
    [req.query.token]
  );
  res.send(r.affectedRows ? "Offer Rejected ❌" : "Invalid link ❌");
});

// ================= DASHBOARD =================
app.get("/hr-dashboard", isHR, async (req, res) => {
  const [rows] = await db.execute("SELECT * FROM offers ORDER BY id DESC");
  res.json(rows);
});

// ================= REPORT =================
app.get("/download-report", isHR, async (req, res) => {
  const [rows] = await db.execute(
    "SELECT candidate_name,email,position,salary,status FROM offers"
  );
  let csv = "Name,Email,Position,Salary,Status\n";
  rows.forEach((r) => {
    csv += `${r.candidate_name},${r.email},${r.position},${r.salary},${r.status}\n`;
  });
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", "attachment; filename=report.csv");
  res.send(csv);
});

// ================= START =================
app.listen(process.env.PORT, () =>
  console.log(`🚀 Server running on ${process.env.HOST_URL}`)
);
