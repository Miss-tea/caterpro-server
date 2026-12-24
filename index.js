import "dotenv/config";
import express from "express";
import cors from "cors";
import packages from "./routes/packages.js";
import bookings from "./routes/bookings.js";
import manager from "./routes/manager.js";
import categories from "./routes/categories.js";
import admin from "./routes/admin.js";
import stats from "./routes/stats.js";
import notifications from "./routes/notifications.js";
import payments from "./routes/payments.js";
import ai from "./routes/ai.js";
import reviews from "./routes/reviews.js";
import contact from "./routes/contact.js";

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.get("/", (req, res) => res.send("CaterPro API running"));
app.use("/api/packages", packages);
app.use("/api/bookings", bookings);
app.use("/api/manager", manager);
app.use("/api/categories", categories);
app.use("/api/admin", admin);
app.use("/api/stats", stats);
app.use("/api/notifications", notifications);
app.use("/api/payments", payments);
app.use("/api/ai", ai);
app.use("/api/reviews", reviews);
app.use("/api/contact", contact);

app.use((req, res) => res.status(404).json({ message: "Route not found" }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ message: "Something went wrong" });
});

if (!process.env.VERCEL) app.listen(process.env.PORT || 5000);
export default app;
