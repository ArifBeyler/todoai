const { withPodfile } = require("expo/config-plugins");

// Resource bundles can keep an obsolete deployment target even after RN's post_install.
module.exports = function withIosPodTargets(config) {
  return withPodfile(config, (result) => {
    const anchor = "    react_native_post_install(";
    const marker = "    # Align Pod targets with DayFrame's deployment target";
    const podfile = result.modResults.contents;
    if (podfile.includes(marker)) return result;
    if (!podfile.includes(anchor)) throw new Error("React Native post_install not found in Podfile");
    const update = `${marker}
    minimum_ios = Gem::Version.new(podfile_properties.fetch('ios.deploymentTarget'))
    installer.pods_project.targets.each do |target|
      target.build_configurations.each do |configuration|
        version = configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
        if version && Gem::Version.new(version) < minimum_ios
          configuration.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = minimum_ios.to_s
        end
      end
    end

`;
    result.modResults.contents = podfile.replace(anchor, update + anchor);
    return result;
  });
};
