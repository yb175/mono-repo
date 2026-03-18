import "dotenv/config";
if(!process.env.DATABASE_URL) {
  console.log("DATABASE_URL environment variable is not set.");
}