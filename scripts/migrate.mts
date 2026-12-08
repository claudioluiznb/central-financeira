import "dotenv/config";
import { connect, runMigrations, LOCAL_DATA_DIR } from "../src/lib/db/connect";

const { db, close, local } = await connect(1);
await runMigrations(db, local);
await close();
console.log(local ? `Banco local atualizado (${LOCAL_DATA_DIR}).` : "Banco atualizado.");
