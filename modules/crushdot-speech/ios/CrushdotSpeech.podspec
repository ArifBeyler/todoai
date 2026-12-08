Pod::Spec.new do |s|
  s.name = 'CrushdotSpeech'
  s.version = '1.0.0'
  s.summary = 'On-device Turkish dictation for Crushdot (Speech + AVAudioEngine)'
  s.homepage = 'https://crushdot.com'
  s.author = 'Crushdot'
  s.license = 'Proprietary'
  s.source = { :git => '' }
  s.platforms = { :ios => '16.0' }
  s.swift_version = '5.9'
  s.static_framework = true
  s.dependency 'ExpoModulesCore'
  s.frameworks = 'Speech', 'AVFoundation'
  s.source_files = '*.swift'
end
