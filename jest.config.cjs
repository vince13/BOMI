/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/apps", "<rootDir>/packages", "<rootDir>/tests"],
  testMatch: ["**/*.spec.ts", "**/*.spec.tsx"],
  testPathIgnorePatterns: ["/node_modules/", "/dist/", "/.next/", "/apps/web/tests/"],
  moduleNameMapper: {
    "^@bomi/permissions$": "<rootDir>/packages/permissions/src/index.ts",
    "^@bomi/contracts$": "<rootDir>/packages/contracts/src/index.ts",
    "^@bomi/validation$": "<rootDir>/packages/validation/src/index.ts",
    "^@bomi/validation/daily-expense-row$":
      "<rootDir>/packages/validation/src/daily-expense-row.ts",
    "^@bomi/validation/daily-expense-breakdown$":
      "<rootDir>/packages/validation/src/daily-expense-breakdown.ts",
  },
  transformIgnorePatterns: ["/node_modules/(?!jose/)"],
  transform: {
    "^.+\\.tsx?$": [
      "ts-jest",
      {
        tsconfig: {
          esModuleInterop: true,
          strict: true,
          experimentalDecorators: true,
          emitDecoratorMetadata: true,
          target: "ES2022",
          module: "commonjs",
          moduleResolution: "node",
          jsx: "react-jsx",
          types: ["jest", "node"],
        },
      },
    ],
  },
};
