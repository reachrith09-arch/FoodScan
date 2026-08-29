/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
  type: "widget",
  name: "widget",
  displayName: "FoodScan",
  deploymentTarget: "16.2",
  icon: "../../assets/images/icon.png",
  colors: {
    $accent: "#15803d",
    $widgetBackground: "#14532d",
  },
  entitlements: {
    "com.apple.security.application-groups":
      config.ios?.entitlements?.["com.apple.security.application-groups"] ?? [
        "group.com.atlosmedia.foodscan",
      ],
  },
});
