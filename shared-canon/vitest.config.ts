// shared-canon/vitest.config.ts | 1.1.0
import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        environment: "node",
        include: ["src/**/*.spec.ts"]
    }
});
