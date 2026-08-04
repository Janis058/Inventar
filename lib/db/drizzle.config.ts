import { defineConfig } from "drizzle-kit";
import path from "path";

const dataDir = process.env.DB_DIR ?? path.join(process.cwd(), "data");
const dbPath = path.join(dataDir, "lager.db");

export default defineConfig({
  schema: path.join(__dirname, "./src/schema/index.ts"),
  dialect: "sqlite",
  dbCredentials: {
    url: dbPath,
  },
  out: path.join(__dirname, "./drizzle"),
});
