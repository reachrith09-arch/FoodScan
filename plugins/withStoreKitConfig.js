const {
  withDangerousMod,
  withXcodeProject,
  IOSConfig,
} = require("@expo/config-plugins");
const fs = require("node:fs");
const path = require("node:path");

const STOREKIT_FILENAME = "FoodScan.storekit";

/**
 * Copies FoodScan.storekit into ios/ and wires it into the Run scheme + pbxproj
 * so RevenueCat can resolve MS / YS products in the simulator after prebuild.
 */
function withStoreKitConfig(config) {
  config = withDangerousMod(config, [
    "ios",
    async (cfg) => {
      const projectRoot = cfg.modRequest.projectRoot;
      const iosRoot = cfg.modRequest.platformProjectRoot;
      const src = path.join(projectRoot, "plugins", STOREKIT_FILENAME);
      if (!fs.existsSync(src)) {
        throw new Error(`Missing StoreKit config at ${src}`);
      }
      const dest = path.join(iosRoot, STOREKIT_FILENAME);
      fs.copyFileSync(src, dest);

      const schemePath = path.join(
        iosRoot,
        `${cfg.modRequest.projectName}.xcodeproj`,
        "xcshareddata",
        "xcschemes",
        `${cfg.modRequest.projectName}.xcscheme`,
      );
      if (fs.existsSync(schemePath)) {
        let scheme = fs.readFileSync(schemePath, "utf8");
        const correctRef = `identifier = "../../../${STOREKIT_FILENAME}"`;
        // Repair wrong relative paths left by older plugin versions / manual edits.
        const repaired = scheme.replace(
          /identifier\s*=\s*"[^"]*FoodScan\.storekit"/g,
          correctRef,
        );
        if (repaired !== scheme) {
          scheme = repaired;
          fs.writeFileSync(schemePath, scheme);
        } else if (!scheme.includes("StoreKitConfigurationFileReference")) {
          scheme = scheme.replace(
            /(<LaunchAction[\s\S]*?)(<\/LaunchAction>)/,
            `$1      <StoreKitConfigurationFileReference\n         ${correctRef}>\n      </StoreKitConfigurationFileReference>\n   $2`,
          );
          fs.writeFileSync(schemePath, scheme);
        }
      }
      return cfg;
    },
  ]);

  config = withXcodeProject(config, (cfg) => {
    const project = cfg.modResults;
    const projectName = cfg.modRequest.projectName ?? "FoodScan";
    const filePath = STOREKIT_FILENAME;

    const alreadyListed = Object.values(project.hash.project.objects.PBXFileReference || {}).some(
      (ref) =>
        typeof ref === "object" &&
        ref.path &&
        String(ref.path).includes(STOREKIT_FILENAME),
    );
    if (!alreadyListed) {
      IOSConfig.XcodeUtils.addResourceFileToGroup({
        filepath: filePath,
        groupName: projectName,
        project,
        isBuildFile: false,
        verbose: false,
      });
    }
    return cfg;
  });

  return config;
}

module.exports = withStoreKitConfig;
