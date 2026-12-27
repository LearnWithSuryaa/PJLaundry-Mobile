const appJson = require("./app.json");

const projectId =
  process.env.EAS_PROJECT_ID ||
  process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
  appJson.expo.extra?.eas?.projectId;

module.exports = {
  ...appJson,
  expo: {
    ...appJson.expo,
    ...(projectId
      ? {
          extra: {
            ...appJson.expo.extra,
            eas: { ...appJson.expo.extra?.eas, projectId },
          },
        }
      : {}),
  },
};
