/** App version stamp for health + admin (audit O2/O6). package.json is the
 *  source; APP_VERSION env (set by release builds) wins when present. */
import pkg from "../../package.json";
export const APP_VERSION: string = process.env.APP_VERSION?.trim() || pkg.version;
