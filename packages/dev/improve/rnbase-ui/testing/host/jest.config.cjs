const path = require("node:path");

module.exports = {
  preset: "@react-native/jest-preset",
  moduleNameMapper: {
    "^@babel/runtime/helpers/(.*)$": path.join(
      path.dirname(require.resolve("@babel/runtime/package.json")),
      "helpers/$1",
    ),
  },
  testEnvironment: "node",
  testEnvironmentOptions: { customExportConditions: ["react-native"] },
  testMatch: ["<rootDir>/*.native.test.[jt]sx"],
  testTimeout: 15000,
  watchman: false,
  transform: {
    "^.+\\.[jt]sx?$": [
      "babel-jest",
      {
        babelrc: false,
        configFile: false,
        plugins: [require.resolve("@babel/plugin-transform-export-namespace-from")],
        presets: [require.resolve("@react-native/babel-preset")],
      },
    ],
  },
  transformIgnorePatterns: [
    "node_modules/(?!\\.pnpm/|\\.pnpm-store/|react-native/|@react-native/|@rnbase-ui/|@base-ui/)",
  ],
};
