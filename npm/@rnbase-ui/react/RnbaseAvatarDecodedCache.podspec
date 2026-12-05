require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name = "RnbaseAvatarDecodedCache"
  s.version = package["version"]
  s.summary = "Native iOS support for RNBase images, text composition and popup editor Escape."
  s.homepage = package["homepage"]
  s.license = package["license"]
  s.author = "RNBase UI contributors"
  s.source = { :git => package["repository"]["url"].delete_prefix("git+"), :tag => "v#{s.version}" }
  s.platforms = min_supported_versions
  s.source_files = "ios/*.mm"
  s.frameworks = "UIKit", "CoreGraphics"

  install_modules_dependencies(s)
  add_dependency(s, "React-RCTFabric", :framework_name => "RCTFabric")
  add_dependency(s, "React-RCTImage", :framework_name => "RCTImage")
  add_dependency(s, "React-FabricImage")
  add_dependency(s, "React-ImageManager", :additional_framework_paths => ["react/renderer/imagemanager/platform/ios"])
end
