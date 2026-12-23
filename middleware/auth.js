import { createRemoteJWKSet, jwtVerify } from "jose";
import { db, oid } from "../db.js";

const url = process.env.CLIENT_URL;
const JWKS = createRemoteJWKSet(new URL(`${url}/api/auth/jwks`));

export async function verifyUser(req, res, next) {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    const { payload } = await jwtVerify(token, JWKS, { issuer: url, audience: url });
    const user = await db.collection("user").findOne({ _id: oid(payload.sub) });
    if (!user || user.status === "inactive") return res.status(403).json({ message: "Account not allowed" });
    req.user = { ...user, id: payload.sub };
    next();
  } catch {
    res.status(401).json({ message: "Please log in again" });
  }
}

export const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ message: "Forbidden" });
