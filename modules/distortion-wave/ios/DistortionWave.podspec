Pod::Spec.new do |s|
  s.name           = 'DistortionWave'
  s.version        = '0.1.0'
  s.summary        = 'Photo to pixel reveal using DistortionWavesKit (MIT, Jakub Antalik).'
  s.homepage       = 'https://github.com/Jakubantalik/Libraries.dev'
  s.license        = { :type => 'MIT', :file => 'vendor/LICENSE' }
  s.author         = 'DayFrame'
  s.platforms      = { :ios => '16.0' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  # DayFrameWidgetCenterModule reloads the home screen widget.
  s.frameworks = 'WidgetKit'

  s.source_files = '*.swift', 'vendor/*.swift'
  # The shaders compile into default.metallib inside this bundle.
  s.resource_bundles = { 'DistortionWaveShaders' => ['vendor/*.metal'] }
end
