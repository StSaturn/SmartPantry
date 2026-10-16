/** @type {import('jest').Config} */
module.exports = {
  preset: "jest-expo",
  testMatch: ["<rootDir>/test/**/*.test.{ts,tsx}"],
  // pnpm keeps packages under node_modules/.pnpm; the preset's pattern is widened to match.
  transformIgnorePatterns: [
    "/node_modules/(?!(.pnpm|(jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|@expo-google-fonts/.*|react-navigation|@react-navigation/.*|@sentry/react-native|native-base|react-native-svg))",
    "/node_modules/react-native-reanimated/plugin/",
  ],
};
