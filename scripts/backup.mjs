import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("backups", { recursive: true });
const to = `backups/luvia-${new Date().toISOString().replace(/[:.]/g, "-")}.db`;
copyFileSync("prisma/dev.db", to);
console.log("Sauvegarde :", to);
