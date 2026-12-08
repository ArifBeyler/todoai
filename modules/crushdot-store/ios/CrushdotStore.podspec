Pod::Spec.new do |s|
  s.name = 'CrushdotStore'
  s.version = '1.0.0'
  s.summary = 'Crushdot Pro subscriptions via StoreKit 2'
  s.homepage = 'https://crushdot.com'
  s.author = 'Crushdot'
  s.license = 'Proprietary'
  s.source = { :git => '' }
  s.platforms = { :ios => '16.0' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'StoreKit'
  s.source_files = '*.swift'
end
