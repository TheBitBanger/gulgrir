import { defineConfig } from "drizzle-kit";
import { checkConfig } from "./src/config.ts";

const { djangoEnv: settings } = checkConfig(process.env);

// Only `db:pull` uses this: Django's migrations own these tables (decision 0003).
export default defineConfig({
  dialect: "postgresql",
  out: "node_modules/.drizzle",
  tablesFilter: [
    "auth_user",
    "django_session",
    "tracker_item",
    "tracker_profile",
    "tracker_timebucket",
    "tracker_timebucketassignment",
    "tracker_timelayout",
    "tracker_useritem",
    "tracker_useritemhistory",
  ],
  dbCredentials: {
    host: settings.GULGRIR_DB_HOST ?? "",
    port: Number(settings.GULGRIR_DB_PORT),
    user: settings.GULGRIR_DB_USER,
    password: settings.GULGRIR_DB_PASSWORD,
    database: settings.GULGRIR_DB_NAME ?? "",
    ssl: false,
  },
});
