import { resolve } from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: resolve(process.cwd(), "../.env") });

const { createApp } = await import("./app.js");
const app = createApp();
const port = Number(process.env.PORT ?? 3001);

app.listen(port, () => {
  console.log(`Claim Check API listening on http://localhost:${port}`);
});
