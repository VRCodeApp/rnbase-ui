module.exports = {
  preset: "@react-native/jest-preset",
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
