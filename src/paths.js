import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const ROOT_DIR = path.resolve(__dirname, "..");
export const CONFIG_DIR = path.join(ROOT_DIR, "config");
export const PUBLIC_DIR = path.join(ROOT_DIR, "public");
export const PORTFOLIO_PATH = path.join(CONFIG_DIR, "portfolio.json");
export const SETTINGS_PATH = path.join(CONFIG_DIR, "settings.json");
