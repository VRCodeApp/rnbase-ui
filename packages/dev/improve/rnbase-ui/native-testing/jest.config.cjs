module.exports = {
  preset: "@react-native/jest-preset",
  testEnvironment: "node",
  watchman: false,
  testMatch: ["<rootDir>/*.native.test.tsx"],
  testEnvironmentOptions: { customExportConditions: ["react-native"] },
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
