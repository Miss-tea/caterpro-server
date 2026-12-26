import "dotenv/config";
import dns from "node:dns";
import { MongoClient, ObjectId } from "mongodb";

dns.setServers(["8.8.8.8", "1.1.1.1"]);

const client = new MongoClient(process.env.MONGODB_URI);
client.on("topologyClosed", () => { client.topology = undefined; });
export const db = client.db(process.env.DB_NAME);
export const oid = (id) => (ObjectId.isValid(id) ? new ObjectId(id) : null);
