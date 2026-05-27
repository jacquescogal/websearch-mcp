import { loadConfig } from "./config.js";
import { listen } from "./http.js";

const config = loadConfig();
const server = listen(config);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    server.close((error) => {
      if (error) {
        console.error("Failed to close websearch-mcp cleanly", error);
        process.exitCode = 1;
      }
      process.exit();
    });
  });
}
